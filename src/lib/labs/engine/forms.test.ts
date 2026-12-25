/**
 * The SPICE, Verilog and OpenQASM texts, read back and run.
 *
 * Each reader below knows only the text and shares no code with the engines, so a part that a
 * writer drops, renames or misreads shows as a different result.
 */
import * as core from '@schemd/core';
import { describe, expect, it } from 'vitest';
import { labSource } from '../../server/labs/index.ts';
import type { LabId } from '../ids.ts';
import { openLab, type OpenLab } from '../open.ts';
import { read, type Reading } from '../readings.ts';

function open(source: string): OpenLab {
	const lab = openLab(core, source, 'test');
	if (!lab.ok) throw new Error(lab.message);
	return lab;
}

/* ---------- SPICE ---------- */

type Volts = (node: string) => number;
type Say = (v: Volts, time: number) => number;
const plain = (text: string) => Number(text.replace(/^IC=/, ''));

/** A behavioural expression. V(a) and V(a,b) read nodes. */
function expression(text: string): Say {
	const body = text
		.replace(/V\((\w+),(\w+)\)/g, '(v("$1")-v("$2"))')
		.replace(/V\((\w+)\)/g, 'v("$1")')
		.replace(/\b(cos|min|max)\(/g, 'Math.$1(');
	return new Function('v', 'time', 'return Number(' + body + ')') as Say;
}
function waveform(text: string): (time: number) => number {
	const list = (/\(([^)]*)\)/.exec(text)?.[1] ?? '').trim().split(/\s+/).map(Number);
	if (text.startsWith('DC')) return () => Number(text.slice(3));
	if (text.startsWith('SIN'))
		return (time) => list[0]! + list[1]! * Math.sin(2 * Math.PI * list[2]! * time);
	const between = (points: readonly number[], time: number) => {
		for (let i = 2; i < points.length; i += 2)
			if (time < points[i]!)
				return (
					points[i - 1]! +
					((points[i + 1]! - points[i - 1]!) * (time - points[i - 2]!)) /
						(points[i]! - points[i - 2]!)
				);
		return points.at(-1)!;
	};
	if (text.startsWith('PWL')) return (time) => between(list, time);
	const [low, high, delay, rise, fall, wide, period] = list as [
		number,
		number,
		number,
		number,
		number,
		number,
		number
	];
	const shape = [0, low, rise, high, rise + wide, high, rise + wide + fall, low];
	return (time) => (time < delay ? low : between(shape, (time - delay) % period));
}

