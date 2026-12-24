/** Read a source, choose the engine its parts call for, and run it. */
import type { SchematicDocument, SchematicNetlist } from '@schemd/core';
import { quantities, quantity, readBench, unread } from '../bench.ts';
import { runCircuit } from './circuit.ts';
import { runLogic } from './logic.ts';
import { runQuantum } from './quantum.ts';
import { blank, type Circuit, type EngineName, type Problem, type Run } from './run.ts';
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

/** Values that nobody can read. A default in their place would run a circuit that is not written. */
function misread({ document, bench }: Circuit): Problem[] {
	const problems: Problem[] = [];
	const look = (text: string, line: number | undefined) => {
		const found = unread(text);
		if (found) problems.push({ line, part: found, says: 'The value "{0}" cannot be read.' });
		return !found;
	};
	for (const part of document.components) look(part.label ?? '', bench.lines.get(part.id));
	for (const word of ['run', 'gate', 'logic', 'start', 'events']) {
		const setting = bench.settings.get(word);
		if (!setting || !look(setting.text, setting.line)) continue;
		const { text, line } = setting;
		/* The value stands right after the word. A later one, such as the step, is not its value. */
		const [first] = quantities(text);
		const unit = word === 'logic' ? 'V' : 's';
		if (
			(['run', 'gate', 'logic'].includes(word) &&
				!(first?.from === 0 && first.unit === unit && first.value > 0)) ||
			(word === 'run' && /\bstep\b/.test(text) && !((quantity(text, 's', 'step') ?? 0) > 0))
		)
			problems.push({
				line,
				part: '//! ' + word,
				says: 'The line {0} needs a value above zero with its unit, such as "5 ms" or "5 V".'
			});
	}
	return problems;
}

export function runLab(
	source: string,
	document: SchematicDocument,
	netlist: SchematicNetlist
): Run {
	const circuit = { document, netlist, bench: readBench(source) };
	const engine = engineFor(document);
	const problems = misread(circuit);
	const run =
		engine === 'states'
			? runStates(circuit)
			: engine === 'quantum'
				? runQuantum(circuit)
				: engine === 'logic'
					? runLogic(circuit)
					: runCircuit(circuit);
	if (!problems.length) return run;
	return { ...blank(run), problems: [...problems, ...run.problems] };
}
