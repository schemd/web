/** Write the circuit the solver was given as a SPICE deck, one part to a line. */
import type { Element, Lowered } from './circuit.ts';
import type { Operation } from './gates.ts';
import { namer, netTracks, type Circuit, type OtherForm } from './run.ts';

export const figure = (value: number) => {
	if (!value) return '0';
	const text = value.toExponential(3).replace(/\.?0+e/, 'e');
	const size = Math.abs(value);
	return size >= 0.01 && size < 1e5
		? String(Number(value.toPrecision(6)))
		: text.replace('e+', 'e');
};

/**
 * How sharply a diode turns on: its drop over the voltage that raises the current e times. The
 * page switches at the drop, so this is steep. A larger number would need a saturation current
 * below 1e-28 A, which simulators round up.
 */
const KNEE = 50;

export function writeSpice(
	circuit: Circuit,
	{ elements, nodes, size, logic, gaps: left }: Lowered,
	time: number,
	step: number
): OtherForm {
	const tracks = new Map(netTracks(circuit).map((track) => [track.id, track]));
	const gaps = [...left];
	const free = namer(['0', 'gnd', 'time', 'temper', 'hertz'], 'n_', true);
	const names = Array.from({ length: size }, (_, i) =>
		free(tracks.get(nodes[i] ?? '')?.name ?? 'inner' + (i - nodes.length + 1))
	);
	const at = (node: number) => (node < 0 ? '0' : names[node]!);
	const lines: string[] = [
		'* ' + ((circuit.bench.sections[0]?.name ?? 'Lab') + ', written from the schemd source')
	];
	const touched: Record<string, number[]> = Object.fromEntries(
		[...tracks.keys()].map((id) => [id, []])
	);
	const ground = [...tracks.values()].find((track) => track.ground)?.id;
	const models = new Set<string>();
	const write = (text: string, ...ends: number[]) => {
		for (const node of new Set(ends)) {
			const id = node < 0 ? ground : nodes[node];
			if (id) touched[id]?.push(lines.length);
		}
		lines.push(text);
	};
	const ref = namer([], '', true);
	const card = (letter: string, item: Element) => {
		const id = item.part.replace(/\W/g, '_');
		return ref(id[0]!.toUpperCase() === letter ? id : letter + '_' + id);
	};
	const rail = (side: { readonly node: number } | { readonly volts: number }) =>
		'volts' in side ? figure(side.volts) : `V(${at(side.node)})`;
	for (const item of elements) {
		if (item.type === 'R')
			write(`${card('R', item)} ${at(item.a)} ${at(item.b)} ${figure(item.ohms)}`, item.a, item.b);
		else if (item.type === 'C' || item.type === 'L')
			write(
				`${card(item.type, item)} ${at(item.a)} ${at(item.b)} ${figure(item.value)} IC=${figure(item.start)}`,
				item.a,
				item.b
			);
		else if (item.type === 'V' || item.type === 'I')
			write(`${card(item.type, item)} ${at(item.a)} ${at(item.b)} ${item.card}`, item.a, item.b);
		else if (item.type === 'D') {
			const name = 'D' + String(item.drop).replace('.', 'V');
			models.add(
				`.model ${name} D(IS=${figure(1e-3 / (Math.exp(KNEE) - 1))} N=${figure(item.drop / KNEE / 0.02585)} RS=${figure(item.ohms)})`
			);
			write(`${card('D', item)} ${at(item.a)} ${at(item.b)} ${name}`, item.a, item.b);
		} else if (item.type === 'M') {
			const name = 'SW' + figure(item.ohms).replace(/\W/g, '_');
			models.add(
				`.model ${name} SW(VT=${item.threshold} VH=0.02 RON=${figure(item.ohms)} ROFF=1e9)`
			);
			const [high, low] = item.sign > 0 ? [item.gate, item.b] : [item.b, item.gate];
			write(
				`${card('S', item)} ${at(item.a)} ${at(item.b)} ${at(high)} ${at(low)} ${name}`,
				item.a,
				item.b,
				item.gate
			);
		} else if (item.type === 'Q') {
			const drive = elements[item.junction] as Extract<Element, { type: 'D' }>;
			models.add('.model SWQ SW(VT=0.6 VH=0.02 RON=5 ROFF=1e9)');
			write(
				`${card('S', item)} ${at(item.a)} ${at(item.b)} ${at(drive.a)} ${at(drive.b)} SWQ`,
				item.a,
				item.b,
				drive.a,
				drive.b
			);
		} else if (item.type === 'S')
			write(
				`${card('R', item)} ${at(item.a)} ${at(item.b)} R='${item.closed(0) ? 'time<' : 'time>='}${figure(change(item.closed, time))} ? 0.01 : 1e9'`,
				item.a,
				item.b
			);
		else if (item.type === 'E')
			write(
				`${card('E', item)} ${at(item.a)} ${at(item.b)} ${at(item.plus)} ${at(item.minus)} ${item.gain}`,
				item.a,
				item.b,
				item.plus,
				item.minus
			);
		else if (item.type === 'K')
			write(
				`${card('B', item)} ${at(item.out)} 0 V=min(${rail(item.high)}, max(${rail(item.low)}, 1e6*V(${at(item.plus)},${at(item.minus)})))`,
				item.out,
				item.plus,
				item.minus
			);
		else if (item.type === 'A') {
			/*
			 * The engine integrates: dv/dt = 2π · f · (v₊ − v₋). Here a current fills one nanofarad at
			 * that rate. Beyond a supply a much stronger current holds it, so that it does not wind up.
			 */
			const [own, inside] = [card('B', item), free(item.part.replace(/\W/g, '_') + '_level')];
			const rate = 2 * Math.PI * item.speed * 1e-9;
			const [high, low, level] = [rail(item.high), rail(item.low), `V(${inside})`];
			const ends = [item.out, item.plus, item.minus];
			write(
				`${ref('B_' + inside)} 0 ${inside} I=${rate.toExponential(4)}*V(${at(item.plus)},${at(item.minus)})-${(rate * 1e3).toExponential(4)}*(max(${level}-(${high}),0)+min(${level}-(${low}),0))`,
				...ends
			);
			write(`${ref('C_' + inside)} ${inside} 0 1e-9 IC=0`, ...ends);
			write(`${own} ${at(item.out)} 0 V=min(${high}, max(${low}, ${level}))`, ...ends);
		} else if (item.type === 'G') {
			const holds = (name: string) => `(V(${name})>${figure(logic / 2)})`;
			const on = (node: number) => (node < 0 ? '(0)' : holds(at(node)));
			const high = figure(logic);
			const read = item.pins.map(on);
			const { op } = item.gate;
			if (item.schmitt) {
				gaps.push(item.part);
				write(`* ${item.part} is missing: its two thresholds have no card here`, ...item.pins);
				continue;
			}
			if (!item.gate.keeps) {
				item.outs.forEach((out, i) => {
					const text = i ? CARRY : COMBINE[op];
					if (text)
						write(
							`${card('B', item)} ${at(out)} 0 V=${text(read)} ? ${high} : 0`,
							out,
							...item.pins
						);
				});
				continue;
			}
			/*
			 * A bit is the charge of a small capacitor. A behavioural source drives it to a new level
			 * while the part listens, and to the level that it already has while the part holds. An
			 * edge-triggered part is two of these in a row that listen in turn.
			 */
			const id = item.part.replace(/\W/g, '_');
			const cell = free(id + '_bit');
			const bit = (keep: string, rule: string) => {
				const goal = free(keep + '_goal');
				const cards = [
					`${ref('B_' + keep)} ${goal} 0 V=${rule.replaceAll('@', holds(keep))} ? ${high} : 0`,
					`${ref('R_' + keep)} ${goal} ${keep} 1`,
					`${ref('C_' + keep)} ${keep} 0 ${figure(step / 20)} IC=0`
				];
				for (const text of cards) write(text, ...item.pins);
			};
			const pin = (name: string) => read[item.gate.inputs.indexOf(name)] ?? '(0)';
			const force = (rule: string) => `(${pin('preset')} || (!${pin('clear')} && ${rule}))`;
			const [clock, last] = [pin('clock'), holds(cell)];
			if (op === 'sr-latch') bit(cell, `(!${pin('r')} && (${pin('s')} || @))`);
			else if (op === 'd-latch')
				bit(cell, force(`((${clock} && ${pin('d')}) || (!${clock} && @))`));
			else {
				const data =
					op === 't'
						? `((${pin('t')} && !${last}) || (!${pin('t')} && ${last}))`
						: op === 'jk'
							? `((${pin('j')} && !${last}) || (!${pin('k')} && ${last}))`
							: pin('d');
				const next = free(id + '_next');
				bit(next, force(`((!${clock} && ${data}) || (${clock} && @))`));
				bit(cell, force(`((${clock} && ${holds(next)}) || (!${clock} && @))`));
			}
			item.outs.forEach((out, i) =>
				write(`${card('B', item)} ${at(out)} 0 V=${i ? '!' : ''}${last} ? ${high} : 0`, out)
			);
		}
	}
	/* A switch that acts one step late changes the width of its pulse, so the step stays small. */
	const switches = elements.some((item) => ['K', 'G', 'M', 'Q', 'S'].includes(item.type));
	const tmax = switches ? Math.min(step / 10, time / 2000) : step;
	if (switches)
		lines.push(
			'* The last number of .tran is the longest step. A longer one moves the switching edges.'
		);
	if (switches || elements.some((item) => item.type === 'D'))
		lines.push(
			'* The page turns switches and diodes on at one voltage. Here they turn on over a small range,',
			'* so an amplitude or a slow change can differ a little.'
		);
	for (const part of left) lines.push(`* ${part} is missing: the engine could not read it`);
	lines.push(
		...[...models].sort(),
		`.tran ${figure(step)} ${figure(time)} 0 ${figure(tmax)} UIC`,
		'.end'
	);
	return { name: 'SPICE', language: 'spice', text: lines.join('\n'), lines: touched, gaps };
}

