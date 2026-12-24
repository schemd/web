/**
 * A small linear solver for the SPICE netlists schemd-spice writes.
 *
 * It exists so a page can show what a filter does without a simulator. It covers resistors,
 * capacitors, inductors, voltage sources and the generic op amp model, and refuses everything
 * else by name. It adds nothing to the circuit: a node that no part ties to ground has no voltage
 * of its own, so it is named and given none. Every page that shows an answer calls it an estimate.
 */
import { spiceCards, spiceNode } from '../continuity/spice-cards.ts';

export interface Curve {
	/** SPICE node. */
	readonly node: string;
	/** Level at each frequency, in dB relative to the source. */
	readonly level: readonly number[];
}
export type Measurement =
	| {
			readonly kind: 'ac';
			readonly frequencies: readonly number[];
			readonly curves: readonly Curve[];
			readonly source: string;
			/** Op amps replaced by the generic model. */
			readonly models: readonly string[];
			/** Nodes with no path to ground, which therefore have no level. */
			readonly floating: readonly string[];
	  }
	| {
			readonly kind: 'dc';
			readonly volts: readonly { readonly node: string; readonly volts: number }[];
			readonly models: readonly string[];
			/** Nodes with no path for a steady current to ground, which therefore have no voltage. */
			readonly floating: readonly string[];
	  }
	| { readonly kind: 'none'; readonly reason: string; readonly part?: string };

const SCALE: Record<string, number> = {
	t: 1e12,
	g: 1e9,
	meg: 1e6,
	k: 1e3,
	m: 1e-3,
	u: 1e-6,
	n: 1e-9,
	p: 1e-12,
	f: 1e-15
};
export function spiceNumber(text: string | undefined): number {
	const found = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[tgkmunpf])?[a-z]*$/i.exec(
		text ?? ''
	);
	return found ? Number(found[1]) * (SCALE[(found[2] ?? '').toLowerCase()] ?? 1) : NaN;
}

