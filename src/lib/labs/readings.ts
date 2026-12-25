/**
 * Numbers a reader would take from a run with a meter.
 *
 * Every reading comes from the traces, never from a formula, so it can disagree with the formula
 * in the text. A reading that depends on the drawing's names returns undefined when a name is gone.
 */
import type { Run } from './engine/run.ts';
import { correlation } from './engine/quantum.ts';

export interface Reading {
	/** A message key, such as "Output amplitude". */
	readonly name: string;
	readonly take:
		| 'amplitude'
		| 'mean'
		| 'ripple'
		| 'highest'
		| 'lowest'
		| 'last'
		| 'frequency'
		| 'duty'
		| 'settles'
		| 'chance'
		| 'agreement'
		| 'value'
		| 'delay'
		| 'peak current'
		| 'share'
		| 'visits'
		| 'length';
	/** The net, bus, state or bits that it reads, or the part when the unit is the ampere. */
	readonly of: string;
	/** A second net, for a delay between two of them. */
	readonly to?: string;
	/** The part of the run it uses, in seconds. The default is the second half. */
	readonly from?: number;
	readonly until?: number;
	readonly unit: string;
}

/** Which trace a net's name belongs to. */
export const trackNamed = (run: Run, name: string) =>
	run.tracks.find((track) => track.name === name);

export const valuesOf = (run: Run, name: string): Float32Array | undefined => {
	const track = trackNamed(run, name);
	return track && run.values[track.id];
};

/** The number a group of bits spells at one moment, or undefined while a bit is unknown. */
export function busValue(run: Run, nets: readonly string[], moment: number): number | undefined {
	let total = 0;
	for (const name of nets) {
		const bit = valuesOf(run, name)?.[moment];
		if (bit === undefined || bit === 2) return undefined;
		total = total * 2 + (run.engine === 'circuit' ? Number(bit > 2.5) : bit);
	}
	return total;
}

export function read(run: Run, reading: Reading, buses?: ReadonlyMap<string, readonly string[]>) {
	const { take, of } = reading;
	if (take === 'agreement') return run.quantum?.results.length ? correlation(run) : undefined;
	if (take === 'chance') {
		if (!run.quantum?.results.length) return undefined;
		const wanted = new RegExp('^' + of.replaceAll('?', '.') + '$');
		return run.quantum.results.reduce(
			(sum, item) => sum + (wanted.test(item.bits) ? item.probability : 0),
			0
		);
	}
	if (take === 'value') return busValue(run, buses?.get(of) ?? of.split(' '), run.at.length - 1);
	const { at } = run;
	const end = at.at(-1)!;
	if (take === 'length') {
		/* The end line holds the last values, so the last change is the moment before it. */
		return at.length > 2 ? at.at(-2) : 0;
	}
	const values = reading.unit === 'A' ? run.currents[of] : valuesOf(run, of);
	if (!values) return undefined;
	const from = reading.from ?? end / 2;
	const until = reading.until ?? end;
	if (until < 0 || from > end + end * 1e-9 || until < from) return undefined;
	let first = 0;
	while (first < at.length - 1 && at[first]! < from - end * 1e-9) first += 1;
	let last = at.length - 1;
	while (last > first && at[last]! > until + end * 1e-9) last -= 1;
	if (at[first]! > until + end * 1e-9 || at[last]! < from - end * 1e-9) return undefined;
	if (
		last <= first &&
		['ripple', 'amplitude', 'frequency', 'duty', 'delay', 'settles'].includes(take)
	)
		return undefined;
	let [low, high, area] = [Infinity, -Infinity, 0];
	for (let i = first; i <= last; i += 1) {
		const value = values[i]!;
		if (value < low) low = value;
		if (value > high) high = value;
		if (i > first) {
			/* A logic level holds until it changes. A voltage moves in a straight line between steps. */
			const height = run.engine === 'circuit' ? (value + values[i - 1]!) / 2 : values[i - 1]!;
			area += height * (at[i]! - at[i - 1]!);
		}
	}
	const span = at[last]! - at[first]!;
	const middle = (low + high) / 2;
	if (take === 'highest') return high;
	if (take === 'lowest') return low;
	if (take === 'peak current') return Math.max(high, -low);
	if (take === 'ripple') return high - low;
	if (take === 'amplitude') return (high - low) / 2;
	if (take === 'last') return values[last];
	if (take === 'mean' || take === 'share') return span ? area / span : values[first];
	const rises: number[] = [];
	let over = 0;
	for (let i = first + 1; i <= last; i += 1) {
		const [a, b] = [values[i - 1]!, values[i]!];
		const step = at[i]! - at[i - 1]!;
		/* Between two steps a voltage crosses the middle at some point of its own. */
		if (a > middle === b > middle || run.engine !== 'circuit') over += a > middle ? step : 0;
		else over += (step * (Math.max(a, b) - middle)) / Math.abs(b - a);
		if (a <= middle && b > middle)
			rises.push(run.engine === 'circuit' ? at[i - 1]! + (step * (middle - a)) / (b - a) : at[i]!);
	}
	if (take === 'visits') return rises.length;
	if (high - low < 1e-6) return undefined;
	if (take === 'frequency')
		return rises.length > 1 ? (rises.length - 1) / (rises.at(-1)! - rises[0]!) : undefined;
	if (take === 'duty') return (100 * over) / span;
	if (take === 'delay') {
		const other = reading.to && valuesOf(run, reading.to);
		if (!other || !rises.length) return undefined;
		let peak = -Infinity;
		for (let i = first; i <= last; i += 1) if (other[i]! > peak) peak = other[i]!;
		const half = peak / 2;
		for (let i = first + 1; i <= last; i += 1)
			if (at[i]! >= rises[0]! && other[i - 1]! <= half && other[i]! > half)
				return at[i]! - rises[0]!;
		return undefined;
	}
	/* Settled: the last time it was more than 2 % of the whole change away from where it ended. */
	const final = values[last]!;
	const limit = 0.02 * Math.max(Math.abs(final - values[first]!), 1e-9);
	for (let i = last; i > first; i -= 1)
		if (Math.abs(values[i]! - final) > limit) return at[i]! - at[first]!;
	return 0;
}
