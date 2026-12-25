/**
 * What each digital part does, written once for the logic engine and for the digital parts inside
 * an analogue circuit. A level is 0, 1 or 2, where 2 means nobody can say.
 */
import type { SchematicComponent } from '@schemd/core';
import { variantOf } from './run.ts';

export type Level = 0 | 1 | 2;
/** What a digital part does, for the writers of other languages. */
export type Operation =
	| 'and'
	| 'nand'
	| 'or'
	| 'nor'
	| 'xor'
	| 'xnor'
	| 'not'
	| 'buffer'
	| 'd'
	| 't'
	| 'jk'
	| 'sr-latch'
	| 'd-latch'
	| 'mux'
	| 'adder';
export interface Gate {
	readonly op: Operation;
	readonly inputs: readonly string[];
	readonly outputs: readonly string[];
	/** Message keys: what it does. */
	readonly law: string;
	/** Has a clock or a memory, so its outputs also depend on the past. */
	readonly keeps: boolean;
	/** New outputs from the inputs now, the inputs before, and the stored bit. */
	readonly next: (now: readonly Level[], before: readonly Level[], stored: Level) => Level[];
}

const not = (a: Level): Level => (a === 2 ? 2 : a ? 0 : 1);
const and = (all: readonly Level[]): Level => (all.includes(0) ? 0 : all.includes(2) ? 2 : 1);
const or = (all: readonly Level[]): Level => (all.includes(1) ? 1 : all.includes(2) ? 2 : 0);
const xor = (all: readonly Level[]): Level =>
	all.includes(2) ? 2 : ((all.reduce<number>((sum, bit) => sum + bit, 0) % 2) as Level);

const COMBINE: Partial<Record<Operation, readonly [(all: readonly Level[]) => Level, string]>> = {
	and: [and, 'High only while every input is high'],
	nand: [(all) => not(and(all)), 'Low only while every input is high'],
	or: [or, 'High while any input is high'],
	nor: [(all) => not(or(all)), 'Low while any input is high'],
	xor: [xor, 'High while an odd number of inputs are high'],
	xnor: [(all) => not(xor(all)), 'High while an even number of inputs are high'],
	not: [([a]) => not(a!), 'The opposite of its input'],
	buffer: [([a]) => a!, 'Repeats its input']
};

/** What a stored bit does on a clock edge. Preset wins over clear, and clear over the clock. */
function flipflop(
	op: Operation,
	names: readonly string[],
	law: string,
	take: (data: readonly Level[], stored: Level) => Level,
	open?: 'level'
): Gate {
	const inputs = [...names, 'clock', 'preset', 'clear'];
	const n = names.length;
	return {
		op,
		inputs,
		outputs: ['q', 'nq'],
		law,
		keeps: true,
		next: (now, before, stored) => {
			let bit = stored;
			const [clock, preset, clear] = [now[n]!, now[n + 1]!, now[n + 2]!];
			/* A flip-flop takes the data that was there before the edge. */
			if (open === 'level') {
				if (clock === 1) bit = take(now, stored);
				else if (clock === 2) bit = 2;
			} else if (clock === 1 && before[n] === 0) bit = take(before, stored);
			if (clear === 1) bit = 0;
			else if (clear === 2 && bit !== 0) bit = 2;
			if (preset === 1) bit = 1;
			else if (preset === 2 && bit !== 1) bit = 2;
			return [bit, not(bit)];
		}
	};
}

const KEEPS: Record<string, Gate> = {
	d: flipflop('d', ['d'], 'Copies d to q on each rising clock edge', ([d]) => d!),
	t: flipflop('t', ['t'], 'Changes state on a rising clock edge while t is high', ([t], stored) =>
		xor([t!, stored])
	),
	jk: flipflop(
		'jk',
		['j', 'k'],
		'On a rising clock edge j sets it, k resets it, and both together change it',
		([j, k], stored) => {
			if (j === 1 && k === 1) return not(stored);
			if (j === 1 && k === 0) return 1;
			if (j === 0 && k === 1) return 0;
			if (j === 0 && k === 0) return stored;
			if (j === 2 && k === 0) return stored === 1 ? 1 : 2;
			if (j === 0 && k === 2) return stored === 0 ? 0 : 2;
			return 2;
		}
	),
	'sr-latch': {
		op: 'sr-latch',
		inputs: ['s', 'r'],
		outputs: ['q', 'nq'],
		law: 's sets it, r resets it, and it holds while both are low',
		keeps: true,
		next: ([s, r], _before, stored) => {
			const bit: Level =
				r === 1
					? 0
					: r === 0 && s === 1
						? 1
						: r === 0 && s === 0
							? stored
							: r === 0 && s === 2
								? stored === 1
									? 1
									: 2
								: r === 2 && s === 0
									? stored === 0
										? 0
										: 2
									: 2;
			return [bit, not(bit)];
		}
	},
	'd-latch': flipflop(
		'd-latch',
		['d'],
		'Follows d while clock is high, then holds',
		([d]) => d!,
		'level'
	)
};

/** Wires at pins that the model of a part does not read. Each would change what the part does. */
export const unusedPins = (
	gate: Gate,
	pins: readonly string[],
	wired: (pin: string) => boolean
): string[] =>
	pins.filter((pin) => !gate.inputs.includes(pin) && !gate.outputs.includes(pin) && wired(pin));
/** Inputs that a part cannot work without and that no wire reaches. */
export const openPins = (
	gate: Gate,
	pins: readonly string[],
	wired: (pin: string) => boolean
): string[] =>
	gate.inputs.filter(
		(pin) => pins.includes(pin) && !['preset', 'clear'].includes(pin) && !wired(pin)
	);

/** The behaviour of a digital part, or undefined when this one has none here. */
export function gateFor(part: SchematicComponent, pins: readonly string[]): Gate | undefined {
	const kind = part.kind as string;
	const variant = variantOf(part);
	if (kind === 'flipflop') return KEEPS[variant];
	if (kind === 'mux' && variant !== 'demux' && !pins.includes('in3'))
		return {
			op: 'mux',
			inputs: ['in1', 'in2', 'select'],
			outputs: ['out1'],
			law: 'Passes in1 while select is low and in2 while it is high',
			keeps: false,
			next: ([a, b, select]) => [select === 2 ? (a === b ? a! : 2) : select ? b! : a!]
		};
	if (kind === 'adder') {
		const inputs = pins.filter((pin) => pin.startsWith('in'));
		return {
			op: 'adder',
			inputs,
			outputs: ['out1', 'out2'],
			law: 'Counts its high inputs: out1 is the sum bit and out2 the carry',
			keeps: false,
			next: (now) => {
				if (now.includes(2)) return [2, 2];
				const total = now.reduce<number>((sum, bit) => sum + bit, 0);
				return [(total % 2) as Level, total > 1 ? 1 : 0];
			}
		};
	}
	const op = (variant.endsWith('inverter') ? 'not' : kind) as Operation;
	const found = COMBINE[op];
	if (!found || (kind === 'buffer' && variant.startsWith('tristate'))) return undefined;
	const [combine, law] = found;
	return {
		op,
		inputs: pins.filter((pin) => pin.startsWith('in')),
		outputs: ['out1'],
		law,
		keeps: false,
		next: (now) => [combine(now)]
	};
}