const join = (sign: string) => (pins: readonly string[]) => '(' + pins.join(sign) + ')';
/** cos(π n) is −1 for an odd n. A source has no remainder operator. */
const odd = (pins: readonly string[]) => `(cos(3.14159265*(${pins.join('+')}))<0)`;
const COMBINE: Partial<Record<Operation, (pins: readonly string[]) => string>> = {
	and: join(' && '),
	nand: (pins) => '!' + join(' && ')(pins),
	or: join(' || '),
	nor: (pins) => '!' + join(' || ')(pins),
	xor: odd,
	xnor: (pins) => '!' + odd(pins),
	not: ([pin]) => '!' + pin,
	buffer: ([pin]) => pin!,
	mux: ([a, b, select]) => `((${select} && ${b}) || (!${select} && ${a}))`,
	adder: odd
};
const CARRY = (pins: readonly string[]) => `((${pins.join('+')})>1.5)`;

/** When a timed switch moves, found by halving. */
function change(closed: (time: number) => boolean, time: number): number {
	const first = closed(0);
	if (closed(time) === first) return 1e9;
	let [low, high] = [0, time];
	for (let i = 0; i < 50; i += 1) {
		const middle = (low + high) / 2;
		if (closed(middle) === first) low = middle;
		else high = middle;
	}
	return high;
}
