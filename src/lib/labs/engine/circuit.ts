/**
 * The circuit engine: voltages and currents over time.
 *
 * It writes Kirchhoff's current law for every net and solves the equations again at each small step
 * of time. A diode, a transistor or an amplifier at its limit is treated as one straight line at a
 * time: on or off, linear or saturated. After each solution the engine asks whether every part is
 * still on the line it was given. If one is not, that part changes line and the step is solved
 * again. This is why a switching circuit is quick here, and why nothing between "on" and "off" is
 * modelled.
 */
import type { SchematicComponent } from '@schemd/core';
import { plainNumber, quantities, quantity, say } from '../bench.ts';
import { gateFor, openPins, unusedPins, type Gate, type Level } from './gates.ts';
import {
	blank,
	isWhole,
	netTracks,
	pinNets,
	variantOf,
	type Circuit,
	type PartModel,
	type Problem,
	type Run,
	type RunEvent
} from './run.ts';
import { figure, writeSpice } from './spice.ts';

/** A leak from every net to ground, so that a net with no path still has a voltage. */
const LEAK = 1e-9;
const OFF = 1e-9;
const MAX_STEPS = 120_000;
/** A comparator can change sides at any sixteenth of a step. */
const PARTS = 16;
/** The resistance of a gate or a comparator at its output. */
const DRIVE = 1;
const TURN = 2 * Math.PI;

type Wave = (time: number) => number;

/** Everything the solver knows about a part. Each node is an index, or -1 for ground. */
export type Element =
	| { readonly type: 'R'; readonly part: string; a: number; b: number; ohms: number }
	| {
			readonly type: 'C' | 'L';
			readonly part: string;
			a: number;
			b: number;
			value: number;
			start: number;
	  }
	| {
			readonly type: 'V';
			readonly part: string;
			a: number;
			b: number;
			wave: Wave;
			/** The source as SPICE writes it. */ card: string;
	  }
	| {
			readonly type: 'I';
			readonly part: string;
			a: number;
			b: number;
			wave: Wave;
			/** The source as SPICE writes it. */ card: string;
	  }
	| {
			readonly type: 'D';
			readonly part: string;
			a: number;
			b: number;
			drop: number;
			ohms: number;
			led?: boolean;
			/** Inside a transistor: how its current counts towards the part's own. */ inside?:
				1 | -1 | 0;
	  }
	| {
			readonly type: 'M';
			readonly part: string;
			a: number;
			b: number;
			gate: number;
			sign: 1 | -1;
			threshold: number;
			ohms: number;
	  }
	| {
			readonly type: 'Q';
			readonly part: string;
			a: number;
			b: number;
			junction: number;
			ohms: number;
	  }
	| {
			readonly type: 'S';
			readonly part: string;
			a: number;
			b: number;
			closed: (time: number) => boolean;
	  }
	| {
			readonly type: 'A';
			readonly part: string;
			out: number;
			plus: number;
			minus: number;
			high: Rail;
			low: Rail;
			speed: number;
	  }
	| {
			readonly type: 'K';
			readonly part: string;
			out: number;
			plus: number;
			minus: number;
			high: Rail;
			low: Rail;
	  }
	| {
			readonly type: 'G';
			readonly part: string;
			gate: Gate;
			pins: readonly number[];
			outs: readonly number[];
			schmitt: boolean;
	  }
	| {
			readonly type: 'E';
			readonly part: string;
			a: number;
			b: number;
			plus: number;
			minus: number;
			gain: number;
	  };
type Rail = { readonly node: number } | { readonly volts: number };

export interface Lowered {
	readonly elements: readonly Element[];
	readonly models: readonly PartModel[];
	readonly problems: readonly Problem[];
	/** Net ids by node index. Nodes after them are inside a part. */
	readonly nodes: readonly string[];
	readonly size: number;
	readonly logic: number;
	readonly node: (part: string, pin: string) => number;
	/** Parts that the engine could not read or has no model for. */
	readonly gaps: readonly string[];
}

