import { compileSchematic, buildNetlist } from '@schemd/core';
import { describe, expect, it } from 'vitest';
import { labSource } from '../../server/labs/index.ts';
import {
	applyChanges,
	plainNumber,
	quantities,
	quantity,
	reverse,
	setQuantity,
	unread
} from '../bench.ts';
import { runLab } from './index.ts';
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
