import { describe, expect, test } from 'vitest';
import { sourceTokens } from './source-tokens';
import { toggleLineComments } from './editor-operations';
import { setVoltageDirection, voltageDirection } from './circuitikz-presets';

describe('source editor languages', () => {
	test('TeX distinguishes control symbols, options, coordinates and comments', () => {
		const line = String.raw`\draw (-.5,0) to[R, l=2\%] (1,1); \\% Ω`;
		const { tokens } = sourceTokens(line, 'tex');
		expect(tokens.map((t) => t.text).join('')).toBe(line);
		expect(tokens).toEqual(
			expect.arrayContaining([
				{ text: '\\draw', cls: 'id' },
				{ text: '-.5', cls: 'number' },
				{ text: 'to', cls: 'kind' },
				{ text: 'R', cls: 'option' },
				{ text: '\\%', cls: 'id' },
				{ text: '% Ω', cls: 'comment' }
			])
		);
	});
	test('JSON highlights keys, numbers and incomplete strings without changing the input', () => {
		const line = String.raw`{"id" : "a\"b", "x": -1.2e-5, "text": "<strong>µ🚀`;
		const { tokens } = sourceTokens(line, 'json');
		expect(tokens.map((t) => t.text).join('')).toBe(line);
		expect(tokens.filter((t) => t.cls === 'id').map((t) => t.text)).toEqual([
			'"id"',
			'"x"',
			'"text"'
		]);
		expect(tokens.at(-1)).toEqual({ text: '"<strong>µ🚀', cls: 'string' });
		expect(tokens).toContainEqual({ text: '-1.2e-5', cls: 'number' });
	});
	test('TeX comments toggle without losing indentation or empty lines', () => {
		const text = '  \\begin{circuitikz}\n\n\\end{circuitikz}';
		const marked = toggleLineComments(text, { start: 0, end: text.length }, '%');
		expect(marked.text).toBe('  % \\begin{circuitikz}\n\n% \\end{circuitikz}');
		expect(toggleLineComments(marked.text, marked, '%').text).toBe(text);
	});
	test('the voltage convention selector leaves other environment options and body intact', () => {
		const tex = String.raw`\begin{circuitikz}[thick,color=blue]\draw (0,0) to[battery] (0,1);\end{circuitikz}`;
		const rp = setVoltageDirection(tex, 'RP');
		expect(voltageDirection(rp)).toBe('RP');
		expect(setVoltageDirection(rp, '')).toBe(tex);
		const mixed = String.raw`% \begin{circuitikz}[voltage dir=old]
\begin{circuitikz}[voltage dir=old,european resistors,voltage dir=RP]
\draw (0,0) to[V] (0,2);\end{circuitikz}`;
		expect(voltageDirection(mixed)).toBe('RP');
		expect(setVoltageDirection(mixed, 'EF')).toBe(
			mixed.replace(
				'voltage dir=old,european resistors,voltage dir=RP',
				'european resistors,voltage dir=EF'
			)
		);
	});
});
