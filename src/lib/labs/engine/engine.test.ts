import { compileSchematic, buildNetlist } from '@schemd/core';
import { describe, expect, it } from 'vitest';
import { labSource } from '../../server/labs/index.ts';
import { LAB_IDS } from '../ids.ts';
import {
	applyChanges,
	changedLines,
	plainNumber,
	quantities,
	quantity,
	reverse,
	say,
	setQuantity,
	setType,
	unclear,
	unread
} from '../bench.ts';
import { read } from '../readings.ts';
import { engineFor, runLab } from './index.ts';
import { correlation } from './quantum.ts';
import { isWhole, type Run } from './run.ts';

function attempt(source: string): Run {
	const { document } = compileSchematic(source, { bounds: 'auto', title: 'test' });
	return runLab(source, document, buildNetlist(document));
}
function run(source: string): Run {
	const result = attempt(source);
	expect(result.problems).toEqual([]);
	return result;
}
const trace = (result: Run, name: string) =>
	result.values[result.tracks.find((track) => track.name === name)!.id]!;
const near = (result: Run, time: number) => result.at.findIndex((at) => at >= time * (1 - 1e-9));

const RC = (drive: string, type: string, bench: string) => `//! ${bench}
source:V1 "${drive}" at (80,120) #blue [type=${type}]
resistor:R1 "10 kΩ" at (260,120) #amber
junction:OUT at (400,120) #cyan
capacitor:C1 "100 nF" at (400,240) #cyan [orientation=down]
ground:G1 at (400,360) #slate
V1.positive -> R1.in #blue
R1.out -> OUT.node #amber
OUT.node -> C1.in #cyan
C1.out -> G1.in #slate
V1.negative -> G1.in #slate [ortho]`;