/** Backward Euler with Newton steps. A switching expression answers one step later. */
function spice(deck: string, until: number, h: number): Record<string, number[]> {
	const nodes = new Map<string, number>();
	const at = (name: string) => {
		if (name === '0') return -1;
		if (!nodes.has(name)) nodes.set(name, nodes.size);
		return nodes.get(name)!;
	};
	const models = new Map<string, Record<string, number>>();
	const rows = deck.split('\n').filter((row) => row && !row.startsWith('*'));
	for (const row of rows) {
		const found = /^\.model (\w+) \w+\((.*)\)$/.exec(row);
		if (found)
			models.set(
				found[1]!,
				Object.fromEntries(found[2]!.split(' ').map((p) => [p.split('=')[0], +p.split('=')[1]!]))
			);
	}
	const parts = rows
		.filter((row) => !row.startsWith('.'))
		.map((row) => {
			const [ref, a, b, ...rest] = row.split(' ') as [string, string, string, ...string[]];
			return { kind: ref[0]!, a: at(a), b: at(b), rest, text: rest.join(' ') };
		})
		.map((part) => ({
			...part,
			say:
				part.kind === 'B'
					? expression(part.text.slice(2))
					: part.text.startsWith("R='")
						? expression(part.text.slice(3, -1))
						: undefined,
			/** A current that depends on voltages. */
			flow: part.kind === 'B' && part.text.startsWith('I='),
			late: part.text.includes('?'),
			/** The nodes that an expression names. */
			reads: [...new Set(part.text.match(/(?<=[(,])[A-Za-z_]\w*(?=[,)])/g))],
			wave: part.kind === 'V' || part.kind === 'I' ? waveform(part.text) : undefined,
			ends: part.kind === 'S' || part.kind === 'E' ? part.rest.slice(0, 2).map(at) : [],
			model: models.get(part.rest.at(-1)!),
			held: part.kind === 'C' || part.kind === 'L' ? plain(part.rest[1]!) : 0,
			on: false,
			inner: part.kind === 'D' ? at('inside ' + part.a + ' ' + part.b) : -1
		}));
	const size = nodes.size;
	const branches = parts.filter((part) => 'VBE'.includes(part.kind) && !part.flow);
	const n = size + branches.length;
	let x = new Float64Array(n);
	const matrix = Array.from({ length: n }, () => new Float64Array(n + 1));
	const out: Record<string, number[]> = { time: [] };
	for (const name of nodes.keys()) out[name] = [];
	const v = (list: Float64Array, node: number) => (node < 0 ? 0 : list[node]!);
	for (let time = h; time <= until; time += h) {
		const old = x;
		const before: Volts = (name) => v(old, at(name));
		for (const part of parts)
			if (part.kind === 'S') {
				const drive = v(old, part.ends[0]!) - v(old, part.ends[1]!);
				part.on = drive > part.model!['VT']! + (part.on ? -1 : 1) * part.model!['VH']!;
			}
		for (let pass = 0; pass < 300; pass += 1) {
			const a = matrix;
			for (const row of a) row.fill(0);
			for (let i = 0; i < size; i += 1) a[i]![i] = 1e-9;
			const tie = (p: number, q: number, siemens: number, amps = 0) => {
				if (p >= 0) {
					a[p]![p]! += siemens;
					a[p]![n]! -= amps;
					if (q >= 0) a[p]![q]! -= siemens;
				}
				if (q >= 0) {
					a[q]![q]! += siemens;
					a[q]![n]! += amps;
					if (p >= 0) a[q]![p]! -= siemens;
				}
			};
			/** A straight line through an expression at the present voltages. */
			const line = (part: (typeof parts)[number]) => {
				const here: Volts = (name) => v(x, at(name));
				const now = part.say!(here, time);
				let rest = now;
				const slopes: [number, number][] = [];
				for (const name of part.reads) {
					const node = at(name);
					if (node < 0) continue;
					const slope =
						(part.say!((other) => here(other) + (other === name ? 1e-7 : 0), time) - now) / 1e-7;
					slopes.push([node, slope]);
					rest -= slope * x[node]!;
				}
				return { rest, slopes };
			};
			for (const part of parts) {
				const { a: p, b: q } = part;
				if (part.flow) {
					const { rest, slopes } = line(part);
					tie(p, q, 0, rest);
					for (const [node, slope] of slopes) {
						if (p >= 0) a[p]![node]! += slope;
						if (q >= 0) a[q]![node]! -= slope;
					}
				} else if (part.kind === 'R')
					tie(p, q, 1 / (part.say?.(before, time) ?? plain(part.rest[0]!)));
				else if (part.kind === 'C') {
					const g = plain(part.rest[0]!) / h;
					tie(p, q, g, -g * part.held);
				} else if (part.kind === 'L') tie(p, q, h / plain(part.rest[0]!), part.held);
				else if (part.kind === 'I') tie(p, q, 0, part.wave!(time));
				else if (part.kind === 'S')
					tie(p, q, 1 / (part.on ? part.model!['RON']! : part.model!['ROFF']!));
				else if (part.kind === 'D') {
					const { IS, N, RS } = part.model as { IS: number; N: number; RS: number };
					tie(p, part.inner, 1 / RS);
					const thermal = N * 0.02585;
					const across = Math.min(v(x, part.inner) - v(x, q), thermal * Math.log(10 / IS));
					const g = (IS * Math.exp(across / thermal)) / thermal + 1e-12;
					tie(part.inner, q, g, IS * (Math.exp(across / thermal) - 1) - g * across);
				} else {
					const row = size + branches.indexOf(part);
					if (p >= 0) a[p]![row]! += 1;
					if (q >= 0) a[q]![row]! -= 1;
					if (p >= 0) a[row]![p]! += 1;
					if (q >= 0) a[row]![q]! -= 1;
					if (part.kind === 'V') a[row]![n] = part.wave!(time);
					else if (part.kind === 'E') {
						const gain = plain(part.rest[2]!);
						if (part.ends[0]! >= 0) a[row]![part.ends[0]!]! -= gain;
						if (part.ends[1]! >= 0) a[row]![part.ends[1]!]! += gain;
					} else if (part.late) a[row]![n] = part.say!(before, time);
					else {
						const { rest, slopes } = line(part);
						for (const [node, slope] of slopes) a[row]![node]! -= slope;
						a[row]![n] = rest;
					}
				}
			}
			for (let k = 0; k < n; k += 1) {
				let best = k;
				for (let i = k + 1; i < n; i += 1)
					if (Math.abs(a[i]![k]!) > Math.abs(a[best]![k]!)) best = i;
				[a[k], a[best]] = [a[best]!, a[k]!];
				for (let i = k + 1; i < n; i += 1) {
					const factor = a[i]![k]! / a[k]![k]!;
					if (factor) for (let j = k; j <= n; j += 1) a[i]![j]! -= factor * a[k]![j]!;
				}
			}
			const next = new Float64Array(n);
			for (let i = n - 1; i >= 0; i -= 1) {
				let sum = a[i]![n]!;
				for (let j = i + 1; j < n; j += 1) sum -= a[i]![j]! * next[j]!;
				next[i] = sum / a[i]![i]!;
			}
			const moved = Math.max(...next.subarray(0, size).map((value, i) => Math.abs(value - x[i]!)));
			x = next;
			if (moved < 1e-6) break;
		}
		for (const part of parts) {
			const across = v(x, part.a) - v(x, part.b);
			if (part.kind === 'C') part.held = across;
			if (part.kind === 'L') part.held += (h / plain(part.rest[0]!)) * across;
		}
		out['time']!.push(time);
		for (const [name, node] of nodes) out[name]!.push(x[node]!);
	}
	return out;
}

