/** Read a source, choose the engine its parts call for, and run it. */
import type { SchematicDocument, SchematicNetlist } from '@schemd/core';
import { quantities, quantity, readBench, unclear, unread } from '../bench.ts';
import { runCircuit } from './circuit.ts';
import { runLogic } from './logic.ts';
import { QUANTUM_KINDS, runQuantum } from './quantum.ts';
import { blank, type Circuit, type EngineName, type Problem, type Run } from './run.ts';
import { runStates } from './states.ts';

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
	if (any(QUANTUM_KINDS)) return 'quantum';
	return any(ANALOGUE) ? 'circuit' : 'logic';
}

/** Parts whose label holds a value. Any other label is a name, whatever numbers are in it. */
const VALUED = new Set<string>([
	'resistor',
	'capacitor',
	'inductor',
	'source',
	'power',
	'diode',
	'transistor',
	'switch',
	'amplifier',
	'load',
	'clock',
	'rx',
	'ry',
	'rz',
	'phase',
	'cphase'
]);

/** Values that nobody can read. A default in their place would run a circuit that is not written. */
function misread({ document, bench }: Circuit): { problems: Problem[]; bad: Set<string> } {
	const problems: Problem[] = [];
	const bad = new Set<string>();
	const look = (text: string, line: number | undefined, owner: string, find = unread) => {
		const found = find(text);
		if (found) {
			problems.push({ line, part: found, says: 'The value "{0}" cannot be read.' });
			bad.add(owner);
		}
		return !found;
	};
	for (const part of document.components)
		if (VALUED.has(part.kind)) look(part.label ?? '', bench.lines.get(part.id), part.id, unclear);
	for (const word of ['run', 'gate', 'logic', 'start', 'events', 'shot']) {
		const setting = bench.settings.get(word);
		if (!setting || !look(setting.text, setting.line, '//! ' + word)) continue;
		const { text, line } = setting;
		if (word === 'shot') {
			if (!/^[1-9]\d*$/.test(text.trim())) {
				problems.push({
					line,
					part: '//! shot',
					says: 'The line {0} needs a whole number above zero.'
				});
				bad.add('//! shot');
			}
			continue;
		}
		/* The value stands right after the word. A later one, such as the step, is not its value. */
		const [first] = quantities(text);
		const unit = word === 'logic' ? 'V' : 's';
		if (
			(['run', 'gate', 'logic'].includes(word) &&
				!(first?.from === 0 && first.unit === unit && first.value > 0)) ||
			(word === 'run' && /\bstep\b/.test(text) && !((quantity(text, 's', 'step') ?? 0) > 0))
		) {
			problems.push({
				line,
				part: '//! ' + word,
				says: 'The line {0} needs a value above zero with its unit, such as "5 ms" or "5 V".'
			});
			bad.add('//! ' + word);
		}
	}
	return { problems, bad };
}

export function runLab(
	source: string,
	document: SchematicDocument,
	netlist: SchematicNetlist
): Run {
	const base: Circuit = { document, netlist, bench: readBench(source) };
	const engine = engineFor(document);
	const { problems, bad } = misread(base);
	const circuit: Circuit = bad.size ? { ...base, bad } : base;
	const run =
		engine === 'states'
			? runStates(circuit)
			: engine === 'quantum'
				? runQuantum(circuit)
				: engine === 'logic'
					? runLogic(circuit)
					: runCircuit(circuit);
	if (!problems.length) return run;
	const gaps = [...new Set([...run.form.gaps, ...bad])];
	return {
		...blank(run),
		problems: [...problems, ...run.problems],
		form: { ...run.form, gaps }
	};
}