/** Only a new source clause or the end of the card can stand in for an omitted phase. */
function acPhase(token: string | undefined): number {
	if (token === undefined || /^(?:DC|DISTOF[12])$/i.test(token)) return 0;
	if (/^(?:SIN|PULSE|PWL|EXP|SFFM|AM|TRNOISE|TRRANDOM)(?:\(|$)/i.test(token)) return 0;
	/* Reduce degrees before multiplying by π, even for very large finite values. */
	return spiceNumber(token) % 360;
}

type Element =
	| {
			readonly type: 'R' | 'C' | 'L';
			readonly a: number;
			readonly b: number;
			readonly value: number;
	  }
	| {
			readonly type: 'V';
			readonly a: number;
			readonly b: number;
			readonly ac: number;
			/** Degrees by which its sweep leads. */
			readonly phase: number;
			readonly dc: number;
	  }
	| {
			readonly type: 'E';
			readonly a: number;
			readonly plus: number;
			readonly minus: number;
			readonly gain: number;
	  };

/** A sweep solves this many equations 161 times, so the time grows with the cube of it. */
export const MAX_UNKNOWNS = 600;

const refuse = (reason: string, part?: string): Measurement => ({ kind: 'none', reason, part });

export function measure(deck: string): Measurement {
	const nodes = new Map<string, number>();
	/** The first spelling of each node, to show. */
	const names: string[] = [];
	const node = (name: string) => {
		const key = spiceNode(name);
		if (key === '0') return -1;
		if (!nodes.has(key)) names[nodes.size] = name;
		if (!nodes.has(key)) nodes.set(key, nodes.size);
		return nodes.get(key)!;
	};
	const elements: Element[] = [];
	const models: string[] = [];
	const internal = new Set<number>();
	let source: string | undefined;
	for (const card of spiceCards(deck)) {
		if (!card) continue;
		const { ref: name, type, nodes: ends, rest } = card;
		const [first = '', second = '', third = ''] = ends;
		if (type === 'R' || type === 'C' || type === 'L') {
			const value = spiceNumber(rest[0]);
			if (!(value > 0)) return refuse('This part has no numeric value.', name);
			elements.push({ type, a: node(first), b: node(second), value });
		} else if (type === 'V') {
			const acIndex = rest.findIndex((word) => word.toUpperCase() === 'AC');
			const dcIndex = rest.findIndex((word) => word.toUpperCase() === 'DC');
			const read = (index: number) => (index < 0 ? undefined : spiceNumber(rest[index + 1]));
			const ac = read(acIndex) ?? 0;
			const phase = acIndex < 0 ? 0 : acPhase(rest[acIndex + 2]);
			const dc = read(dcIndex) ?? (ac ? 0 : spiceNumber(rest[0]));
			if (![ac, phase, dc].every(Number.isFinite))
				return refuse('This source has no numeric value.', name);
			if (ac) source ??= name;
			elements.push({ type, a: node(first), b: node(second), ac, phase, dc });
		} else if (type === 'X' && rest[0] === 'SCHEMD_OPAMP') {
			models.push(name);
			const stage = node('#' + name);
			internal.add(stage);
			elements.push(
				{ type: 'R', a: node(first), b: node(second), value: 1e7 },
				{ type: 'E', a: stage, plus: node(first), minus: node(second), gain: 1e5 },
				{ type: 'R', a: stage, b: node(third), value: 50 }
			);
		} else return refuse('The solver has no model for this part.', name);
	}
	if (!elements.some((item) => item.type === 'V'))
		return refuse('Add a voltage source to measure this circuit.');

	const size = nodes.size;
	const branches = elements.filter(
		(item) => item.type === 'V' || item.type === 'E' || item.type === 'L'
	);
	const total = size + branches.length;
	if (total > MAX_UNKNOWNS) return refuse('This circuit is too large to measure here.');
	/* At rest an inductor is a wire and a capacitor is a gap. In a sweep both of them conduct. */
	const sweep = source !== undefined;
	const wire = ties(size, sweep ? [] : elements.filter((item) => item.type === 'L'));
	const island = ties(size, sweep ? elements : elements.filter((item) => item.type !== 'C'));
	const floating = (i: number) => island(i) !== size;
	const at = (frequency: number): Float64Array | undefined => {
		const width = 2 * total;
		const A = new Float64Array(total * width);
		const B = new Float64Array(width);
		const omega = 2 * Math.PI * frequency;
		const add = (row: number, column: number, real: number, imaginary = 0) => {
			if (row < 0 || column < 0) return;
			A[row * width + 2 * column]! += real;
			A[row * width + 2 * column + 1]! += imaginary;
		};
		const place = (i: number) => {
			const joined = wire(i);
			return joined === size ? -1 : joined;
		};
		for (let i = 0; i < size; i += 1) {
			/* This node is another one, so its own equation only says that it is unused. */
			if (wire(i) !== i) add(i, i, 1);
			/* One node of a floating island is its zero. No current can flow there, so this changes no
			 * difference between its nodes, and none of their voltages is reported. */
			else if (floating(i) && wire(island(i)) === i) add(i, i, 1);
		}
		for (const item of elements) {
			const a = place(item.a);
			if (item.type === 'R' || item.type === 'C') {
				const b = place(item.b);
				if (a === b) continue;
				const real = item.type === 'R' ? 1 / item.value : 0;
				const imaginary = item.type === 'C' ? omega * item.value : 0;
				add(a, a, real, imaginary);
				add(b, b, real, imaginary);
				add(a, b, -real, -imaginary);
				add(b, a, -real, -imaginary);
				continue;
			}
			const row = size + branches.indexOf(item);
			if (item.type === 'L' && !sweep) {
				add(row, row, 1);
				continue;
			}
			add(a, row, 1);
			add(row, a, 1);
			if (item.type === 'E') {
				add(row, place(item.plus), -item.gain);
				add(row, place(item.minus), item.gain);
				continue;
			}
			const b = place(item.b);
			add(b, row, -1);
			add(row, b, -1);
			if (item.type === 'V') {
				const turn = (item.phase * Math.PI) / 180;
				B[2 * row] = sweep ? item.ac * Math.cos(turn) : item.dc;
				if (sweep) B[2 * row + 1] = item.ac * Math.sin(turn);
			} else add(row, row, 0, -omega * item.value);
		}
		return solve(A, B, total);
	};
	const every = names.map((name, i) => ({ name, i })).filter(({ i }) => !internal.has(i));
	const shown = every.filter(({ i }) => !floating(i));
	const loose = every.filter(({ i }) => floating(i)).map(({ name }) => name);
	if (!shown.length)
		return refuse(
			'Nothing connects this circuit to ground, so its voltages have no reference. Add a ground symbol.'
		);
	if (source) {
		const frequencies = Array.from({ length: 161 }, (_, i) => 10 ** (1 + i / 32));
		const answers: Float64Array[] = [];
		for (const frequency of frequencies) {
			const answer = at(frequency);
			if (!answer) return refuse(SINGULAR);
			answers.push(answer);
		}
		const drive = elements.find((item) => item.type === 'V' && item.ac) as { ac: number };
		return {
			kind: 'ac',
			frequencies,
			source,
			models,
			floating: loose,
			curves: shown.map(({ name, i }) => ({
				node: name,
				level: answers.map(
					(answer) =>
						20 *
						Math.log10(
							Math.max(1e-9, Math.hypot(answer[2 * i]!, answer[2 * i + 1]!) / Math.abs(drive.ac))
						)
				)
			}))
		};
	}
	const answer = at(0);
	if (!answer) return refuse(SINGULAR);
	return {
		kind: 'dc',
		models,
		floating: loose,
		volts: [
			...shown.map(({ name, i }) => {
				const joined = wire(i);
				return { node: name, volts: joined === size ? 0 : answer[2 * joined]! };
			}),
			{ node: '0', volts: 0 }
		]
	};
}

/** Which nodes are joined by these parts, each named by its highest. Ground is node `size`. */
function ties(size: number, parts: readonly Element[]): (node: number) => number {
	const up = Array.from({ length: size + 1 }, (_, i) => i);
	const find = (node: number) => {
		let at = node < 0 ? size : node;
		while (up[at] !== at) at = up[at] = up[up[at]!]!;
		return at;
	};
	for (const part of parts) {
		/* The output of the op amp model is driven against ground. */
		const [a, b] = [find(part.a), find(part.type === 'E' ? -1 : part.b)];
		up[Math.min(a, b)] = Math.max(a, b);
	}
	return find;
}
const SINGULAR =
	'This circuit has no single answer here. Look for voltage sources in a loop, or for values that are extremely far apart.';

/** What is left of a number after subtraction must keep at least this share, or its digits are noise. */
const KEPT = 1e-12;

/**
 * Gauss-Jordan elimination with pivoting on interleaved complex numbers. Undefined when there is no
 * single answer, or when rounding would decide it.
 */
function solve(A: Float64Array, B: Float64Array, size: number): Float64Array | undefined {
	const width = 2 * size;
	/** The largest number each entry was ever made from. */
	const seen = new Float64Array(size * size);
	for (let k = 0; k < seen.length; k += 1)
		seen[k] = Math.max(Math.abs(A[2 * k]!), Math.abs(A[2 * k + 1]!));
	for (let column = 0; column < size; column += 1) {
		let pivot = column;
		let best = -1;
		for (let row = column; row < size; row += 1) {
			const value = Math.hypot(A[row * width + 2 * column]!, A[row * width + 2 * column + 1]!);
			if (value > best) [best, pivot] = [value, row];
		}
		if (!(best > KEPT * seen[pivot * size + column]!)) return undefined;
		if (pivot !== column) {
			for (let k = 0; k < width; k += 1) {
				const kept = A[column * width + k]!;
				A[column * width + k] = A[pivot * width + k]!;
				A[pivot * width + k] = kept;
			}
			for (let k = column; k < size; k += 1) {
				const kept = seen[column * size + k]!;
				seen[column * size + k] = seen[pivot * size + k]!;
				seen[pivot * size + k] = kept;
			}
			for (const k of [0, 1]) {
				const kept = B[2 * column + k]!;
				B[2 * column + k] = B[2 * pivot + k]!;
				B[2 * pivot + k] = kept;
			}
		}
		const a = A[column * width + 2 * column]!;
		const b = A[column * width + 2 * column + 1]!;
		const norm = a * a + b * b;
		for (let row = 0; row < size; row += 1) {
			if (row === column) continue;
			const x = A[row * width + 2 * column]!;
			const y = A[row * width + 2 * column + 1]!;
			if (!x && !y) continue;
			const real = (x * a + y * b) / norm;
			const imaginary = (y * a - x * b) / norm;
			for (let k = column; k < size; k += 1) {
				const u = A[column * width + 2 * k]!;
				const v = A[column * width + 2 * k + 1]!;
				if (!u && !v) continue;
				const taken = (Math.abs(real) + Math.abs(imaginary)) * Math.max(Math.abs(u), Math.abs(v));
				if (taken > seen[row * size + k]!) seen[row * size + k] = taken;
				A[row * width + 2 * k]! -= real * u - imaginary * v;
				A[row * width + 2 * k + 1]! -= real * v + imaginary * u;
			}
			const u = B[2 * column]!;
			const v = B[2 * column + 1]!;
			B[2 * row]! -= real * u - imaginary * v;
			B[2 * row + 1]! -= real * v + imaginary * u;
		}
	}
	const answer = new Float64Array(width);
	for (let k = 0; k < size; k += 1) {
		const a = A[k * width + 2 * k]!;
		const b = A[k * width + 2 * k + 1]!;
		const norm = a * a + b * b;
		answer[2 * k] = (B[2 * k]! * a + B[2 * k + 1]! * b) / norm;
		answer[2 * k + 1] = (B[2 * k + 1]! * a - B[2 * k]! * b) / norm;
	}
	return answer;
}

/** The first frequency where a curve is 3 dB below its level at the start, interpolated. */
export function cutoff(
	frequencies: readonly number[],
	level: readonly number[]
): number | undefined {
	const limit = level[0]! - 3;
	const k = level.findIndex((value) => value < limit);
	if (k < 1) return undefined;
	const share = (level[k - 1]! - limit) / (level[k - 1]! - level[k]!);
	return frequencies[k - 1]! * (frequencies[k]! / frequencies[k - 1]!) ** share;
}

export const formatHertz = (value: number) =>
	value >= 1e6
		? (value / 1e6).toPrecision(3).replace(/\.?0+$/, '') + ' MHz'
		: value >= 1e3
			? (value / 1e3).toPrecision(3).replace(/\.0+$/, '') + ' kHz'
			: value.toPrecision(3).replace(/\.0+$/, '') + ' Hz';