/** Turn each part into the few laws the solver knows. */
export function lower(circuit: Circuit): Lowered {
	const { document, netlist, bench } = circuit;
	const netOf = pinNets(netlist);
	const grounds = new Set(
		document.components.filter((part) => part.kind === 'ground').map((part) => netOf(part.id, 'in'))
	);
	const nodes = netlist.nets.map((net) => net.id).filter((id) => !grounds.has(id));
	const index = new Map(nodes.map((id, i) => [id, i]));
	let size = nodes.length;
	const elements: Element[] = [];
	const models: PartModel[] = [];
	const problems: Problem[] = [];
	const logic = quantity(bench.settings.get('logic')?.text ?? '', 'V') ?? 5;
	const starts = bench.settings.get('start')?.text ?? '';
	const ports = new Map(netlist.nodes.map((item) => [item.id, item.ports]));
	const motors = new Map<string, readonly [number, number]>();
	const gaps: string[] = [];
	if (!grounds.size)
		problems.push({ says: 'Add a ground symbol. Every voltage is measured from it.' });

	/** A pin without a wire gets a node of its own. */
	const node = (part: string, pin: string): number => {
		const net = netOf(part, pin);
		if (net === undefined) {
			const key = part + '.' + pin;
			if (!index.has(key)) index.set(key, size++);
			return index.get(key)!;
		}
		return grounds.has(net) ? -1 : index.get(net)!;
	};
	const order = (part: SchematicComponent) => (part.label?.toLowerCase().includes('tacho') ? 1 : 0);
	const add = (part: SchematicComponent): void => {
		const { id } = part;
		const kind = part.kind as string;
		const label = part.label ?? '';
		const variant = variantOf(part);
		const line = bench.lines.get(id) ?? 1;
		const pin = (name: string) => node(id, name);
		const model = (law: string, ...values: string[]) =>
			models.push({ part: id, line, law, values });
		const need = (unit: string, says: string): number => {
			const value = quantity(label, unit);
			if (value !== undefined && value > 0) return value;
			problems.push({ line, part: id, says });
			return NaN;
		};
		/** A value that the label may leave out. One that is written must make sense. */
		const other = (unit: string, fallback: number, after?: string): number => {
			const value = quantity(label, unit, after);
			if (value === undefined) return fallback;
			if (value > 0) return value;
			problems.push({ line, part: id, says: 'The values of {0} must be above zero.' });
			return fallback;
		};
		const late = (word: string): number => {
			const value = quantity(label, 's', word) ?? 0;
			if (value < 0) problems.push({ line, part: id, says: 'A time of {0} is below zero.' });
			return Math.max(0, value);
		};
		const rails = (supply: number): readonly [Rail, Rail] => {
			const found = quantities(label).find((item) => item.unit === 'V');
			const both = Boolean(found && /±\s*$/.test(label.slice(0, found.from)));
			const one = found?.value;
			const high = one ?? supply;
			return [
				netOf(id, 'v+') ? { node: pin('v+') } : { volts: high },
				netOf(id, 'v-')
					? { node: pin('v-') }
					: { volts: both || (one === undefined && supply === 12) ? -high : 0 }
			];
		};
		const limits = ([high, low]: readonly [Rail, Rail]) =>
			[
				'volts' in low ? say(low.volts, 'V') : 'v−',
				'volts' in high ? say(high.volts, 'V') : 'v+'
			] as const;

		if (['ground', 'junction', 'testpoint', 'port', 'connector'].includes(kind)) return;
		if (kind === 'resistor') {
			const ohms = need('Ω', '{0} needs a resistance in its label, such as "10 kΩ".');
			elements.push({ type: 'R', part: id, a: pin('in'), b: pin('out'), ohms });
			model('i = v / R, with R = {0}', say(ohms, 'Ω'));
		} else if (kind === 'capacitor' || kind === 'inductor') {
			const unit = kind === 'capacitor' ? 'F' : 'H';
			const value = need(
				unit,
				kind === 'capacitor'
					? '{0} needs a capacitance in its label, such as "100 nF".'
					: '{0} needs an inductance in its label, such as "47 µH".'
			);
			const start = quantity(starts, unit === 'F' ? 'V' : 'A', id) ?? 0;
			elements.push({
				type: unit === 'F' ? 'C' : 'L',
				part: id,
				a: pin('in'),
				b: pin('out'),
				value,
				start
			});
			model(
				unit === 'F'
					? 'i = C · dv/dt, with C = {0}, starting at {1}'
					: 'v = L · di/dt, with L = {0}, starting at {1}',
				say(value, unit),
				say(start, unit === 'F' ? 'V' : 'A')
			);
		} else if (kind === 'source') {
			const current = variant.startsWith('current');
			const unit = current ? 'A' : 'V';
			if (variant === 'vcvs') {
				const gain = plainNumber(label) ?? (/\d/.test(label) ? NaN : 1);
				if (!Number.isFinite(gain))
					problems.push({
						line,
						part: id,
						says: '{0} needs a plain number as its gain, such as "2.5".'
					});
				elements.push({
					type: 'E',
					part: id,
					a: pin('positive'),
					b: pin('negative'),
					plus: pin('control-positive'),
					minus: pin('control-negative'),
					gain
				});
				model('Holds {0} times the voltage between its control pins', String(gain));
				return;
			}
			if (['vccs', 'ccvs', 'cccs'].includes(variant)) {
				problems.push({ line, part: id, says: 'The circuit engine has no model for {0}.' });
				return;
			}
			const size = quantity(label, unit) ?? NaN;
			if (!Number.isFinite(size))
				problems.push({ line, part: id, says: '{0} needs a voltage or a current in its label.' });
			const base = quantity(label, unit, 'on') ?? 0;
			const [after, rise] = [late('after'), late('rise')];
			const share = quantity(label, '%');
			const duty = (share ?? 50) / 100;
			const triangle = /triangle/i.test(label);
			/* One step needs no frequency. Everything that repeats does. */
			const repeats =
				variant.endsWith('ac') ||
				(variant.endsWith('pulse') &&
					(triangle || share !== undefined || quantity(label, 'Hz') !== undefined));
			const hertz = repeats
				? need(
						'Hz',
						'{0} repeats, so it needs a frequency above zero in its label, such as "1 kHz".'
					)
				: 0;
			if (!(duty > 0 && duty < 1))
				problems.push({
					line,
					part: id,
					says: 'The share of time for {0} must be between 0 % and 100 %.'
				});
			if (!Number.isFinite(size) || !Number.isFinite(hertz)) return;
			let wave: Wave = () => size;
			let card = 'DC ' + figure(size);
			if (variant.endsWith('ac')) {
				wave = (time) => base + size * Math.sin(TURN * hertz * time);
				card = `SIN(${figure(base)} ${figure(size)} ${figure(hertz)})`;
				model(
					'A sine of {0} at {1} around {2}',
					say(size, unit),
					say(hertz, 'Hz'),
					say(base, unit)
				);
			} else if (variant.endsWith('pulse')) {
				if (triangle) {
					wave = (time) => {
						const share = (time * hertz) % 1;
						return base + size * (share < 0.5 ? 2 * share : 2 - 2 * share);
					};
					card = `PULSE(${[base, base + size, 0, 0.5 / hertz, 0.5 / hertz, 1e-12, 1 / hertz].map(figure).join(' ')})`;
					model(
						'A triangle from {0} to {1} at {2}',
						say(base, unit),
						say(base + size, unit),
						say(hertz, 'Hz')
					);
				} else if (hertz) {
					const edge = Math.min(1e-9, Math.min(duty, 1 - duty) / (10 * hertz));
					const pulse = Math.max(edge, duty / hertz - edge);
					wave = (time) => base + ((time * hertz) % 1 < duty ? size : 0);
					card = `PULSE(${[base, base + size, 0, edge, edge, pulse, 1 / hertz].map(figure).join(' ')})`;
					model(
						'A square wave from {0} to {1} at {2}, high for {3} of each period',
						say(base, unit),
						say(base + size, unit),
						say(hertz, 'Hz'),
						say(duty * 100, '%')
					);
				} else {
					wave = (time) =>
						base +
						size * (rise ? Math.min(1, Math.max(0, (time - after) / rise)) : Number(time >= after));
					card = `PWL(0 ${figure(base)} ${figure(after)} ${figure(base)} ${figure(after + (rise || 1e-9))} ${figure(base + size)})`;
					model(
						'Steps from {0} to {1} after {2}',
						say(base, unit),
						say(base + size, unit),
						say(after, 's')
					);
				}
			} else {
				if (after) {
					wave = (time) => (time >= after ? size : 0);
					card = `PWL(0 0 ${figure(after)} 0 ${figure(after + 1e-9)} ${figure(size)})`;
				}
				if (after) model('Holds {0} from {1} on', say(size, unit), say(after, 's'));
				else model('Holds {0}', say(size, unit));
			}
			elements.push({
				type: current ? 'I' : 'V',
				part: id,
				a: pin('positive'),
				b: pin('negative'),
				wave,
				card
			});
		} else if (kind === 'power') {
			const volts = quantity(label, 'V') ?? logic;
			const card = 'DC ' + figure(volts);
			const wired = elements.find(
				(item): item is Extract<Element, { type: 'V' }> =>
					item.type === 'V' && item.a === pin('in') && item.b === -1
			);
			/* Several supply symbols of the same voltage on one net are one supply. */
			if (wired && wired.card === card) {
				model('Holds {0}', say(volts, 'V'));
				return;
			}
			if (wired) {
				problems.push({
					line,
					part: id,
					says: '{0} sets a different voltage on a net that another supply already holds.'
				});
				return;
			}
			elements.push({
				type: 'V',
				part: id,
				a: pin('in'),
				b: -1,
				wave: () => volts,
				card
			});
			model('Holds {0}', say(volts, 'V'));
		} else if (kind === 'diode') {
			const drops: Record<string, number> = { schottky: 0.35, led: 1.9, standard: 0.7 };
			if (!(variant in drops)) {
				problems.push({ line, part: id, says: 'The circuit engine has no model for {0}.' });
				return;
			}
			const drop = other('V', drops[variant]!);
			const ohms = variant === 'led' ? 10 : 0.1;
			elements.push({
				type: 'D',
				part: id,
				a: pin('anode'),
				b: pin('cathode'),
				drop,
				ohms,
				led: variant === 'led'
			});
			model('Conducts above {0}, then {1} in series', say(drop, 'V'), say(ohms, 'Ω'));
		} else if (kind === 'transistor') {
			if (variant === 'nmos' || variant === 'pmos') {
				const sign = variant === 'nmos' ? 1 : -1;
				const ohms = other('Ω', 0.05);
				const threshold = 2;
				const [drain, source] = [pin('drain'), pin('source')];
				elements.push(
					{ type: 'M', part: id, a: drain, b: source, gate: pin('gate'), sign, threshold, ohms },
					{
						type: 'D',
						part: id,
						a: sign > 0 ? source : drain,
						b: sign > 0 ? drain : source,
						drop: 0.7,
						ohms: 0.05,
						inside: sign > 0 ? -1 : 1
					}
				);
				model(
					sign > 0
						? 'A switch of {0}, closed while the gate is {1} above the source, with a diode across it'
						: 'A switch of {0}, closed while the gate is {1} below the source, with a diode across it',
					say(ohms, 'Ω'),
					say(threshold, 'V')
				);
			} else if (variant === 'npn' || variant === 'pnp') {
				const [base, collector, emitter] = [pin('base'), pin('collector'), pin('emitter')];
				const junction = elements.length;
				const up = variant === 'npn';
				elements.push(
					{
						type: 'D',
						part: id,
						a: up ? base : emitter,
						b: up ? emitter : base,
						drop: 0.7,
						ohms: 10,
						inside: 0
					},
					{ type: 'Q', part: id, a: collector, b: emitter, junction, ohms: 5 }
				);
				model(
					'A switch of {0} from collector to emitter, closed while base current flows',
					say(5, 'Ω')
				);
			} else problems.push({ line, part: id, says: 'The circuit engine has no model for {0}.' });
		} else if (kind === 'switch' && variant.startsWith('spst')) {
			const starts = variant === 'spst-closed';
			const at = quantity(label, 's', 'at');
			if (at !== undefined && at < 0)
				problems.push({ line, part: id, says: 'A time of {0} is below zero.' });
			elements.push({
				type: 'S',
				part: id,
				a: pin('in'),
				b: pin('out'),
				closed: (time) => (at !== undefined && time >= at ? !starts : starts)
			});
			if (at === undefined) model(starts ? 'Closed' : 'Open');
			else model(starts ? 'Opens at {0}' : 'Closes at {0}', say(at, 's'));
		} else if (kind === 'amplifier' && variant !== 'instrumentation') {
			const ends = rails(variant === 'comparator' ? logic : 12);
			const shared = {
				part: id,
				out: pin('out'),
				plus: pin('positive'),
				minus: pin('negative'),
				high: ends[0],
				low: ends[1]
			};
			if (variant === 'comparator') {
				elements.push({ type: 'K', ...shared });
				model('Goes to {1} while + is above −, and to {0} otherwise', ...limits(ends));
			} else {
				const speed = other('Hz', 3e6);
				elements.push({ type: 'A', ...shared, speed });
				model(
					'dv/dt = 2π · {2} · (v₊ − v₋), held between {0} and {1}',
					...limits(ends),
					say(speed, 'Hz')
				);
			}
		} else if (kind === 'load') {
			if (variant === 'motor' && /tacho on (\w+)/i.test(label)) {
				const shaft = /tacho on (\w+)/i.exec(label)![1]!;
				const speed = motors.get(shaft);
				if (!speed) problems.push({ line, part: id, says: '{0} names a motor that is not here.' });
				else {
					elements.push({
						type: 'E',
						part: id,
						a: pin('in'),
						b: pin('out'),
						plus: speed[0],
						minus: speed[1],
						gain: 1
					});
					model('Gives the voltage that the speed of {0} generates', shaft);
				}
			} else if (variant === 'motor') {
				const ohms = other('Ω', 2);
				const settle = other('s', 0.08);
				const brake = quantity(label, 'A') ?? 0;
				const after = late('after');
				const speed = size++;
				const back = pin('out');
				motors.set(id, [speed, back]);
				elements.push(
					{ type: 'R', part: id, a: pin('in'), b: speed, ohms },
					/* Speed is a voltage here, so the inertia of the rotor behaves as a capacitor. */
					{ type: 'C', part: id + ' inertia', a: speed, b: back, value: settle / ohms, start: 0 },
					{ type: 'R', part: id + ' friction', a: speed, b: back, ohms: ohms * 20 }
				);
				if (brake)
					elements.push({
						type: 'I',
						part: id + ' brake',
						a: speed,
						b: back,
						wave: (time) => (time >= after ? brake : 0),
						card: `PWL(0 0 ${figure(after)} 0 ${figure(after + 1e-6)} ${figure(brake)})`
					});
				model(
					'A winding of {0}, and a voltage that follows the speed. It reaches most of its speed in {1}',
					say(ohms, 'Ω'),
					say(settle, 's')
				);
			} else {
				const ohms = other('Ω', 8);
				elements.push({ type: 'R', part: id, a: pin('in'), b: pin('out'), ohms });
				model('i = v / R, with R = {0}', say(ohms, 'Ω'));
			}
		} else if (kind === 'logic' || kind === 'clock') {
			const hertz = kind === 'clock' ? need('Hz', '{0} needs a frequency in its label.') : 0;
			const high = variant === 'high' ? logic : 0;
			if (!Number.isFinite(hertz)) return;
			const edge = hertz ? Math.min(1e-9, 0.05 / hertz) : 1e-9;
			const pulse = hertz ? Math.max(edge, 0.5 / hertz - edge) : 0;
			elements.push({
				type: 'V',
				part: id,
				a: pin('out'),
				b: -1,
				wave: kind === 'clock' ? (time) => ((time * hertz) % 1 < 0.5 ? 0 : logic) : () => high,
				card:
					kind === 'clock'
						? `PULSE(0 ${figure(logic)} ${[0.5 / hertz, edge, edge, pulse, 1 / hertz].map(figure).join(' ')})`
						: 'DC ' + figure(high)
			});
			if (kind === 'clock')
				model(
					'A square wave from {0} to {1} at {2}, high for {3} of each period',
					'0 V',
					say(logic, 'V'),
					say(hertz, 'Hz'),
					'50 %'
				);
			else model('Holds {0}', say(high, 'V'));
		} else {
			const gate = gateFor(part, ports.get(id) ?? []);
			if (!gate) {
				problems.push({ line, part: id, says: 'The circuit engine has no model for {0}.' });
				return;
			}
			const names = ports.get(id) ?? [];
			const wired = (name: string) => netOf(id, name) !== undefined;
			for (const name of unusedPins(gate, names, wired))
				problems.push({
					line,
					part: id + '.' + name,
					says: 'The model of this part does not read the pin {0}.'
				});
			for (const name of openPins(gate, names, wired))
				problems.push({
					line,
					part: id + '.' + name,
					says: 'No wire reaches {0}, so it counts as 0.',
					note: true
				});
			elements.push({
				type: 'G',
				part: id,
				gate,
				pins: gate.inputs.map((name) => (netOf(id, name) ? pin(name) : -1)),
				outs: gate.outputs.map((name) => pin(name)),
				schmitt: variant.startsWith('schmitt')
			});
			models.push({ part: id, line, law: gate.law, values: [] });
		}
	};
	for (const part of [...document.components].sort((a, b) => order(a) - order(b))) {
		if (circuit.bad?.has(part.id)) {
			gaps.push(part.id);
			continue;
		}
		const [parts, said] = [elements.length, problems.length];
		add(part);
		/* A part with a problem is left out whole, so no invalid number reaches a table or a deck. */
		if (problems.slice(said).every((problem) => problem.note)) continue;
		elements.length = parts;
		gaps.push(part.id);
	}
	models.sort((a, b) => a.line - b.line);
	return { elements, models, problems, nodes, size, logic, node, gaps };
}