describe('circuit engine', () => {
	it('charges a capacitor as 1 − e^(−t/RC)', () => {
		const result = run(RC('5 V', 'voltage-dc', 'run 5 ms step 1 us'));
		const out = trace(result, 'OUT');
		for (const time of [0.5e-3, 1e-3, 2e-3, 4e-3])
			expect(out[near(result, time)]).toBeCloseTo(5 * (1 - Math.exp(-time / 1e-3)), 2);
		/* The current through R1 is what charges C1. */
		const i = near(result, 1e-3);
		expect(result.currents['R1']![i]).toBeCloseTo(result.currents['C1']![i]!, 7);
	});
	it('attenuates a sine at the cutoff to 0.707', () => {
		const result = run(RC('1 V 159.155 Hz', 'voltage-ac', 'run 60 ms step 5 us'));
		const late = trace(result, 'OUT').slice(near(result, 40e-3));
		expect(Math.max(...late)).toBeCloseTo(Math.SQRT1_2, 2);
	});
	it('rings at 1/(2π√LC) without losing or gaining energy', () => {
		const result = run(`//! run 1 ms step 0.2 us
//! start C1 1 V
inductor:L1 "1 mH" at (240,120) #blue
junction:A at (120,120) #blue
capacitor:C1 "1 µF" at (120,240) #blue [orientation=down]
ground:G1 at (120,360) #slate
A.node -> C1.in #blue
A.node -> L1.in #blue
C1.out -> G1.in #blue
L1.out -> G1.in #blue [ortho]`);
		const a = trace(result, 'A');
		const crossings = [...a].flatMap((value, i) => (i && a[i - 1]! > 0 && value <= 0 ? [i] : []));
		const period =
			(result.at[crossings.at(-1)!]! - result.at[crossings[0]!]!) / (crossings.length - 1);
		expect(1 / period).toBeCloseTo(5032.9, -1);
		expect(Math.max(...a.slice(-1500))).toBeGreaterThan(0.995);
	});
	it('rectifies: a diode passes only the positive half, less its drop', () => {
		const result = run(`//! run 20 ms step 10 us
source:V1 "10 V 50 Hz" at (80,120) #blue [type=voltage-ac]
diode:D1 "D" at (240,120) #blue [type=standard]
junction:OUT at (360,120) #blue
resistor:R1 "1 kΩ" at (360,240) #blue [orientation=down]
ground:G1 at (360,360) #slate
V1.positive -> D1.anode #blue
D1.cathode -> OUT.node #blue
OUT.node -> R1.in #blue
R1.out -> G1.in #blue
V1.negative -> G1.in #blue [ortho]`);
		const out = trace(result, 'OUT');
		expect(Math.max(...out)).toBeCloseTo(9.3, 1);
		expect(Math.min(...out)).toBeGreaterThan(-0.01);
		expect(result.events.map((event) => event.says)).toEqual(['{0} turns on', '{0} turns off']);
	});
	it('holds an op amp to its feedback ratio, and to its supply when asked for more', () => {
		const amp = (volts: string) =>
			run(`//! run 1 ms step 1 us
source:V1 "${volts}" at (80,120) #blue [type=voltage-dc]
amplifier:U1 "±12 V" at (300,120) #blue [type=opamp]
resistor:RF "9 kΩ" at (300,260) #blue [orientation=left]
resistor:RG "1 kΩ" at (120,300) #blue [orientation=down]
port:OUT at (500,120) #blue
ground:G1 at (120,420) #slate
V1.positive -> U1.positive #blue [ortho]
U1.out -> OUT.in #blue
U1.out -> RF.in #blue [ortho]
RF.out -> U1.negative #blue [ortho]
RF.out -> RG.in #blue [ortho]
RG.out -> G1.in #blue
V1.negative -> G1.in #blue [ortho]`);
		expect(trace(amp('0.5 V'), 'OUT').at(-1)).toBeCloseTo(5, 2);
		expect(trace(amp('2 V'), 'OUT').at(-1)).toBeCloseTo(12, 2);
	});
	it('names the part and line it cannot model', () => {
		const source = `source:V1 "5 V" at (80,120) #blue [type=voltage-dc]
resistor:R1 at (260,120) #amber
ground:G1 at (260,300) #slate
V1.positive -> R1.in #blue
R1.out -> G1.in #blue [ortho]
V1.negative -> G1.in #blue [ortho]`;
		const { document } = compileSchematic(source, { bounds: 'auto', title: 'test' });
		const { problems } = runLab(source, document, buildNetlist(document));
		expect(problems).toEqual([expect.objectContaining({ part: 'R1', line: 2 })]);
	});
});

describe('logic engine', () => {
	it('adds, one gate delay at a time', () => {
		const result = run(`//! run 1 us
//! gate 10 ns
logic:A "a" at (80,80) #blue [type=high]
logic:B "b" at (80,220) #blue [type=high]
xor:X1 "x" at (300,100) #blue
and:N1 "n" at (300,240) #blue
port:S at (500,100) #blue
port:C at (500,240) #blue
A.out -> X1.in1 #blue [ortho]
B.out -> X1.in2 #blue [ortho]
A.out -> N1.in1 #blue [ortho]
B.out -> N1.in2 #blue [ortho]
X1.out -> S.in #blue
N1.out -> C.in #blue`);
		expect(trace(result, 'S').at(-1)).toBe(0);
		expect(trace(result, 'C').at(-1)).toBe(1);
		const first = result.at[trace(result, 'C').indexOf(1)]!;
		expect(first).toBeCloseTo(20e-9, 12);
	});
	it('divides a clock by two with a flip-flop fed from its own nq', () => {
		const result = run(`//! run 1 us
clock:CLK "10 MHz" at (80,300) #blue
flipflop:F1 "ff" at (300,200) #blue [type=d]
port:Q at (500,200) #blue
CLK.out -> F1.clock #blue [ortho]
F1.nq -> F1.d #blue [ortho]
F1.q -> Q.in #blue [ortho]`);
		const rises = (name: string) =>
			[...trace(result, name)].filter((v, i, all) => i && v === 1 && all[i - 1] === 0).length;
		expect(rises('CLK')).toBe(10);
		expect(rises('Q')).toBe(5);
	});
});