/** Nodes that something reads and nothing gives a level to. */
function undriven(deck: string): string[] {
	const cards = deck.split('\n').filter((row) => /^[A-Z]/.test(row));
	const ends = new Set(['0']);
	const reads = new Set<string>();
	for (const card of cards) {
		const [, a, b, c, d] = card.split(' ');
		ends.add(a!).add(b!);
		if (/^[SE]/.test(card)) reads.add(c!).add(d!);
		if (card.startsWith('B'))
			for (const [, inside] of card.matchAll(/V\(([^)]*)\)/g))
				for (const node of inside!.split(',')) reads.add(node);
	}
	return [...reads].filter((node) => !ends.has(node));
}

describe('SPICE text', () => {
	for (const id of [
		'rc',
		'timer',
		'buck',
		'wien',
		'tdr',
		'pll',
		'classd',
		'pid',
		'sigmadelta'
	] as const)
		it(`${id}: leaves no part out and no input without a driver`, () => {
			const { form } = open(labSource(id)).run;
			expect(form.gaps).toEqual([]);
			expect(undriven(form.text)).toEqual([]);
			expect(form.text).not.toMatch(/NaN|Infinity|undefined/);
		});
	it('timer: the deck keeps the beat of the run', () => {
		const lab = open(labSource('timer'));
		const deck = spice(lab.run.form.text, 0.03, 1e-5);
		const cap = deck['CAP']!.slice(1500);
		const reading = (take: Reading['take']) =>
			read(lab.run, { name: '', take, of: 'CAP', unit: 'V' })!;
		expect(Math.max(...cap)).toBeCloseTo(reading('highest'), 1);
		expect(Math.min(...cap)).toBeCloseTo(reading('lowest'), 1);
		const rises = deck['OUT']!.flatMap((value, i, all) =>
			i > 1000 && all[i - 1]! <= 2.5 && value > 2.5 ? [deck['time']![i]!] : []
		);
		const beat = (rises.length - 1) / (rises.at(-1)! - rises[0]!);
		const run = read(lab.run, { name: '', take: 'frequency', of: 'OUT', unit: 'Hz' })!;
		expect(beat / run).toBeCloseTo(1, 1);
	});
	const buck = (change: (source: string) => string = (source) => source) => {
		const lab = open(change(labSource('buck')));
		const { text } = lab.run.form;
		const cap = Number(/^\.tran \S+ \S+ 0 (\S+) UIC$/m.exec(text)![1]);
		const id = lab.run.tracks.find((track) => track.name === 'OUT')!.id;
		const measure = (values: ArrayLike<number>, at: ArrayLike<number>) => {
			const own = (from: number, until: number) =>
				Array.from(values).filter((_, i) => at[i]! >= from && at[i]! <= until);
			const late = own(1.5e-3, 1.9e-3);
			const swing = (list: number[]) => Math.max(...list) - Math.min(...list);
			return {
				mean: late.reduce((sum, value) => sum + value, 0) / late.length,
				ripple: swing(own(1.89e-3, 1.9e-3)),
				wander: swing(own(1e-3, 1.9e-3))
			};
		};
		const deck = (step: number) => {
			const out = spice(text, 1.9e-3, step);
			return measure(out['OUT']!, out['time']!);
		};
		return { cap, deck, page: measure(lab.run.values[id]!, lab.run.at) };
	};
	it('buck: the deck regulates and ripples as the page does, also at half its longest step', () => {
		const { cap, deck, page } = buck();
		expect(cap).toBe(2e-8);
		expect(page.ripple).toBeCloseTo(0.008, 2);
		for (const step of [cap, cap / 2]) {
			const result = deck(step);
			expect(result.mean, String(step)).toBeCloseTo(page.mean, 1);
			expect(result.ripple, String(step)).toBeGreaterThan(0.006);
			expect(result.ripple, String(step)).toBeLessThan(0.014);
			expect(result.wander, String(step)).toBeLessThan(0.15);
		}
	}, 30_000);
	it('buck: the loop that is too fast swings by volts in the deck and on the page', () => {
		const { cap, deck, page } = buck((source) => source.replace('CF "220 nF"', 'CF "15 nF"'));
		expect(page.wander).toBeGreaterThan(2);
		expect(deck(cap).wander).toBeGreaterThan(2);
	}, 30_000);
	it('limits the step of a deck that switches, and of no other', () => {
		const row = (id: LabId) => /^\.tran .*$/m.exec(open(labSource(id)).run.form.text)![0];
		for (const id of ['buck', 'classd', 'timer', 'sigmadelta'] as const) {
			const [, step, , , cap] = row(id).split(' ');
			expect(Number(cap), id).toBeLessThanOrEqual(Number(step) / 10);
		}
		const [, step, , , cap] = row('rc').split(' ');
		expect(cap).toBe(step);
	});
	it('wien: the speed of the amplifier decides in the deck too whether it oscillates', () => {
		const source = labSource('wien');
		const decks = ['3 MHz', '1 kHz'].map((speed) => {
			const lab = open(source.replace('"±12 V"', `"±12 V ${speed}"`));
			expect(lab.run.form.gaps).toEqual([]);
			const late = <T extends number>(values: ArrayLike<T>, at: ArrayLike<number>) =>
				Math.max(...Array.from(values).filter((_, i) => at[i]! > 0.02));
			const deck = spice(lab.run.form.text, 0.025, 4e-6);
			const id = lab.run.tracks.find((track) => track.name === 'OUT')!.id;
			return {
				text: lab.run.form.text,
				deck: late(deck['OUT']!, deck['time']!),
				run: late(lab.run.values[id]!, lab.run.at)
			};
		});
		const [fast, slow] = decks as [(typeof decks)[0], (typeof decks)[0]];
		expect(fast.text).not.toBe(slow.text);
		/* The diodes of the deck conduct gradually, so its limiter acts earlier than on the page. */
		expect(fast.deck / fast.run).toBeGreaterThan(0.85);
		expect(fast.deck).toBeLessThan(fast.run);
		expect(slow.run).toBeLessThan(0.01);
		expect(slow.deck).toBeLessThan(0.01);
	});
	it('sigmadelta: the stream of bits in the deck has the mean of the run', () => {
		const lab = open(labSource('sigmadelta'));
		const until = 0.5e-3;
		const deck = spice(lab.run.form.text, until, 2e-7);
		const bits = deck['BITS']!;
		const mean = bits.reduce((sum, value) => sum + value, 0) / bits.length;
		const run = read(lab.run, { name: '', take: 'mean', of: 'BITS', from: 0, until, unit: 'V' })!;
		expect(
			bits.filter((value, i) => i && value > 2.5 !== bits[i - 1]! > 2.5).length
		).toBeGreaterThan(20);
		expect(Math.abs(mean - run)).toBeLessThan(0.15);
	});
});

