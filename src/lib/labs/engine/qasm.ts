/** Write a quantum circuit as OpenQASM 3, one gate to a line. */
import type { Register } from './quantum.ts';
import type { OtherForm } from './run.ts';

const NAMES: Record<string, string> = {
	hadamard: 'h',
	xgate: 'x',
	ygate: 'y',
	zgate: 'z',
	sgate: 's',
	sdg: 'sdg',
	tgate: 't',
	tdg: 'tdg',
	phase: 'p',
	rx: 'rx',
	ry: 'ry',
	rz: 'rz',
	cnot: 'cx',
	cz: 'cz',
	cphase: 'cp',
	toffoli: 'ccx',
	swap: 'swap'
};

/** Name what is already defined in stdgates.inc apart from what the drawing calls a qubit. */
const TAKEN = new Set(['x', 'y', 'z', 'h', 's', 't', 'p', 'id', 'cx', 'cz', 'cp', 'pi', 'U']);

export function writeQasm({ names, starts, ops }: Register): OtherForm {
	const called = names.map((name) => {
		const clean = name.replace(/\W/g, '_');
		return TAKEN.has(clean) || TAKEN.has(clean.toLowerCase()) ? 'q_' + clean : clean;
	});
	const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";'];
	const touched: Record<string, number[]> = Object.fromEntries(names.map((name) => [name, []]));
	const write = (text: string, on: readonly number[]) => {
		for (const qubit of on) touched[names[qubit]!]!.push(lines.length);
		lines.push(text);
	};
	called.forEach((name, qubit) => write(`qubit ${name};`, [qubit]));
	ops.forEach((op, i) => {
		if (op.kind === 'measure') write(`bit c${i};`, op.on);
	});
	starts.forEach((start, qubit) => {
		if (start === '1' || start === '-') write(`x ${called[qubit]};`, [qubit]);
		if (start === '+' || start === '-') write(`h ${called[qubit]};`, [qubit]);
	});
	ops.forEach(({ kind, angle, on, part }, i) => {
		const list = on.map((qubit) => called[qubit]).join(', ');
		if (kind === 'measure') return write(`c${i} = measure ${list}; // ${part.id}`, on);
		const turn = ['phase', 'rx', 'ry', 'rz', 'cphase'].includes(kind)
			? `(${Number((angle / Math.PI).toFixed(6))} * pi)`
			: '';
		write(`${NAMES[kind]}${turn} ${list}; // ${part.id}`, on);
	});
	return { name: 'OpenQASM', language: 'qasm', text: lines.join('\n'), lines: touched };
}