describe('quantum engine', () => {
	const bell = (a: string, b: string) =>
		run(`prepare:Q0 "|0⟩" at (80,100) #blue
prepare:Q1 "|0⟩" at (80,240) #blue
hadamard:H1 "H" at (220,100) #blue
cnot:CX "CX" at (380,170) #blue
ry:RA "${a}" at (540,100) #blue
ry:RB "${b}" at (540,240) #blue
measure:MA "a" at (700,100) #blue
measure:MB "b" at (700,240) #blue
Q0.out -> H1.in #blue [quantum]
H1.out -> CX.in1 #blue [quantum ortho]
Q1.out -> CX.in2 #blue [quantum ortho]
CX.out1 -> RA.in #blue [quantum ortho]
CX.out2 -> RB.in #blue [quantum ortho]
RA.out -> MA.in #blue [quantum]
RB.out -> MB.in #blue [quantum]`);
	it('gives cos(a − b) for a Bell pair read at two angles', () => {
		for (const [a, b] of [
			[0, 0],
			[0, 45],
			[90, 45],
			[90, 135],
			[30, 200]
		] as const)
			expect(correlation(bell(a + '°', b + '°'))).toBeCloseTo(
				Math.cos(((a - b) * Math.PI) / 180),
				6
			);
	});
	it('leaves each half of a Bell pair with no direction of its own', () => {
		const { quantum } = bell('0°', '0°');
		expect(Math.hypot(...quantum!.bloch[2]![0]!)).toBeCloseTo(0, 9);
		expect(Math.hypot(...quantum!.bloch[1]![0]!)).toBeCloseTo(1, 9);
	});
});

describe('state engine', () => {
	it('keeps an event that a self arrow stores, and loses one that nothing waits for', () => {
		const result = run(`//! run 20 s
//! events button at 2 s, button at 9 s
initial:GO "go" at (60,120) #slate
state:GREEN "Green" at (240,120) #emerald
state:RED "Red" at (560,120) #f2555a
GO.right -> GREEN.left #slate [ortho marker-end=arrow]
GREEN.top -> GREEN.left #slate [ortho label="button / set asked" marker-end=arrow]
GREEN.right -> RED.left #slate [ortho label="after 5 s [asked] / clear asked" marker-end=arrow]
RED.bottom -> GREEN.bottom #slate [ortho label="after 8 s" marker-end=arrow]`);
		expect([...result.at]).toEqual([0, 2, 5, 9, 13, 20]);
		expect([...result.values['RED']!]).toEqual([0, 0, 1, 1, 0, 0]);
		expect(result.events.map((event) => event.says)).toContain(
			'Nothing here waits for {0}, so it is lost'
		);
	});
});