/* ---------- Verilog ---------- */

/** Run the structural Verilog that the logic labs write. Times are in nanoseconds. */
function verilog(text: string, until: number): (name: string) => number | undefined {
	const level = new Map<string, number>();
	const queue: { time: number; order: number; name: string; value: () => number }[] = [];
	let [now, order] = [0, 0];
	const plan = (time: number, name: string, value: () => number) =>
		queue.push({ time, order: (order += 1), name, value });
	const js = (source: string) => {
		const body = source
			.replace(/1'b([01])/g, '$1')
			.replace(/\b[A-Za-z_]\w*\b/g, 'g("$&")')
			.replace(/~/g, '1^');
		return new Function('g', 'return (' + body + ')') as (g: (name: string) => number) => number;
	};
	const get = (name: string) => level.get(name) ?? 0;
	const reads = (source: string) =>
		source.replace(/1'b[01x]/g, '').match(/\b[A-Za-z_]\w*\b/g) ?? [];
	/** `edges` holds each signal with the level that it must change to. */
	const wake: { on: readonly string[]; edges?: readonly [string, boolean][]; run: () => void }[] =
		[];
	const drive = (names: readonly string[], source: string, delay: number) => {
		const value = js(source);
		const run = () => {
			const total = value(get);
			names.forEach((name, i) => plan(now + delay, name, () => (total >> i) & 1));
		};
		wake.push({ on: reads(source), run });
		plan(0, '', () => (run(), 0));
	};
	const COMBINE: Record<string, readonly [string, boolean]> = {
		and: ['&', false],
		nand: ['&', true],
		or: ['|', false],
		nor: ['|', true],
		xor: ['^', false],
		xnor: ['^', true],
		not: ['&', true],
		buf: ['&', false]
	};
	for (const row of text.split('\n').map((item) => item.replace(/\/\/.*/, '').trim())) {
		let found: RegExpExecArray | null;
		if ((found = /^initial begin (.*) end$/.exec(row))) {
			let time = 0;
			const forever = /forever #([\d.]+) (\w+)/.exec(row);
			for (const [, wait, name, value] of found[1]!.matchAll(/(?:#([\d.]+) )?(\w+) = ([01])/g)) {
				time += Number(wait ?? 0);
				plan(time, name!, () => Number(value));
			}
			if (forever)
				for (let i = 1; i * Number(forever[1]) <= until; i += 1)
					plan(i * Number(forever[1]), forever[2]!, () => i % 2);
		} else if ((found = /^initial (\w+) = ([01]);$/.exec(row))) level.set(found[1]!, +found[2]!);
		else if ((found = /^assign (?:#([\d.]+) )?\{(\w+), (\w+)\} = (.*);$/.exec(row)))
			drive([found[3]!, found[2]!], found[4]!, Number(found[1]));
		else if ((found = /^assign (?:#([\d.]+) )?(\w+) = (.*);$/.exec(row)))
			drive([found[2]!], found[3]!, Number(found[1] ?? 0));
		else if ((found = /^(\w+) #([\d.]+) \w+\((\w+), (.*)\);$/.exec(row)) && COMBINE[found[1]!]) {
			const [sign, turned] = COMBINE[found[1]!]!;
			const inner = '(' + found[4]!.split(', ').join(sign) + ')';
			drive([found[3]!], turned ? '1^' + inner : inner, Number(found[2]));
		} else if ((found = /^always @(\*|\(.*?\)) (.*)$/.exec(row))) {
			const branches = [
				...found[2]!.matchAll(/(?:if \(([^)]*)\) )?(\w+) <= #([\d.]+) ([^;]*);/g)
			].map(([, when, name, delay, value]) => ({
				when: when ? js(when) : () => 1,
				name: name!,
				delay: Number(delay),
				value: js(value!)
			}));
			const edges = [...found[1]!.matchAll(/(pos|neg)edge (\w+)/g)].map(
				(item): [string, boolean] => [item[2]!, item[1] === 'pos']
			);
			wake.push({
				on: reads(found[2]!.replace(/\bif\b|\belse\b/g, '')),
				edges: edges.length ? edges : undefined,
				run: () => {
					const branch = branches.find((item) => item.when(get));
					if (!branch) return;
					const value = branch.value(get) & 1;
					plan(now + branch.delay, branch.name, () => value);
				}
			});
		}
	}
	while (queue.length) {
		queue.sort((a, b) => b.time - a.time || b.order - a.order);
		if (queue.at(-1)!.time > until) break;
		/* Everything due at one moment lands before anything that waits for it looks. */
		now = queue.at(-1)!.time;
		const due = [];
		while (queue.length && queue.at(-1)!.time === now) due.push(queue.pop()!);
		const changed = new Map<string, boolean>();
		for (const { name, value } of due) {
			const next = value();
			if (!name || get(name) === next) {
				if (name) level.set(name, next);
				continue;
			}
			level.set(name, next);
			changed.set(name, next === 1);
		}
		for (const { on, edges, run } of wake)
			if (
				edges?.some(([name, up]) => changed.get(name) === up) ??
				on.some((name) => changed.has(name))
			)
				run();
	}
	return (name) => level.get(name);
}

describe('Verilog text', () => {
	for (const [id, until] of [
		['adder', 400],
		['lfsr', 18_000],
		['uart', 130_000]
	] as const satisfies readonly (readonly [LabId, number])[])
		it(`${id}: ends with every net at the level of the run`, () => {
			const { run } = open(labSource(id));
			expect(run.form.gaps).toEqual([]);
			const level = verilog(run.form.text, until);
			for (const track of run.tracks) {
				const own = track.name.replace(/\W/g, '_');
				expect(level(own), track.name).toBe(run.values[track.id]!.at(-1));
			}
		});
	it('follows a latch while its clock is high and at no edge', () => {
		const { form } = open(LATCH).run;
		expect(form.text).toContain('always @* if (C) Q <= #10 D;');
		expect(verilog(form.text, 1000)('Q')).toBe(1);
	});
	it('holds a bit when preset ends, and clears it when clear is still there', () => {
		/* A JK flip-flop has no clear pin. */
		for (const type of ['d', 't'])
			for (const clock of [
				'logic:CLK at (100,220) #blue [type=low]',
				'clock:CLK "at 30 ns for 200 ns" at (100,220) #blue'
			])
				for (const clear of [
					'logic:CLR at (100,500) #blue [type=low]',
					'logic:CLR at (100,500) #blue [type=high]',
					'clock:CLR "at 120 ns for 60 ns" at (100,500) #blue'
				]) {
					const { run } = open(`//! run 300 ns
//! gate 10 ns
logic:D1 at (100,80) #blue [type=low]
${clock}
clock:P "at 50 ns for 100 ns" at (100,360) #blue
${clear}
flipflop:F1 at (440,250) #cyan [type=${type}]
port:OUT at (700,250) #blue
D1.out -> F1.${type} #blue [ortho net=DATA]
CLK.out -> F1.clock #blue [ortho net=CLK]
P.out -> F1.preset #blue [ortho net=PRE]
CLR.out -> F1.clear #blue [ortho net=CLR]
F1.q -> OUT.in #blue [ortho net=Q]`);
					const what = [type, clock, clear].join(' ');
					expect(run.problems, what).toEqual([]);
					const own = run.values[run.tracks.find((track) => track.name === 'Q')!.id]!;
					/* The whole waveform must agree, and not only its end. */
					for (let time = 25; time < 300; time += 10)
						expect(verilog(run.form.text, time)('Q') ?? 0, `${what} at ${time} ns`).toBe(
							own[run.at.findLastIndex((moment) => moment <= time * 1e-9)]
						);
				}
	});
	it('says which part it leaves out', () => {
		const { run } = open(`logic:A "a" at (80,80) #blue [type=high]
mux:M "m" at (300,160) #blue
port:Y at (500,160) #blue
A.out -> M.in1 #blue [ortho]
A.out -> M.enable #blue [ortho]
M.out1 -> Y.in #blue [ortho]`);
		expect(run.problems.filter((problem) => !problem.note)).toEqual([
			expect.objectContaining({ part: 'M.enable', line: 2 })
		]);
		expect(run.values).toEqual({});
		expect(run.form.gaps).toEqual(['M']);
		expect(run.form.text).toContain('// M is missing');
	});
});

const LATCH = `//! run 1 us
clock:D "at 100 ns for 700 ns" at (80,80) #blue
clock:C "at 200 ns for 300 ns" at (80,240) #blue
flipflop:L "latch" at (300,160) #blue [type=d-latch]
port:Q at (500,120) #blue
D.out -> L.d #blue [ortho]
C.out -> L.clock #blue [ortho]
L.q -> Q.in #blue [ortho]`;

/* ---------- OpenQASM ---------- */

/** The chance of each result, in the order of measurement, from the text alone. */
function qasm(text: string): Record<string, number> {
	const rows = text.split('\n').map((row) => row.replace(/\/\/.*/, '').trim());
	const names = rows.flatMap((row) => /^qubit (\w+);$/.exec(row)?.[1] ?? []);
	const bits = rows.flatMap((row) => /^bit (\w+);$/.exec(row)?.[1] ?? []);
	expect(new Set([...names, ...bits]).size).toBe(names.length + bits.length);
	type Branch = { state: Map<number, readonly [number, number]>; bits: string };
	const clean = (state: Map<number, readonly [number, number]>) =>
		new Map([...state].filter(([, [a, b]]) => a * a + b * b > 1e-18));
	let branches: Branch[] = [{ state: new Map([[0, [1, 0]]]), bits: '' }];
	const phase = (state: Branch['state'], mask: number, angle: number) =>
		new Map(
			[...state].map(([key, [a, b]]) => {
				if ((key & mask) !== mask) return [key, [a, b]] as const;
				const [c, s] = [Math.cos(angle), Math.sin(angle)];
				return [key, [a * c - b * s, a * s + b * c]] as const;
			})
		);
	const flip = (state: Branch['state'], mask: number, bit: number) =>
		new Map([...state].map(([key, value]) => [(key & mask) === mask ? key ^ bit : key, value]));
	const hadamard = (state: Branch['state'], bit: number) => {
		const next = new Map<number, [number, number]>();
		for (const [key, [a, b]] of state)
			for (const to of [key & ~bit, key | bit]) {
				const sign = key & bit && to & bit ? -Math.SQRT1_2 : Math.SQRT1_2;
				const sum = next.get(to) ?? [0, 0];
				next.set(to, [sum[0] + sign * a, sum[1] + sign * b]);
			}
		return clean(next);
	};
	const FIXED: Record<string, number> = {
		z: 1,
		s: 0.5,
		sdg: -0.5,
		t: 0.25,
		tdg: -0.25,
		cz: 1
	};
	for (const row of rows) {
		const measured = /^\w+ = measure (\w+);$/.exec(row);
		if (measured) {
			const bit = 1 << names.indexOf(measured[1]!);
			branches = branches.flatMap((branch) =>
				[0, 1].map((value) => ({
					state: new Map([...branch.state].filter(([key]) => Number(Boolean(key & bit)) === value)),
					bits: branch.bits + value
				}))
			);
			continue;
		}
		const gate = /^(\w+?)(?:\(([-\d.]+) \* pi\))? ([\w, ]+);$/.exec(row);
		if (!gate || ['include', 'qubit', 'bit'].includes(gate[1]!)) continue;
		const on = gate[3]!.split(', ').map((name) => 1 << names.indexOf(name));
		const [all, bit] = [on.reduce((sum, item) => sum | item, 0), on.at(-1)!];
		const angle = Number(gate[2] ?? 0) * Math.PI;
		const act = (state: Branch['state']): Branch['state'] => {
			const name = gate[1]!;
			if (name === 'h') return hadamard(state, bit);
			if (['x', 'cx', 'ccx'].includes(name)) return flip(state, all & ~bit, bit);
			if (name in FIXED) return phase(state, all, FIXED[name]! * Math.PI);
			if (name === 'p' || name === 'cp') return phase(state, all, angle);
			/* rz is a phase, rx is rz between two h, and ry is rx between two s. */
			if (name === 'rz') return phase(state, bit, angle);
			if (name === 'rx') return hadamard(phase(hadamard(state, bit), bit, angle), bit);
			if (name === 'ry')
				return phase(
					hadamard(phase(hadamard(phase(state, bit, -Math.PI / 2), bit), bit, angle), bit),
					bit,
					Math.PI / 2
				);
			throw new Error('This reader does not know ' + row);
		};
		branches = branches.map((branch) => ({ ...branch, state: act(branch.state) }));
	}
	return Object.fromEntries(
		branches
			.map((branch): [string, number] => [
				branch.bits,
				[...branch.state.values()].reduce((sum, [a, b]) => sum + a * a + b * b, 0)
			])
			.filter(([, chance]) => chance > 1e-9)
	);
}
const same = (lab: OpenLab) => {
	const chances = qasm(lab.run.form.text);
	const { results } = lab.run.quantum!;
	expect(Object.keys(chances).sort()).toEqual(
		results.filter((item) => item.probability > 1e-9).map((item) => item.bits)
	);
	for (const { bits, probability } of results)
		expect(chances[bits] ?? 0, bits).toBeCloseTo(probability, 5);
};

describe('OpenQASM text', () => {
	for (const id of ['bell', 'teleport', 'qec', 'grover', 'kickback'] as const)
		it(`${id}: gives every result the chance that the run gives it`, () => {
			same(open(labSource(id)));
		});
	it('prepares every state that it accepts, and no other', () => {
		const lab = (label: string, back: string) =>
			open(`prepare:A ${label && `"${label}"`} at (80,120) #blue
${back.replace('X', '240').replace('Y', '400')}
measure:M at (560,120) #rose`);
		const H = 'hadamard:H1 "H" at (Y,120) #blue\nH1.out -> M.in #blue [quantum]\n';
		const undo = (kind: string) =>
			`${kind}:G1 "g" at (X,120) #blue\n${H}A.out -> G1.in #blue [quantum]\nG1.out -> H1.in #blue [quantum]`;
		for (const [label, gate, bit] of [
			['|+⟩', '', '0'],
			['|-⟩', '', '1'],
			['|+i⟩', 'sdg', '0'],
			['|i⟩', 'sdg', '0'],
			['|−i⟩', 'sdg', '1']
		] as const) {
			/* Turned back to the z axis, the state gives one result only. */
			const own = lab(label, gate ? undo(gate) : H + 'A.out -> H1.in #blue [quantum]');
			expect(own.run.problems, label).toEqual([]);
			same(own);
			expect(own.run.quantum!.results[0]!.bits, label).toBe(bit);
			const plain = lab(label, 'A.out -> M.in #blue [quantum]');
			same(plain);
			expect(plain.run.quantum!.results, label).toHaveLength(2);
		}
		for (const label of ['|2⟩', '|ψ⟩', '|00⟩', '|0⟩ + |1⟩', '|0']) {
			const { run } = lab(label, 'A.out -> M.in #blue [quantum]');
			expect(run.problems, label).toEqual([expect.objectContaining({ part: 'A', line: 1 })]);
			expect(run.quantum, label).toBeUndefined();
			expect(run.form.gaps, label).toEqual(['A']);
		}
		expect(lab('', 'A.out -> M.in #blue [quantum]').run.quantum!.results[0]!.bits).toBe('0');
	});
	it('keeps two qubits apart when a rename makes their names alike', () => {
		const bell = labSource('bell');
		const named = (a: string, b: string) => open(bell.replace(/\bQ0\b/g, a).replace(/\bQ1\b/g, b));
		const clash = named('x', 'q_x');
		same(clash);
		expect(clash.run.form.text.match(/^qubit .*$/gm)).toEqual(['qubit q_x;', 'qubit q_x_2;']);
		const bit = named('c4', 'c5');
		same(bit);
		expect(bit.run.form.text).toContain('qubit c4;');
	});
});
