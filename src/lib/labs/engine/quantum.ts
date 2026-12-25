/**
 * The quantum engine: the exact state after every gate.
 *
 * It keeps all 2ⁿ complex amplitudes of the register and multiplies them by one gate at a time, in
 * the order the wires impose. A measurement splits the run into one branch for each result, with
 * its probability, so every probability shown is exact. One branch, picked by the shot number, is
 * the one the page follows.
 */
import type { SchematicComponent } from '@schemd/core';
import { quantity } from '../bench.ts';
import {
	blank,
	isWhole,
	type Circuit,
	type PartModel,
	type Problem,
	type QuantumRun,
	type Run,
	type RunEvent,
	type Track
} from './run.ts';
import { writeQasm } from './qasm.ts';

/** a + bi, as [a, b]. */
type Complex = readonly [number, number];
type Matrix = readonly [Complex, Complex, Complex, Complex];
const HALF = Math.SQRT1_2;
const turn = (angle: number): Complex => [Math.cos(angle), Math.sin(angle)];
const real = (a: number, b: number, c: number, d: number): Matrix => [
	[a, 0],
	[b, 0],
	[c, 0],
	[d, 0]
];
const phase = (angle: number): Matrix => [[1, 0], [0, 0], [0, 0], turn(angle)];

export const FIXED: Readonly<Record<string, Matrix>> = {
	hadamard: real(HALF, HALF, HALF, -HALF),
	xgate: real(0, 1, 1, 0),
	ygate: [
		[0, 0],
		[0, -1],
		[0, 1],
		[0, 0]
	],
	zgate: real(1, 0, 0, -1),
	sgate: phase(Math.PI / 2),
	sdg: phase(-Math.PI / 2),
	tgate: phase(Math.PI / 4),
	tdg: phase(-Math.PI / 4)
};
const TURNS: Readonly<Record<string, (angle: number) => Matrix>> = {
	phase,
	rx: (a) => [
		[Math.cos(a / 2), 0],
		[0, -Math.sin(a / 2)],
		[0, -Math.sin(a / 2)],
		[Math.cos(a / 2), 0]
	],
	ry: (a) => real(Math.cos(a / 2), -Math.sin(a / 2), Math.sin(a / 2), Math.cos(a / 2)),
	rz: (a) => [turn(-a / 2), [0, 0], [0, 0], turn(a / 2)]
};
const LAWS: Readonly<Record<string, string>> = {
	hadamard: '|0⟩ → (|0⟩ + |1⟩)/√2 and |1⟩ → (|0⟩ − |1⟩)/√2',
	xgate: 'Swaps |0⟩ and |1⟩',
	ygate: '|0⟩ → i|1⟩ and |1⟩ → −i|0⟩',
	zgate: 'Changes the sign of |1⟩',
	sgate: 'Turns the phase of |1⟩ by 90°',
	sdg: 'Turns the phase of |1⟩ by −90°',
	tgate: 'Turns the phase of |1⟩ by 45°',
	tdg: 'Turns the phase of |1⟩ by −45°',
	phase: 'Turns the phase of |1⟩ by {0}',
	rx: 'Rotates the qubit by {0} about x',
	ry: 'Rotates the qubit by {0} about y',
	rz: 'Rotates the qubit by {0} about z',
	cnot: 'Swaps |0⟩ and |1⟩ of the lower qubit while the upper one is |1⟩',
	cz: 'Changes the sign while both qubits are |1⟩',
	cphase: 'Turns the phase by {0} while both qubits are |1⟩',
	toffoli: 'Swaps |0⟩ and |1⟩ of the lowest qubit while both others are |1⟩',
	swap: 'Exchanges the two qubits',
	measure: 'Gives 0 or 1, and leaves the qubit in the state it reported',
	prepare: 'Starts in {0}'
};

/** Every component kind that belongs to a quantum register. */
export const QUANTUM_KINDS: ReadonlySet<string> = new Set([
	...Object.keys(LAWS),
	'qgate',
	'barrier'
]);
const MAX_BRANCHES = 1024;