describe('values in a label', () => {
	it('reads every usual way to write a number', () => {
		for (const [text, unit, value] of [
			['10 kΩ', 'Ω', 10_000],
			['.5 kΩ', 'Ω', 500],
			['1e3 Ω', 'Ω', 1000],
			['1E-3 V', 'V', 0.001],
			['2. V', 'V', 2],
			['4.7\u2126', 'Ω', 4.7],
			['4.7 \\Omega', 'Ω', 4.7],
			['−5 V', 'V', -5],
			['±12 V', 'V', 12],
			['100 nF', 'F', 1e-7],
			['1 V 1.6 kHz', 'Hz', 1600]
		] as const) {
			expect(quantity(text, unit), text).toBeCloseTo(value, 12);
			expect(unread(text), text).toBeUndefined();
		}
	});
	it('never reads the end of a number that it does not know', () => {
		for (const text of [
			'1.2.3 kΩ',
			'5,000 Ω',
			'1 000 Ω',
			'4k7 Ω',
			'10KΩ',
			'1×10^3 Ω',
			'1e999 V',
			'1e- 3 Ω',
			'− 10 kΩ',
			'1 / 2 kΩ',
			'1 e3 Ω',
			'1 x 10 Ω',
			'10 k Ω',
			'5 V / 2',
			'½ V',
			'2:5 V'
		]) {
			expect(quantities(text), text).toEqual([]);
			expect(unread(text), text).toBeDefined();
		}
		expect(quantity('C1 5 V', 'V', 'C1')).toBe(5);
	});
	it('replaces the whole number when a control moves', () => {
		for (const old of ['.5 kΩ', '1e3 Ω', '10 kΩ'])
			expect(setQuantity(`resistor:R1 "${old} 1 %" at (0,0)`, 'R1', 'Ω', 2200)).toBe(
				'resistor:R1 "2.2 kΩ 1 %" at (0,0)'
			);
	});
	it('names the line of a value that it cannot read, and gives no numbers', () => {
		for (const [find, put] of [
			['10 kΩ', '1.2.3 kΩ'],
			['10 kΩ', '1e- 3 Ω'],
			['10 kΩ', '− 10 kΩ'],
			['10 kΩ', '1 / 2 kΩ'],
			['run 5 ms', 'run 5 mss'],
			['step 1 us', 'step 0 us']
		] as const) {
			const result = attempt(RC('5 V', 'voltage-dc', 'run 5 ms step 1 us').replace(find, put));
			expect(isWhole(result), put).toBe(false);
			expect(result.problems[0]!.line, put).toBeGreaterThan(0);
			expect(result.values).toEqual({});
		}
	});
	it('asks for the frequency of a source that repeats, and only then', () => {
		for (const [label, type] of [
			['1 V triangle', 'voltage-pulse'],
			['1 V 30 %', 'voltage-pulse'],
			['1 V 0 Hz', 'voltage-pulse'],
			['1 V', 'voltage-ac']
		] as const) {
			const result = attempt(RC(label, type, 'run 5 ms step 1 us'));
			expect(result.problems, label).toEqual([expect.objectContaining({ part: 'V1', line: 2 })]);
			expect(result.form.text).not.toMatch(/NaN|Infinity/);
			expect(result.form.gaps).toEqual(['V1']);
		}
		const step = run(RC('5 V after 1 ms', 'voltage-pulse', 'run 5 ms step 1 us'));
		expect(trace(step, 'OUT').at(-1)).toBeGreaterThan(4.8);
	});
});

describe('runs that cannot finish', () => {
	it('ends a logic run at its last real change when there are too many', () => {
		const long = attempt(labSource('lfsr').replace('//! run 18 us', '//! run 10 ms'));
		expect(isWhole(long)).toBe(false);
		expect(long.at.at(-1)).toBeLessThan(9e-3);
		expect(long.problems).toEqual([expect.objectContaining({ line: 1 })]);
		const ticks = trace(long, 'CLK');
		/* The clock is still running in the last moments that are shown. */
		expect(new Set(ticks.slice(-6)).size).toBe(2);
	});
	it('counts every edge of a clock in a long run', () => {
		const result = run(`//! run 800 us
clock:CLK "10 MHz" at (80,120) #blue
port:Q at (300,120) #blue
CLK.out -> Q.in #blue`);
		expect([...trace(result, 'Q')].filter((v, i, all) => i && v && !all[i - 1]).length).toBe(8000);
		expect(result.at.at(-1)).toBeCloseTo(8e-4, 9);
	});
	it('shows nothing for two sources that disagree', () => {
		const result = attempt(`source:V1 "5 V" at (80,120) #blue [type=voltage-dc]
source:V2 "3 V" at (300,120) #blue [type=voltage-dc]
ground:G1 at (200,300) #slate
V1.positive -> V2.positive #blue [ortho]
V1.negative -> G1.in #blue [ortho]
V2.negative -> G1.in #blue [ortho]`);
		expect(isWhole(result)).toBe(false);
		expect(result.values).toEqual({});
	});
});