/** Split a matrix once, then solve it for many right-hand sides. */
interface Split {
	readonly a: Float64Array;
	readonly rows: Int32Array;
}
function split(a: Float64Array, n: number): Split | undefined {
	const rows = Int32Array.from({ length: n }, (_, i) => i);
	for (let k = 0; k < n; k += 1) {
		let best = k;
		for (let i = k + 1; i < n; i += 1)
			if (Math.abs(a[i * n + k]!) > Math.abs(a[best * n + k]!)) best = i;
		if (!(Math.abs(a[best * n + k]!) > 1e-18)) return undefined;
		if (best !== k) {
			for (let j = 0; j < n; j += 1) {
				const kept = a[k * n + j]!;
				a[k * n + j] = a[best * n + j]!;
				a[best * n + j] = kept;
			}
			const row = rows[k]!;
			rows[k] = rows[best]!;
			rows[best] = row;
		}
		for (let i = k + 1; i < n; i += 1) {
			const factor = a[i * n + k]! / a[k * n + k]!;
			a[i * n + k] = factor;
			if (factor) for (let j = k + 1; j < n; j += 1) a[i * n + j]! -= factor * a[k * n + j]!;
		}
	}
	return { a, rows };
}
function solve({ a, rows }: Split, b: Float64Array, x: Float64Array, n: number): void {
	for (let i = 0; i < n; i += 1) {
		let sum = b[rows[i]!]!;
		for (let j = 0; j < i; j += 1) sum -= a[i * n + j]! * x[j]!;
		x[i] = sum;
	}
	for (let i = n - 1; i >= 0; i -= 1) {
		let sum = x[i]!;
		for (let j = i + 1; j < n; j += 1) sum -= a[i * n + j]! * x[j]!;
		x[i] = sum / a[i * n + i]!;
	}
}