/** The states that a qubit can start in, and the gates that make each of them from |0⟩. */
export const STARTS: Readonly<Record<string, readonly string[]>> = {
	'0': [],
	'1': ['xgate'],
	'+': ['hadamard'],
	'-': ['xgate', 'hadamard'],
	i: ['hadamard', 'sgate'],
	'-i': ['hadamard', 'sdg']
};
/** The state that a label asks for. A name asks for none, and undefined is a state without a model. */
export function startOf(label: string): string | undefined {
	const text = label
		.replace(/[−–]/g, '-')
		.replace(/\\rangle|\rangle|[⟩〉>]/g, '⟩')
		.trim();
	if (!/[|⟩]/.test(text)) return text in STARTS ? text : '0';
	/* A name may stand before the ket. A number or a second ket makes another state. */
	const ket = /^(?:[\p{L}_][\p{L}\d_]*(?:\s*=\s*|\s+))?\|\s*([^|⟩]*?)\s*⟩$/u.exec(text)?.[1];
	const state = ket?.replace(/^\+i$/, 'i');
	return state !== undefined && state in STARTS ? state : undefined;
}

export interface QuantumOp {
	readonly part: SchematicComponent;
	readonly kind: string;
	readonly angle: number;
	/** Qubit indices in rail order. */
	readonly on: readonly number[];
}
export interface Register {
	readonly names: readonly string[];
	readonly starts: readonly string[];
	readonly ops: readonly QuantumOp[];
	readonly tracks: readonly Track[];
	readonly models: readonly PartModel[];
	readonly problems: readonly Problem[];
}

const inputs = (pins: readonly string[]) => pins.filter((pin) => /^in\d*$/.test(pin));

/** Follow each wire from where a qubit starts to where it ends, and list the gates in order. */
export function readRegister(circuit: Circuit): Register {
	const { document, netlist, bench } = circuit;
	const pins = new Map(netlist.nodes.map((node) => [node.id, node.ports]));
	const problems: Problem[] = [];
	const models: PartModel[] = [];
	/** Which qubit arrives at a pin. */
	const arrives = new Map<string, number>();
	const next = new Map<string, { to: string; line: number }>();
	const incoming = new Set<string>();
	for (const edge of netlist.edges) {
		const fromKey = edge.from.componentId + '.' + edge.from.port;
		const toKey = edge.to.componentId + '.' + edge.to.port;
		incoming.add(toKey);
		if (next.has(fromKey)) {
			problems.push({
				line: edge.line,
				part: edge.from.componentId,
				says: 'A qubit wire cannot split at {0}.'
			});
			continue;
		}
		next.set(fromKey, { to: toKey, line: edge.line });
	}
	const names: string[] = [];
	const starts: string[] = [];
	const tracks: { id: string; name: string; pins: string[]; lines: number[] }[] = [];
	const leave = (pin: string, qubit: number) => {
		const track = tracks[qubit]!;
		track.pins.push(pin);
		const wire = next.get(pin);
		if (!wire) return;
		track.pins.push(wire.to);
		track.lines.push(wire.line);
		arrives.set(wire.to, qubit);
	};
	const waiting = document.components.filter((part) => {
		const kind = part.kind as string;
		if (
			kind !== 'prepare' &&
			!(kind === 'port' && next.has(part.id + '.out') && !incoming.has(part.id + '.in'))
		)
			return true;
		const qubit = names.length;
		const start = startOf(part.label ?? '');
		names.push(part.id);
		starts.push(start ?? '0');
		const line = bench.lines.get(part.id) ?? 1;
		if (start === undefined)
			problems.push({
				line,
				part: part.id,
				says: '{0} asks for a state that this engine cannot prepare. It knows |0⟩, |1⟩, |+⟩, |−⟩, |+i⟩ and |−i⟩.'
			});
		tracks.push({ id: part.id, name: part.id, pins: [], lines: [line] });
		if (start !== undefined)
			models.push({
				part: part.id,
				line,
				law: LAWS['prepare']!,
				values: [`|${start.replace('-', '−').replace(/^i$/, '+i')}⟩`]
			});
		leave(part.id + '.out', qubit);
		return false;
	});
	const ops: QuantumOp[] = [];
	let left = waiting.filter((part) => part.kind !== 'port');
	while (left.length) {
		/* Among the gates whose qubits have all arrived, the leftmost goes first. */
		const ready = left
			.filter((part) =>
				inputs(pins.get(part.id) ?? []).every((pin) => arrives.has(part.id + '.' + pin))
			)
			.sort((a, b) => a.x - b.x || a.y - b.y)[0];
		if (!ready) {
			for (const part of left)
				problems.push({
					line: bench.lines.get(part.id),
					part: part.id,
					says: 'No qubit reaches every input of {0}.'
				});
			break;
		}
		left = left.filter((part) => part !== ready);
		const { id } = ready;
		const kind = ready.kind as string;
		const line = bench.lines.get(id) ?? 1;
		const on = inputs(pins.get(id) ?? []).map((pin) => arrives.get(id + '.' + pin)!);
		const degrees = quantity(ready.label ?? '', '°');
		const turns = kind in TURNS || kind === 'cphase';
		if (!(kind in LAWS) && kind !== 'barrier') {
			problems.push({ line, part: id, says: 'The quantum engine has no model for {0}.' });
			break;
		}
		if (turns && degrees === undefined)
			problems.push({ line, part: id, says: '{0} needs an angle in its label, such as "90°".' });
		if (kind !== 'barrier') {
			ops.push({ part: ready, kind, angle: ((degrees ?? 0) * Math.PI) / 180, on });
			models.push({
				part: id,
				line,
				law: LAWS[kind]!,
				values: turns ? [`${degrees ?? 0}°`] : []
			});
		}
		on.forEach((qubit, i) => {
			tracks[qubit]!.lines.push(line);
			leave(id + '.' + (on.length > 1 ? 'out' + (i + 1) : 'out'), qubit);
		});
	}
	if (!names.length)
		problems.push({ says: 'Start a qubit with a prepare part, such as prepare:Q0 "|0⟩".' });
	if (names.length > 10) problems.push({ says: 'This engine stops at ten qubits.' });
	models.sort((a, b) => a.line - b.line);
	return { names, starts, ops, tracks, models, problems };
}