describe('a D latch', () => {
	const latch = (d: string, c: string) =>
		run(`//! run 1 us
clock:D "${d}" at (80,80) #blue
clock:C "${c}" at (80,240) #blue
flipflop:L "latch" at (300,160) #blue [type=d-latch]
port:Q at (500,120) #blue
D.out -> L.d #blue [ortho]
C.out -> L.clock #blue [ortho]
L.q -> Q.in #blue [ortho]`);
	const level = (result: Run, time: number) =>
		trace(result, 'Q')[result.at.findLastIndex((at) => at <= time)];
	it('passes changes while it is open', () => {
		const result = latch('at 200 ns for 100 ns', 'at 100 ns for 500 ns');
		expect([150e-9, 250e-9, 350e-9].map((time) => level(result, time))).toEqual([0, 1, 0]);
	});
	it('holds while it is closed', () => {
		const result = latch('at 100 ns for 300 ns', 'at 200 ns for 100 ns');
		expect([150e-9, 250e-9, 450e-9, 900e-9].map((time) => level(result, time))).toEqual([
			0, 1, 1, 1
		]);
	});
});

describe('an unreadable value', () => {
	it('is named with everything that belongs to it', () => {
		expect(unread('5 V / 2')).toBe('5 V / 2');
		expect(unread('gain 1e- 3 Ω')).toBe('1e- 3 Ω');
		expect(unread('±12 V 3 MHz')).toBeUndefined();
		expect(unread('4 V 200 kHz triangle on -2 V')).toBeUndefined();
	});
	it('without a unit is not taken from one half of a sum', () => {
		expect(plainNumber('1 / 2')).toBeUndefined();
		expect(plainNumber('1e- 3')).toBeUndefined();
		expect(plainNumber('gain=2.5')).toBe(2.5);
	});
});

describe('changes to a source', () => {
	const source = `// before: source:V1 "1 V 160 Hz" and xor:Y1 at
source:V1 "1 V 160 Hz" at (0,0)
source:V2 "1 V 160 Hz" at (0,9)
xor:Y1 at (9,9)`;
	const change = [{ find: 'V1 "1 V 160 Hz"', put: 'V1 "1 V 1.6 kHz"' }];
	it('reach the circuit and never a comment, forth and back', () => {
		const next = applyChanges(source, change)!;
		expect(next.split('\n')[0]).toBe(source.split('\n')[0]);
		expect(next.split('\n')[1]).toContain('1.6 kHz');
		const quoted = '// was V1 "1 V 1.6 kHz"\n' + next;
		expect(applyChanges(quoted, reverse(change))).toBe('// was V1 "1 V 1.6 kHz"\n' + source);
	});
	it('stop at a text that is there twice, or only inside another name', () => {
		expect(applyChanges(source, [{ find: '"1 V 160 Hz"', put: '"2 V"' }])).toBeUndefined();
		expect(applyChanges(source, [{ find: 'or:Y1 at', put: 'and:Y1 at' }])).toBeUndefined();
		expect(applyChanges(source, [{ find: 'V1 "9 V"', put: '' }])).toBeUndefined();
	});
});

