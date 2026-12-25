/**
 * One run of a lab.
 *
 * Every engine answers in the same shape: a list of moments, and a value for every net at each of
 * them. The page can then put a cursor on one moment and show the same number in the source, on
 * the wire and in the trace.
 */
import type { SchematicComponent, SchematicDocument, SchematicNetlist } from '@schemd/core';
import type { Bench } from '../bench.ts';

export type EngineName = 'circuit' | 'logic' | 'quantum' | 'states';

export interface RunEvent {
	/** Index into `at`. */
	readonly moment: number;
	readonly part: string;
	/** A message key with the part as {0}. */
	readonly says: string;
}
export interface Problem {
	readonly line?: number;
	/** A message key. `part` fills {0}. */
	readonly says: string;
	readonly part?: string;
	/** Only a remark: the run is complete and its numbers hold. */
	readonly note?: true;
}
/** How the engine treats one part. */
export interface PartModel {
	readonly part: string;
	readonly line: number;
	/** A message key that states the law. `values` fill {0}, {1} and so on. */
	readonly law: string;
	/** Numbers with units, as the engine read them. */
	readonly values: readonly string[];
}
/** The same circuit in the language its field uses. */
export interface OtherForm {
	readonly name: string;
	readonly language: 'spice' | 'verilog' | 'qasm' | 'text';
	readonly text: string;
	/** Zero-based lines that mention each net, by track id. */
	readonly lines: Readonly<Record<string, readonly number[]>>;
	/** Parts that this text leaves out, so it is not the whole circuit. */
	readonly gaps: readonly string[];
}
/** A line of the drawing that keeps one identity: a net, a qubit or a state. */
export interface Track {
	readonly id: string;
	readonly name: string;
	readonly ground?: boolean;
	readonly pins: readonly string[];
	/** One-based source lines. */
	readonly lines: readonly number[];
}
export interface QuantumRun {
	readonly qubits: readonly string[];
	/** Per moment: real and imaginary parts, interleaved, for the shot being followed. */
	readonly states: readonly Float32Array[];
	/** Per moment and qubit: Bloch vector over every shot. */
	readonly bloch: readonly (readonly [number, number, number][])[];
	/** Exact probability of each measured result, over the measured qubits in order. */
	readonly results: readonly { readonly bits: string; readonly probability: number }[];
	readonly measured: readonly string[];
	/** The result this shot gave. */
	readonly shot: string;
}
export interface Run {
	readonly engine: EngineName;
	readonly unit: 's' | 'step';
	readonly at: Float64Array;
	readonly tracks: readonly Track[];
	/** By track id. Volts, logic levels (2 is unknown), or the probability of reading 1. */
	readonly values: Readonly<Record<string, Float32Array>>;
	/** Current through each two-ended part, in amperes, from its first pin to its second. */
	readonly currents: Readonly<Record<string, Float32Array>>;
	readonly events: readonly RunEvent[];
	readonly models: readonly PartModel[];
	readonly problems: readonly Problem[];
	readonly form: OtherForm;
	/** The label of each moment, where a moment is a step and not a time. */
	readonly steps?: readonly string[];
	readonly quantum?: QuantumRun;
	/** Names of the values a state machine keeps besides its state. */
	readonly flags?: Readonly<Record<string, Float32Array>>;
}

/** Whether every number of a run may be read, compared and kept. */
export const isWhole = (run: Run): boolean => run.problems.every((problem) => problem.note);

/** A run that never began. It has no numbers, so nothing can take them for results. */
export const blank = (run: Run): Run => ({
	...run,
	at: Float64Array.of(0),
	values: {},
	currents: {},
	events: [],
	steps: undefined,
	quantum: undefined,
	flags: undefined
});

/**
 * Give out names that another language accepts, each of them once. `fold` is for a language that
 * reads capitals and small letters alike.
 */
export function namer(reserved: readonly string[], prefix: string, fold = false) {
	const key = (name: string) => (fold ? name.toLowerCase() : name);
	const taken = new Set(reserved.map(key));
	const used = new Set(taken);
	return (wanted: string): string => {
		const clean = wanted.replace(/\W/g, '_') || 'n';
		const base = /^\d/.test(clean) || taken.has(key(clean)) ? prefix + clean : clean;
		let name = base;
		for (let n = 2; used.has(key(name)); n += 1) name = base + '_' + n;
		used.add(key(name));
		return name;
	};
}

/** A compiled lab, as every engine reads it. */
export interface Circuit {
	readonly document: SchematicDocument;
	readonly netlist: SchematicNetlist;
	readonly bench: Bench;
	/** Part ids or directive words whose values could not be read before the engine ran. */
	readonly bad?: ReadonlySet<string>;
}

/** Look up which net a pin is on. Undefined for a pin with no wire. */
export function pinNets(
	netlist: SchematicNetlist
): (part: string, pin: string) => string | undefined {
	const owner = new Map<string, string>();
	for (const net of netlist.nets)
		for (const pin of net.terminals) owner.set(pin.componentId + '.' + pin.port, net.id);
	return (part, pin) => owner.get(part + '.' + pin);
}

/** A readable name for each net: its own, else a port, test point or junction it reaches. */
export function netTracks(circuit: Circuit): Track[] {
	const kinds = new Map(circuit.document.components.map((part) => [part.id, part.kind as string]));
	return circuit.netlist.nets.map((net) => {
		const of = (...wanted: string[]) =>
			net.terminals.find((pin) => wanted.includes(kinds.get(pin.componentId) ?? ''));
		const ground = Boolean(of('ground'));
		const label = of('port') ?? of('testpoint') ?? of('junction') ?? of('logic', 'power', 'clock');
		const first = net.terminals[0];
		return {
			id: net.id,
			name: ground
				? 'GND'
				: (net.name ??
					label?.componentId ??
					(first ? first.componentId + '.' + first.port : net.id)),
			ground,
			pins: net.terminals.map((pin) => pin.componentId + '.' + pin.port),
			lines: [...net.lines]
		};
	});
}

export const variantOf = (part: SchematicComponent): string => {
	const read = part as unknown as Record<string, unknown>;
	return String(
		read['variant'] ?? read['transistorType'] ?? read['diodeType'] ?? read['passiveType'] ?? ''
	);
};
