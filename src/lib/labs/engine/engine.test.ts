import { compileSchematic, buildNetlist } from '@schemd/core';
import { describe, expect, it } from 'vitest';
import { runLab } from './index.ts';
import { correlation } from './quantum.ts';
import type { Run } from './run.ts';

function run(source: string): Run {
	const { document } = compileSchematic(source, { bounds: 'auto', title: 'test' });
	const result = runLab(source, document, buildNetlist(document));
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