export function runCircuit(circuit: Circuit): Run {
	const found = lower(circuit);
	const { elements, nodes, logic } = found;
	const problems = [...found.problems];
	const tracks = netTracks(circuit);
	const time = quantity(circuit.bench.settings.get('run')?.text ?? '', 's') ?? 1e-2;
	const asked = quantity(circuit.bench.settings.get('run')?.text ?? '', 's', 'step') ?? time / 4000;
	const count = Math.min(MAX_STEPS, Math.max(2, Math.round(time / asked)));
	const dt = time / count;
	if (time / asked > MAX_STEPS + 1)
		problems.push({
			line: circuit.bench.settings.get('run')?.line,
			says: 'This run has too many steps, so each step was made longer.',
			note: true
		});
	const branches = elements.filter((item) => ['V', 'A', 'E'].includes(item.type));
	const rowOf = new Map(branches.map((item, i) => [item, found.size + i]));
	const n = found.size + branches.length;
	const at = Float64Array.from({ length: count + 1 }, (_, i) => i * dt);
	const traces = nodes.map(() => new Float32Array(count + 1));
	const events: RunEvent[] = [];
	const currents: Record<string, Float32Array> = {};
	for (const item of elements)
		if (
			!item.part.includes(' ') &&
			['R', 'C', 'L', 'V', 'I', 'D', 'M', 'Q', 'S'].includes(item.type)
		)
			currents[item.part] ??= new Float32Array(count + 1);
	/** The run up to a number of moments. What was never solved has no value. */
	const answer = (solved = count + 1): Run => ({
		engine: 'circuit',
		unit: 's',
		at: at.subarray(0, solved),
		tracks,
		values: Object.fromEntries([
			...tracks
				.filter((track) => track.ground)
				.map((track) => [track.id, new Float32Array(solved)]),
			...nodes.map((id, i) => [id, traces[i]!.subarray(0, solved)])
		]) as Record<string, Float32Array>,
		currents: Object.fromEntries(
			Object.entries(currents).map(([id, trace]) => [id, trace.subarray(0, solved)])
		),
		events,
		models: found.models,
		problems,
		form: writeSpice(circuit, found, time, dt)
	});
	const halt = (moment: number, says: string): Run => {
		problems.push({ says });
		return moment ? answer(moment) : blank(answer());
	};
	const first = answer();
	if (!isWhole(first) || circuit.bad?.size || !elements.length) return blank(first);

	/* What each part remembers between steps. */
	const held = elements.map((item) => ({
		/** On or off; for an amplifier 0 is linear, 1 its high limit and 2 its low one. */
		line: 0,
		volts: item.type === 'C' ? item.start : 0,
		amps: item.type === 'L' ? item.start : 0,
		bit: 0 as Level,
		out: [0, 0] as number[],
		seen: [] as Level[],
		/** The voltage between the inputs of a comparator. */
		gap: 0
	}));
	const x = new Float64Array(n);
	const b = new Float64Array(n);
	const v = (node: number) => (node < 0 ? 0 : x[node]!);
	const rail = (side: Rail) => ('volts' in side ? side.volts : v(side.node));
	const cache = new Map<string, Split | undefined>();
	/** The length of the present step. A comparator that changes sides cuts it short. */
	let h = dt;

	/** How each part conducts on its present line: the left side of the equations. */
	const matrix = (gear: 1 | 2): Split | undefined => {
		const a = new Float64Array(n * n);
		const tie = (i: number, j: number, siemens: number) => {
			if (i >= 0) a[i * n + i]! += siemens;
			if (j >= 0) a[j * n + j]! += siemens;
			if (i >= 0 && j >= 0) {
				a[i * n + j]! -= siemens;
				a[j * n + i]! -= siemens;
			}
		};
		const set = (row: number, column: number, value: number) => {
			if (row >= 0 && column >= 0) a[row * n + column]! += value;
		};
		for (let i = 0; i < found.size; i += 1) a[i * n + i] = LEAK;
		elements.forEach((item, k) => {
			const { line } = held[k]!;
			if (item.type === 'R') tie(item.a, item.b, 1 / item.ohms);
			else if (item.type === 'C') tie(item.a, item.b, (gear * item.value) / h);
			else if (item.type === 'L') tie(item.a, item.b, h / (gear * item.value));
			else if (item.type === 'D' || item.type === 'M' || item.type === 'Q')
				tie(item.a, item.b, line ? 1 / item.ohms : OFF);
			else if (item.type === 'S') tie(item.a, item.b, line ? 100 : OFF);
			else if (item.type === 'K') tie(item.out, -1, 1 / DRIVE);
			else if (item.type === 'G') for (const out of item.outs) tie(out, -1, 1 / DRIVE);
			else if (item.type === 'V' || item.type === 'E') {
				const row = rowOf.get(item)!;
				set(item.a, row, 1);
				set(item.b, row, -1);
				set(row, item.a, 1);
				set(row, item.b, -1);
				if (item.type === 'E') {
					set(row, item.plus, -item.gain);
					set(row, item.minus, item.gain);
				}
			} else if (item.type === 'A') {
				const row = rowOf.get(item)!;
				set(item.out, row, 1);
				set(row, item.out, 1);
				if (!line) {
					set(row, item.plus, -h * TURN * item.speed);
					set(row, item.minus, h * TURN * item.speed);
				}
			}
		});
		return split(a, n);
	};

	/** What drives the equations at this step: the right side. */
	const drive = (now: number, gear: 1 | 2) => {
		b.fill(0);
		const push = (node: number, amps: number) => {
			if (node >= 0) b[node]! += amps;
		};
		elements.forEach((item, k) => {
			const state = held[k]!;
			if (item.type === 'C') {
				const amps = ((gear * item.value) / h) * state.volts + (gear === 2 ? state.amps : 0);
				push(item.a, amps);
				push(item.b, -amps);
			} else if (item.type === 'L') {
				const amps = state.amps + (gear === 2 ? (h / (2 * item.value)) * state.volts : 0);
				push(item.a, -amps);
				push(item.b, amps);
			} else if (item.type === 'D' && state.line) {
				push(item.a, item.drop / item.ohms);
				push(item.b, -item.drop / item.ohms);
			} else if (item.type === 'I') {
				push(item.a, -item.wave(now));
				push(item.b, item.wave(now));
			} else if (item.type === 'V') b[rowOf.get(item)!] = item.wave(now);
			else if (item.type === 'A') b[rowOf.get(item)!] = state.out[state.line]!;
			else if (item.type === 'K') push(item.out, state.out[0]! / DRIVE);
			else if (item.type === 'G') item.outs.forEach((out, i) => push(out, state.out[i]! / DRIVE));
		});
	};

	/** The line each part belongs on, given this solution. */
	const wanted = (item: Element, k: number, now: number): number => {
		const { line, out } = held[k]!;
		if (item.type === 'D') {
			const across = v(item.a) - v(item.b);
			return Number(line ? across > item.drop - 1e-9 : across > item.drop + 1e-9);
		}
		if (item.type === 'M') {
			const drive = item.sign * (v(item.gate) - v(item.b));
			return Number(drive > item.threshold + (line ? -0.02 : 0.02));
		}
		if (item.type === 'Q') return held[item.junction]!.line;
		if (item.type === 'S') return Number(item.closed(now));
		if (item.type === 'A') {
			const pull = v(item.plus) - v(item.minus);
			if (line === 1) return pull < 0 ? 0 : 1;
			if (line === 2) return pull > 0 ? 0 : 2;
			return v(item.out) > out[1]! + 1e-9 ? 1 : v(item.out) < out[2]! - 1e-9 ? 2 : 0;
		}
		return line;
	};

	const says = (k: number, line: number): string | undefined => {
		const item = elements[k]!;
		if (item.type === 'D' && item.inside !== undefined) return undefined;
		if (item.type === 'A')
			return line ? '{0} reaches the end of its supply' : '{0} leaves the end of its supply';
		return line ? '{0} turns on' : '{0} turns off';
	};
	const note = (moment: number, part: string, text: string | undefined) => {
		if (text && events.length < 20_000) events.push({ moment, part, says: text });
	};

	/** Comparators and gates read the finished step and answer in the next one. */
	const digital = (moment: number) => {
		elements.forEach((item, k) => {
			const state = held[k]!;
			if (item.type === 'A') {
				state.out[0] = v(item.out);
				state.out[1] = rail(item.high);
				state.out[2] = rail(item.low);
			} else if (item.type === 'K') {
				state.gap = v(item.plus) - v(item.minus);
				const up: Level = state.gap > 0 ? 1 : 0;
				if (up !== state.bit && moment)
					note(moment, item.part, up ? '{0} goes high' : '{0} goes low');
				state.bit = up;
				state.out[0] = rail(up ? item.high : item.low);
			} else if (item.type === 'G') {
				const now = item.pins.map((pin, i): Level => {
					const share = v(pin) / logic;
					if (item.schmitt) return share > 2 / 3 ? 1 : share < 1 / 3 ? 0 : (state.seen[i] ?? 0);
					return share > 0.5 ? 1 : 0;
				});
				const next = item.gate.next(now, state.seen.length ? state.seen : now, state.bit);
				if (next[0] !== state.bit && moment)
					note(moment, item.part, next[0] ? '{0} goes high' : '{0} goes low');
				state.bit = next[0]!;
				state.seen = now;
				next.forEach((bit, i) => (state.out[i] = bit === 1 ? logic : 0));
			}
		});
	};
	const record = (moment: number, now: number, gear: 1 | 2) => {
		for (const trace of Object.values(currents)) trace[moment] = 0;
		nodes.forEach((_, i) => (traces[i]![moment] = x[i]!));
		elements.forEach((item, k) => {
			const state = held[k]!;
			const across = 'a' in item ? v(item.a) - v(item.b) : 0;
			let amps = 0;
			if (item.type === 'R') amps = across / item.ohms;
			else if (item.type === 'C') {
				amps = ((gear * item.value) / h) * (across - state.volts) - (gear === 2 ? state.amps : 0);
				state.volts = across;
				state.amps = amps;
			} else if (item.type === 'L') {
				amps = state.amps + (h / (gear * item.value)) * (across + (gear === 2 ? state.volts : 0));
				state.volts = across;
				state.amps = amps;
			} else if (item.type === 'D') amps = state.line ? (across - item.drop) / item.ohms : 0;
			else if (item.type === 'M' || item.type === 'Q') amps = state.line ? across / item.ohms : 0;
			else if (item.type === 'S') amps = state.line ? across * 100 : 0;
			else if (item.type === 'V') amps = x[rowOf.get(item)!]!;
			else if (item.type === 'I') amps = item.wave(now);
			const trace = currents[item.part];
			if (trace) trace[moment]! += amps * (item.type === 'D' ? (item.inside ?? 1) : 1);
		});
	};

	/* The first moment is a very short step, so a capacitor still holds what it started with. */
	let calm = 0;
	elements.forEach((item, k) => {
		if (item.type === 'A')
			held[k]!.out = [
				0,
				'volts' in item.high ? item.high.volts : 1e3,
				'volts' in item.low ? item.low.volts : -1e3
			];
	});
	/** Solve one step that ends at `now`. Every part must end on the line that it was solved with. */
	const attempt = (now: number): 1 | 2 | 'stalled' | undefined => {
		let gear: 1 | 2 = calm > 1 ? 2 : 1;
		let settled = false;
		for (let pass = 0; pass < 60 && !settled; pass += 1) {
			const key =
				gear + ' ' + Math.round((h / dt) * PARTS) + ' ' + held.map((state) => state.line).join('');
			let equations = cache.get(key);
			if (!equations && !cache.has(key)) {
				if (cache.size > 3000) cache.clear();
				equations = matrix(gear);
				cache.set(key, equations);
			}
			if (!equations) return undefined;
			drive(now, gear);
			solve(equations, b, x, n);
			settled = true;
			for (let k = 0; k < elements.length; k += 1) {
				const next = wanted(elements[k]!, k, now);
				if (next === held[k]!.line) continue;
				held[k]!.line = next;
				settled = false;
				/* Several parts can change together. When that goes round in circles, move one at a time. */
				if (pass > 12) break;
			}
			if (!settled && gear === 2) gear = 1;
		}
		return settled ? gear : 'stalled';
	};
	/** Where in this step the first comparator changes sides, in parts of a whole step. */
	const crossing = (left: number): number => {
		let first = left;
		elements.forEach((item, k) => {
			if (item.type !== 'K') return;
			const { gap } = held[k]!;
			const next = v(item.plus) - v(item.minus);
			if (gap > 0 === next > 0 || gap === next) return;
			first = Math.min(first, Math.max(1, Math.ceil((left * gap) / (gap - next))));
		});
		return first;
	};
	for (let moment = 0; moment <= count; moment += 1) {
		if (moment === 0) {
			h = dt * 1e-6;
			const gear = attempt(0);
			if (gear === 'stalled')
				return halt(
					0,
					'This circuit did not settle at one step. A switch or transistor may be feeding back into itself.'
				);
			if (!gear)
				return halt(
					0,
					'These equations have no single answer. Look for two voltage sources in a loop.'
				);
			if (!x.every(Number.isFinite))
				return halt(0, 'The numbers grew without limit. Try a shorter step in the run line.');
			record(0, 0, gear);
			digital(0);
			continue;
		}
		for (let left = PARTS; left > 0;) {
			const before = held.map((state) => state.line);
			h = (dt * left) / PARTS;
			let taken = left;
			let gear = attempt(moment * dt);
			if (typeof gear === 'number') {
				taken = crossing(left);
				if (taken < left) {
					held.forEach((state, k) => (state.line = before[k]!));
					h = (dt * taken) / PARTS;
					gear = attempt((moment - (left - taken) / PARTS) * dt);
				}
			}
			if (gear === 'stalled')
				return halt(
					moment,
					'This circuit did not settle at one step. A switch or transistor may be feeding back into itself.'
				);
			if (!gear) {
				return halt(
					moment,
					'These equations have no single answer. Look for two voltage sources in a loop.'
				);
			}
			if (!x.every(Number.isFinite))
				return halt(moment, 'The numbers grew without limit. Try a shorter step in the run line.');
			left -= taken;
			record(moment, (moment - left / PARTS) * dt, gear);
			let moved = false;
			held.forEach((state, k) => {
				if (state.line === before[k]) return;
				moved = true;
				note(moment, elements[k]!.part, says(k, state.line));
			});
			calm = moved ? 0 : calm + 1;
			digital(moment);
		}
	}
	return answer();
}
