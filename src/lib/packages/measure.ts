/**
 * A small linear solver for the SPICE netlists schemd-spice writes.
 *
 * It exists so a page can show what a filter does without a simulator. It covers resistors,
 * capacitors, inductors, voltage sources and the generic op amp model, and refuses everything
 * else by name. Its answers are estimates and every page that shows one says so.
 */
import { spiceCards } from '../continuity/spice-cards.ts';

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
	  }
	| {
			readonly kind: 'dc';
			readonly volts: readonly { readonly node: string; readonly volts: number }[];
			readonly models: readonly string[];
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
	const node = (name: string) => {
		if (name === '0') return -1;
		if (!nodes.has(name)) nodes.set(name, nodes.size);
		return nodes.get(name)!;
	};
	const elements: Element[] = [];
	const models: string[] = [];
	const internal = new Set<string>();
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
			const read = (key: string) => {
				const at = rest.findIndex((word) => word.toUpperCase() === key);
				return at < 0 ? undefined : spiceNumber(rest[at + 1]);
			};
			const ac = read('AC') ?? 0;
			const dc = read('DC') ?? (ac ? 0 : spiceNumber(rest[0]));
			if (Number.isNaN(ac) || Number.isNaN(dc))
				return refuse('This source has no numeric value.', name);
			if (ac) source ??= name;
			elements.push({ type, a: node(first), b: node(second), ac, dc });
		} else if (type === 'X' && rest[0] === 'SCHEMD_OPAMP') {
			models.push(name);
			const pin = '#' + name;
			internal.add(pin);
			const stage = node(pin);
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
		/* A tiny leak to ground keeps a node reached only through capacitors solvable at 0 Hz. */
		for (let i = 0; i < size; i += 1) add(i, i, 1e-12);
		for (const item of elements) {
			if (item.type === 'R' || item.type === 'C') {
				const { a, b } = item;
				const real = item.type === 'R' ? 1 / item.value : 0;
				const imaginary = item.type === 'C' ? omega * item.value : 0;
				add(a, a, real, imaginary);
				add(b, b, real, imaginary);
				add(a, b, -real, -imaginary);
				add(b, a, -real, -imaginary);
				continue;
			}
			const row = size + branches.indexOf(item);
			add(item.a, row, 1);
			add(row, item.a, 1);
			if (item.type === 'E') {
				add(row, item.plus, -item.gain);
				add(row, item.minus, item.gain);
				continue;
			}
			add(item.b, row, -1);
			add(row, item.b, -1);
			if (item.type === 'V') B[2 * row] = frequency ? item.ac : item.dc;
			else if (item.type === 'L') add(row, row, -1e-6, -omega * item.value);
		}
		return solve(A, B, total);
	};
	const shown = [...nodes].filter(([name]) => !internal.has(name));
	if (source) {
		const frequencies = Array.from({ length: 161 }, (_, i) => 10 ** (1 + i / 32));
		const answers = frequencies.map(at);
		if (answers.some((answer) => !answer)) return refuse(SINGULAR);
		const drive = elements.find((item) => item.type === 'V' && item.ac) as { ac: number };
		return {
			kind: 'ac',
			frequencies,
			source,
			models,
			curves: shown.map(([name, i]) => ({
				node: name,
				level: answers.map(
					(answer) =>
						20 *
						Math.log10(
							Math.max(1e-9, Math.hypot(answer![2 * i]!, answer![2 * i + 1]!) / Math.abs(drive.ac))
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
		volts: [
			...shown.map(([name, i]) => ({ node: name, volts: answer[2 * i]! })),
			{ node: '0', volts: 0 }
		]
	};
}
const SINGULAR = 'This circuit has no single solution. Look for a floating node.';

/** Gauss-Jordan elimination with pivoting on interleaved complex numbers. */
function solve(A: Float64Array, B: Float64Array, size: number): Float64Array | undefined {
	const width = 2 * size;
	for (let column = 0; column < size; column += 1) {
		let pivot = column;
		let best = -1;
		for (let row = column; row < size; row += 1) {
			const value = Math.hypot(A[row * width + 2 * column]!, A[row * width + 2 * column + 1]!);
			if (value > best) [best, pivot] = [value, row];
		}
		if (best < 1e-18) return undefined;
		if (pivot !== column) {
			for (let k = 0; k < width; k += 1) {
				const kept = A[column * width + k]!;
				A[column * width + k] = A[pivot * width + k]!;
				A[pivot * width + k] = kept;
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