/** Qubit 0 is the leftmost bit of a basis state, as in |q0 q1 q2⟩. */
const bitOf = (qubits: number, qubit: number) => 1 << (qubits - 1 - qubit);

/** Multiply by a 2 × 2 matrix on one qubit, only where every control is 1. */
export function applyGate(
	state: Float64Array,
	qubits: number,
	target: number,
	controls: readonly number[],
	[a, b, c, d]: Matrix
): void {
	const bit = bitOf(qubits, target);
	const mask = controls.reduce((sum, qubit) => sum | bitOf(qubits, qubit), 0);
	for (let i = 0; i < 1 << qubits; i += 1) {
		if (i & bit || (i & mask) !== mask) continue;
		const [p, q] = [2 * i, 2 * (i | bit)];
		const [x0, x1, y0, y1] = [state[p]!, state[p + 1]!, state[q]!, state[q + 1]!];
		state[p] = a[0] * x0 - a[1] * x1 + b[0] * y0 - b[1] * y1;
		state[p + 1] = a[0] * x1 + a[1] * x0 + b[0] * y1 + b[1] * y0;
		state[q] = c[0] * x0 - c[1] * x1 + d[0] * y0 - d[1] * y1;
		state[q + 1] = c[0] * x1 + c[1] * x0 + d[0] * y1 + d[1] * y0;
	}
}

/** Where a qubit points: x, y and z of its Bloch vector. Shorter than 1 means it is entangled. */
function bloch(state: Float64Array, qubits: number, qubit: number): [number, number, number] {
	const bit = bitOf(qubits, qubit);
	let [x, y, z] = [0, 0, 0];
	for (let i = 0; i < 1 << qubits; i += 1) {
		if (i & bit) continue;
		const [p, q] = [2 * i, 2 * (i | bit)];
		const [a, b, c, d] = [state[p]!, state[p + 1]!, state[q]!, state[q + 1]!];
		x += 2 * (a * c + b * d);
		y += 2 * (a * d - b * c);
		z += a * a + b * b - c * c - d * d;
	}
	return [x, y, z];
}

/** The same numbers for the same shot, so a run can be repeated and shared. */
export function chance(seed: number): () => number {
	let state = (seed * 2654435761) >>> 0 || 1;
	return () => {
		state ^= state << 13;
		state >>>= 0;
		state ^= state >>> 17;
		state ^= state << 5;
		state >>>= 0;
		return state / 2 ** 32;
	};
}

interface Branch {
	probability: number;
	readonly state: Float64Array;
	bits: string;
}