describe('adversarial correctness regressions', () => {
	it('rejects additive and subtractive expressions regardless of spacing, without corrupting SPICE or models', () => {
		for (const expr of [
			'5 kΩ+2 kΩ',
			'5 kΩ + 2 kΩ',
			'5 kΩ +2 kΩ',
			'10 kΩ-5 kΩ',
			'10 kΩ - 5 kΩ',
			'10 kΩ -5 kΩ',
			'10 kΩ−5 kΩ',
			'5 kΩ+R2',
			'5 kΩ - R2',
			'5 kΩ ∥ 2 kΩ',
			'5 kΩ || 2 kΩ',
			'5 kΩ ± 1 kΩ',
			'5 kΩ plus 2 kΩ',
			'5 kΩ/s'
		]) {
			expect(quantities(expr), expr).toEqual([]);
			expect(unread(expr), expr).toBeDefined();
			const result = attempt(RC('5 V', 'voltage-dc', 'run 5 ms step 1 us').replace('10 kΩ', expr));
			expect(isWhole(result), expr).toBe(false);
			expect(result.values, expr).toEqual({});
			expect(result.form.gaps, expr).toContain('R1');
			expect(result.form.text, expr).not.toMatch(/^R1\b/m);
			expect(
				result.models.find((m) => m.part === 'R1'),
				expr
			).toBeUndefined();
		}
		for (const [label, named] of [
			['5 kΩ 2 kΩ', '5 kΩ 2 kΩ'],
			['5 kΩ (2 kΩ)', '5 kΩ (2 kΩ'],
			['R2+5 kΩ', 'R2+5 kΩ'],
			['x5 kΩ', 'x5 kΩ']
		] as const) {
			expect(unclear(label), label).toBe(named);
			const source = RC('5 V', 'voltage-dc', 'run 5 ms step 1 us').replace('10 kΩ', label);
			const result = attempt(source);
			expect(isWhole(result), label).toBe(false);
			expect(result.form.gaps, label).toContain('R1');
			expect(setQuantity(source, 'R1', 'Ω', 1000), label).toBe(source);
		}
		for (const id of LAB_IDS)
			for (const [, label] of labSource(id).matchAll(/^[\w-]+:\w+ "([^"]*)"/gm))
				expect(unclear(label!), label).toBeUndefined();
		for (const label of ['10 kΩ ± 5 %', '2 V after 2 ns rise 1 ns', 'U1 A', '±12 V 3 MHz'])
			expect(unclear(label), label).toBeUndefined();
		expect(quantity('10 kΩ - pull-up', 'Ω')).toBe(10_000);
		expect(unread('10 kΩ - pull-up')).toBeUndefined();
		expect(quantity('4 V 200 kHz triangle on -2 V', 'V', 'on')).toBe(-2);
		expect(unread('4 V 200 kHz triangle on -2 V')).toBeUndefined();
	});

	it('handles escaped quotes, missing type=, femto values and CRLF in bench helpers', () => {
		expect(setQuantity('resistor:R1 "say \\"hi\\" 10 kΩ" at (0,0)', 'R1', 'Ω', 22_000)).toBe(
			'resistor:R1 "say \\"hi\\" 22 kΩ" at (0,0)'
		);
		expect(setType('logic:A at (100,100) #blue', 'A', 'high')).toBe(
			'logic:A at (100,100) #blue [type=high]'
		);
		expect(setType('logic:A at (100,100) #blue [label-pos=left]', 'A', 'high')).toBe(
			'logic:A at (100,100) #blue [label-pos=left type=high]'
		);
		expect(say(5e-14, 'F')).toBe('50 fF');
		expect(changedLines('a\nb', 'a\r\nb')).toEqual([]);
	});

	it('holds capacitor initial conditions at t = 0 even with a coarse step', () => {
		const result = run(RC('5 V', 'voltage-dc', 'run 10 ms step 2 ms\n//! start C1 0 V'));
		const out = trace(result, 'OUT');
		expect(result.at[0]).toBe(0);
		expect(out[0]!).toBeLessThan(0.01);
		expect(out[1]!).toBeGreaterThan(3);
	});

	it('halts with a problem when piecewise-linear switching cannot settle', () => {
		const result = attempt(`//! run 1 ms step 10 us
power:V1 "5 V" at (100,100) #red
resistor:R1 "100 Ω" at (100,220) #amber [orientation=down]
transistor:M1 "1 Ω" at (240,340) #blue [type=nmos]
ground:G1 at (240,460) #slate
V1.in -> R1.in #red [ortho net=VCC]
R1.out -> M1.drain #blue [ortho net=D]
M1.drain -> M1.gate #blue [ortho net=D]
M1.source -> G1.in #slate [ortho net=GND]`);
		expect(isWhole(result)).toBe(false);
		expect(result.problems.some((p) => p.says.includes('did not settle'))).toBe(true);
	});

	it('rejects conflicting power supplies on the same net while merging identical ones', () => {
		const conflict = attempt(`//! run 1 ms step 100 us
power:P1 "5 V" at (100,100) #red
power:P2 "12 V" at (260,100) #red
resistor:R1 "1 kΩ" at (180,220) #amber [orientation=down]
ground:G1 at (180,340) #slate
P1.in -> R1.in #red [ortho net=VCC]
P2.in -> R1.in #red [ortho net=VCC]
R1.out -> G1.in #slate [ortho net=GND]`);
		expect(isWhole(conflict)).toBe(false);
		expect(conflict.problems).toEqual([expect.objectContaining({ part: 'P2', line: 3 })]);

		const same = run(`//! run 1 ms step 100 us
power:P1 "5 V" at (100,100) #red
power:P2 "5 V" at (260,100) #red
resistor:R1 "1 kΩ" at (180,220) #amber [orientation=down]
ground:G1 at (180,340) #slate
P1.in -> R1.in #red [ortho net=VCC]
P2.in -> R1.in #red [ortho net=VCC]
R1.out -> G1.in #slate [ortho net=GND]`);
		expect(trace(same, 'VCC').at(-1)).toBeCloseTo(5, 3);
	});

	it('guards quantum register size, branch explosion, routing and split wires cleanly', () => {
		const q30 = Array.from(
			{ length: 30 },
			(_, i) => `prepare:Q${i} "|0⟩" at (60,${60 + i * 60}) #blue`
		).join('\n');
		const over = attempt(q30);
		expect(isWhole(over)).toBe(false);
		expect(over.problems).toEqual([
			expect.objectContaining({ says: 'This engine stops at ten qubits.' })
		]);
		expect(over.form.gaps.length).toBeGreaterThan(0);

		const xOnly = `port:Q0 "q0" at (60,100) #blue\nxgate:X1 "X" at (200,100) #blue\nQ0.out -> X1.in #blue [quantum ortho]`;
		const { document } = compileSchematic(xOnly, { bounds: 'auto', title: 'test' });
		expect(engineFor(document)).toBe('quantum');
		const ranX = run(xOnly);
		expect(ranX.quantum!.states.at(-1)![2]).toBeCloseTo(1, 6);

		let mid = 'prepare:Q0 "|0⟩" at (60,120) #blue\n';
		let prev = 'Q0.out';
		for (let i = 0; i < 12; i += 1) {
			const x1 = 220 + i * 320;
			mid += `hadamard:H${i} "H" at (${x1},120) #blue\nmeasure:M${i} "m" at (${x1 + 160},120) #blue\n`;
			mid += `${prev} -> H${i}.in #blue [quantum ortho]\nH${i}.out -> M${i}.in #blue [quantum ortho]\n`;
			prev = `M${i}.out`;
		}
		const branched = attempt(mid);
		expect(isWhole(branched)).toBe(false);
		expect(branched.problems.some((p) => p.says.includes('too many measured outcomes'))).toBe(true);

		const split = attempt(`prepare:Q0 "|0⟩" at (60,120) #blue
hadamard:H1 "H" at (240,80) #blue
xgate:X1 "X" at (240,200) #blue
Q0.out -> H1.in #blue [quantum ortho]
Q0.out -> X1.in #blue [quantum ortho]`);
		expect(isWhole(split)).toBe(false);
		expect(split.problems.some((p) => p.says.includes('cannot split'))).toBe(true);
	});

	it('handles state machine always transitions, timed self-loops and negative events', () => {
		const alwaysRes = run(`//! run 10 s
initial:S0 "on" at (60,140) #slate
state:A "A" at (260,140) #emerald
state:B "B" at (500,140) #amber
S0.right -> A.left #slate [ortho marker-end=arrow]
A.right -> B.left #slate [ortho marker-end=arrow]`);
		expect(Math.max(...alwaysRes.values['B']!)).toBe(1);

		const heartbeat = run(`//! run 12 s
initial:S0 "on" at (60,140) #slate
state:A "A" at (260,140) #emerald
S0.right -> A.left #slate [ortho marker-end=arrow]
A.top -> A.left #slate [ortho label="after 5 s" marker-end=arrow]`);
		expect([...heartbeat.at]).toEqual([0, 5, 10, 12]);

		const negEvent = attempt(`//! run 10 s
//! events ping at -5 s
initial:S0 "on" at (60,140) #slate
state:A "A" at (260,140) #emerald
S0.right -> A.left #slate [ortho marker-end=arrow]
A.top -> A.left #slate [ortho label="ping" marker-end=arrow]`);
		expect(isWhole(negEvent)).toBe(false);
		expect(negEvent.problems.some((p) => p.says.includes('below zero'))).toBe(true);
	});

	it('propagates unknown logic levels in JK flip-flops and returns undefined for out-of-range readings', () => {
		const jk = attempt(`//! run 200 ns
//! gate 10 ns
clock:CLK "10 MHz" at (100,200) #slate
flipflop:FF1 at (300,200) #blue [type=jk]
port:J_OPEN "J" at (100,100) #amber
port:Q_OUT "Q" at (500,200) #cyan
CLK.out -> FF1.clock #slate [ortho net=CLK]
J_OPEN.out -> FF1.j #amber [ortho net=J]
FF1.q -> Q_OUT.in #cyan [ortho net=Q]`);
		expect(trace(jk, 'Q').at(-1)).toBe(2);

		const shortBuck = run(
			labSource('buck').replace('//! run 4 ms step 200 ns', '//! run 1 ms step 200 ns')
		);
		expect(
			read(shortBuck, {
				name: 'Ripple',
				take: 'ripple',
				of: 'OUT',
				from: 1.8e-3,
				until: 1.9e-3,
				unit: 'V'
			})
		).toBeUndefined();
		expect(
			read(shortBuck, {
				name: 'Mean',
				take: 'mean',
				of: 'OUT',
				from: 1.8e-3,
				until: 1.9e-3,
				unit: 'V'
			})
		).toBeUndefined();
	});
});

