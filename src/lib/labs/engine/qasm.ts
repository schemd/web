/** Write a quantum circuit as OpenQASM 3, one gate to a line. */
import type { Register } from './quantum.ts';
import { namer, type OtherForm } from './run.ts';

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

/** Words of the language, and the names that stdgates.inc defines. */
const TAKEN =
	'OPENQASM include defcalgrammar def cal defcal gate extern box let break continue if else end return for while in switch case default pragma input output const readonly mutable qreg qubit creg bool bit int uint float angle complex array void duration stretch gphase inv pow ctrl negctrl dim durationof delay reset measure barrier true false pi tau euler im arccos arcsin arctan ceiling cos exp floor log mod popcount rotl rotr sin sqrt tan real imag sizeof U CX p x y z h s sdg t tdg sx rx ry rz cx cy cz cp crx cry crz ch swap ccx cswap cu phase cphase id u1 u2 u3'.split(
		' '
	);

export function writeQasm({ names, starts, ops, problems }: Register): OtherForm {
	/* Qubits choose first, so a qubit called c4 keeps its name and the bit takes another. */
	const name = namer(TAKEN, 'q_');
	const called = names.map(name);
	const bits = ops.map((op, i) => (op.kind === 'measure' ? name('c' + i) : ''));
	const lines = ['OPENQASM 3.0;', 'include "stdgates.inc";'];
	const touched: Record<string, number[]> = Object.fromEntries(names.map((name) => [name, []]));
	const write = (text: string, on: readonly number[]) => {
		for (const qubit of on) touched[names[qubit]!]!.push(lines.length);
		lines.push(text);
	};
	called.forEach((own, qubit) => write(`qubit ${own};`, [qubit]));
	ops.forEach((op, i) => {
		if (op.kind === 'measure') write(`bit ${bits[i]};`, op.on);
	});
	starts.forEach((start, qubit) => {
		if (start === '1' || start === '-') write(`x ${called[qubit]};`, [qubit]);
		if (start === '+' || start === '-') write(`h ${called[qubit]};`, [qubit]);
	});
	ops.forEach(({ kind, angle, on, part }, i) => {
		const list = on.map((qubit) => called[qubit]).join(', ');
		if (kind === 'measure') return write(`${bits[i]} = measure ${list}; // ${part.id}`, on);
		const turn = ['phase', 'rx', 'ry', 'rz', 'cphase'].includes(kind)
			? `(${Number((angle / Math.PI).toFixed(6))} * pi)`
			: '';
		write(`${NAMES[kind]}${turn} ${list}; // ${part.id}`, on);
	});
	const gaps = [...new Set(problems.flatMap((problem) => problem.part ?? []))];
	for (const part of gaps) lines.push(`// ${part} is missing here`);
	return { name: 'OpenQASM', language: 'qasm', text: lines.join('\n'), lines: touched, gaps };
}
