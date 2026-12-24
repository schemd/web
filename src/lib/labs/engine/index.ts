/** Read a source, choose the engine its parts call for, and run it. */
import type { SchematicDocument, SchematicNetlist } from '@schemd/core';
import { readBench } from '../bench.ts';
import { runCircuit } from './circuit.ts';
import { runLogic } from './logic.ts';
import { runQuantum } from './quantum.ts';
import type { EngineName, Run } from './run.ts';
import { runStates } from './states.ts';

const QUANTUM = new Set([
	'prepare',
	'hadamard',
	'measure',
	'cnot',
	'qgate',
	'cz',
	'cphase',
	'toffoli'
]);
const ANALOGUE = new Set([
	'resistor',
	'capacitor',
	'inductor',
	'source',
	'diode',
	'transistor',
	'amplifier',
	'load',
	'power'
]);

export function engineFor(document: SchematicDocument): EngineName {
	const kinds = new Set<string>(document.components.map((part) => part.kind));
	const any = (wanted: ReadonlySet<string>) => [...kinds].some((kind) => wanted.has(kind));
	if (kinds.has('state')) return 'states';
	if (any(QUANTUM)) return 'quantum';
	return any(ANALOGUE) ? 'circuit' : 'logic';
}

export function runLab(
	source: string,
	document: SchematicDocument,
	netlist: SchematicNetlist
): Run {
	const circuit = { document, netlist, bench: readBench(source) };
	const engine = engineFor(document);
	return engine === 'states'
		? runStates(circuit)
		: engine === 'quantum'
			? runQuantum(circuit)
			: engine === 'logic'
				? runLogic(circuit)
				: runCircuit(circuit);
}