export function runQuantum(circuit: Circuit): Run {
	const register = readRegister(circuit);
	const { names, starts, ops, tracks, models } = register;
	const problems = [...register.problems];
	const n = names.length;
	const shot = Number(/\d+/.exec(circuit.bench.settings.get('shot')?.text ?? '')?.[0] ?? 1);
	const fine = !problems.length && !circuit.bad?.size && n > 0 && n <= 10;
	const first = fine ? new Float64Array(2 << n) : new Float64Array(0);
	if (fine) {
		first[0] = 1;
		starts.forEach((start, qubit) => {
			for (const gate of STARTS[start]!) applyGate(first, n, qubit, [], FIXED[gate]!);
		});
	}
	let branches: Branch[] = [{ probability: 1, state: first, bits: '' }];
	let followed = branches[0]!;
	const roll = chance(shot);
	const states: Float32Array[] = [];
	const spheres: [number, number, number][][] = [];
	const measured: string[] = [];
	const events: RunEvent[] = [];
	const record = () => {
		states.push(Float32Array.from(followed.state));
		spheres.push(
			names.map((_, qubit) =>
				branches.reduce<[number, number, number]>(
					(sum, branch) => {
						const at = bloch(branch.state, n, qubit);
						return [0, 1, 2].map((k) => sum[k]! + branch.probability * at[k]!) as [
							number,
							number,
							number
						];
					},
					[0, 0, 0]
				)
			)
		);
	};
	if (fine) record();
	if (fine)
		for (const { part, kind, angle, on } of ops) {
			if (kind === 'measure') {
				const bit = bitOf(n, on[0]!);
				measured.push(names[on[0]!]!);
				const split: Branch[] = [];
				for (const branch of branches) {
					const halves = [0, 1].map((value) => {
						const state = branch.state.map((amplitude, i) =>
							Number((i >> 1) & bit ? 1 : 0) === value ? amplitude : 0
						);
						const share = state.reduce((sum, amplitude) => sum + amplitude * amplitude, 0);
						const scale = share > 1e-12 ? 1 / Math.sqrt(share) : 0;
						return {
							probability: branch.probability * share,
							state: state.map((amplitude) => amplitude * scale),
							bits: branch.bits + value,
							share
						};
					});
					if (branch === followed)
						followed =
							halves[0]!.share <= 1e-12
								? halves[1]!
								: halves[1]!.share <= 1e-12
									? halves[0]!
									: roll() < halves[0]!.share
										? halves[0]!
										: halves[1]!;
					split.push(...halves.filter((half) => half.share > 1e-12));
					if (split.length > MAX_BRANCHES) break;
				}
				if (split.length > MAX_BRANCHES) {
					problems.push({
						line: circuit.bench.lines.get(part.id),
						part: part.id,
						says: 'This circuit branches into too many measured outcomes.'
					});
					break;
				}
				branches = split;
				events.push({
					moment: states.length,
					part: part.id,
					says:
						followed.bits.at(-1) === '1' ? '{0} reads 1 in this shot' : '{0} reads 0 in this shot'
				});
			} else {
				const target = on.at(-1)!;
				const controls = on.slice(0, -1);
				for (const { state } of branches) {
					if (kind === 'swap') {
						const [a, b] = on as [number, number];
						applyGate(state, n, b, [a], FIXED['xgate']!);
						applyGate(state, n, a, [b], FIXED['xgate']!);
						applyGate(state, n, b, [a], FIXED['xgate']!);
					} else {
						const matrix =
							kind === 'cnot' || kind === 'toffoli'
								? FIXED['xgate']!
								: kind === 'cz'
									? FIXED['zgate']!
									: kind === 'cphase'
										? phase(angle)
										: (FIXED[kind] ?? TURNS[kind]!(angle));
						applyGate(state, n, target, controls, matrix);
					}
				}
				events.push({ moment: states.length, part: part.id, says: '{0} acts' });
			}
			record();
		}
	const results = new Map<string, number>();
	if (measured.length)
		for (const branch of branches)
			results.set(branch.bits, (results.get(branch.bits) ?? 0) + branch.probability);
	const quantum: QuantumRun = {
		qubits: names,
		states,
		bloch: spheres,
		measured,
		shot: followed.bits,
		results: [...results]
			.map(([bits, probability]) => ({ bits, probability }))
			.sort((a, b) => a.bits.localeCompare(b.bits))
	};
	const run: Run = {
		engine: 'quantum',
		unit: 'step',
		at: Float64Array.from(states, (_, i) => i),
		steps: ['', ...ops.map((op) => op.part.id)].slice(0, Math.max(1, states.length)),
		tracks,
		values: Object.fromEntries(
			names.map((name, qubit) => [
				name,
				Float32Array.from(spheres, (all) => (1 - all[qubit]![2]) / 2)
			])
		),
		currents: {},
		events,
		models,
		problems,
		quantum,
		form: writeQasm({ ...register, problems })
	};
	/* A register that was not read in full has no state to show. */
	return isWhole(run) ? run : blank(run);
}

/** How often two measured qubits agree, minus how often they differ. */
export function correlation(run: Run): number {
	return (run.quantum?.results ?? []).reduce(
		(sum, { bits, probability }) =>
			sum + ([...bits].filter((bit) => bit === '1').length % 2 ? -probability : probability),
		0
	);
}