describe('labels that are names', () => {
	it('keep their text when a control changes the level of an input', () => {
		for (const [row, next] of [
			['logic:A "D[0]" at (100,100) #blue', 'logic:A "D[0]" at (100,100) #blue [type=high]'],
			[
				'logic:A "type=low" at (100,100) #blue [type=low]',
				'logic:A "type=low" at (100,100) #blue [type=high]'
			],
			[
				'logic:A "a [type=low ]" at (100,100) #blue [label-pos=left]',
				'logic:A "a [type=low ]" at (100,100) #blue [label-pos=left type=high]'
			]
		] as const) {
			const wires = '\nport:Z at (360,100) #blue\nA.out -> Z.in #blue [net=Y]';
			const changed = setType(row + wires, 'A', 'high');
			expect(changed).toBe(next + wires);
			expect(trace(run(changed), 'Y').at(-1), row).toBe(1);
			const back = setType(changed, 'A', 'low');
			expect(back).toBe(next.replace(/type=high\]$/, 'type=low]') + wires);
			expect(trace(run(back), 'Y').at(-1), row).toBe(0);
		}
	});
	it('may hold numbers, units and signs without stopping a run', () => {
		const plain =
			RC('5 V', 'voltage-dc', 'run 5 ms step 1 us') +
			'\nport:VOUT "to the next stage" at (560,120) #cyan\nOUT.node -> VOUT.in #cyan';
		for (const label of ['5 V / 2 A', '3.3 V – 5 V', '5 V + 2 V']) {
			const named = plain.replace('to the next stage', label);
			const result = run(named);
			expect(result.form.gaps, label).toEqual([]);
			expect(trace(result, 'VOUT'), label).toEqual(trace(run(plain), 'VOUT'));
			const value = attempt(plain.replace('10 kΩ', label.replaceAll('V', 'kΩ')));
			expect(isWhole(value), label).toBe(false);
		}
	});
});
