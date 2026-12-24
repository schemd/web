/** Write readings and changes the same way everywhere on a lab page. */
import { say } from '../bench.ts';

export function sayReading(value: number | undefined, unit: string): string {
	if (value === undefined || !Number.isFinite(value)) return '–';
	if (unit === '%') return Number((value * 1).toFixed(1)) + ' %';
	if (unit === 'chance') return Number((value * 100).toFixed(1)) + ' %';
	if (unit) return say(Math.abs(value) < 1e-12 ? 0 : value, unit);
	return String(Number(value.toFixed(3)));
}

/** The lines that a source has and the lab's own source does not, written as a reader sees them. */
export function changesOf(before: string, after: string, lines: readonly number[]): string[] {
	const rows = after.split('\n');
	return before === after ? [] : lines.map((line) => rows[line]!.trim());
}

/** Power in each harmonic, from the evenly spaced samples of a trace. */
export function spectrum(
	at: Float64Array,
	values: Float32Array,
	upto: number,
	size = 4096
): [number, number][] {
	const end = at.at(-1)!;
	const re = new Float64Array(size);
	const im = new Float64Array(size);
	let from = 0;
	let mean = 0;
	for (let i = 0; i < size; i += 1) {
		const time = (i / size) * end;
		while (from < at.length - 2 && at[from + 1]! < time) from += 1;
		re[i] = values[from]!;
		mean += re[i]! / size;
	}
	/* A window keeps one strong tone from covering the quiet ones beside it. */
	for (let i = 0; i < size; i += 1)
		re[i] = (re[i]! - mean) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
	for (let i = 1, j = 0; i < size; i += 1) {
		let bit = size >> 1;
		for (; j & bit; bit >>= 1) j ^= bit;
		j ^= bit;
		if (i < j) [re[i], re[j]] = [re[j]!, re[i]!];
	}
	for (let width = 2; width <= size; width <<= 1) {
		const angle = (-2 * Math.PI) / width;
		for (let start = 0; start < size; start += width)
			for (let k = 0; k < width / 2; k += 1) {
				const [c, s] = [Math.cos(angle * k), Math.sin(angle * k)];
				const [a, b] = [start + k, start + k + width / 2];
				const [x, y] = [re[b]! * c - im[b]! * s, re[b]! * s + im[b]! * c];
				re[b] = re[a]! - x;
				im[b] = im[a]! - y;
				re[a]! += x;
				im[a]! += y;
			}
	}
	const found: [number, number][] = [];
	for (let k = 1; k < size / 2 && k / end <= upto; k += 1)
		found.push([k / end, 20 * Math.log10((4 * Math.hypot(re[k]!, im[k]!)) / size + 1e-6)]);
	return found;
}
