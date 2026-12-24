import { describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import { cutoff, measure, spiceNumber } from './measure.ts';
import { nativeTools } from './native.ts';
import { drawing, prepare, view } from './run.ts';

const ac = (deck: string) => {
	const result = measure(deck);
	if (result.kind !== 'ac') throw new Error(JSON.stringify(result));
	return result;
};

describe('circuit measurements', () => {
	it('reads SPICE magnitudes', () => {
		expect(['4k', '4k7', '2Meg', '10m', '16n', '1e-3', 'x'].map(spiceNumber)).toEqual([
			4000,
			/* Not every simulator reads this one, so it is refused, not guessed. */
			NaN,
			2e6,
			0.01,
			16 * 1e-9,
			0.001,
			NaN
		]);
	});
	it('matches the analytic cutoff of an RC filter within 0.1%', () => {
		const { frequencies, curves } = ac('V1 in 0 AC 1\nR1 in out 10k\nC1 out 0 100n');
		const level = curves.find((curve) => curve.node === 'out')!.level;
		/* The point 3 dB down is a little off 1/(2πRC), where the level is down 3.0103 dB. */
		const exact = Math.sqrt(10 ** 0.3 - 1) / (2 * Math.PI * 10e3 * 100e-9);
		expect(cutoff(frequencies, level)! / exact).toBeCloseTo(1, 2);
	});
	it('solves a divider and an inductor at rest', () => {
		expect(measure('V1 in 0 DC 9\nR1 in out 2k\nR2 out 0 1k')).toMatchObject({
			volts: [{ volts: 9 }, { node: 'out', volts: expect.closeTo(3, 4) }, { volts: 0 }]
		});
		expect(measure('V1 in 0 DC 5\nR1 in out 220\nL1 out 0 4.7m')).toMatchObject({
			volts: [{ volts: 5 }, { volts: expect.closeTo(0, 4) }, { volts: 0 }]
		});
	});
	it('gives the same answer whatever its nodes are called', () => {
		const volts = (deck: string) => {
			const result = measure(deck);
			if (result.kind !== 'dc') throw new Error(JSON.stringify(result));
			return result.volts.map((item) => item.volts);
		};
		const levels = (deck: string) => ac(deck).curves.map((curve) => curve.level);
		const dc = (a: string, b: string) => `V1 ${a} 0 DC 5\nR1 ${a} ${b} 10k\nR2 ${b} 0 10k`;
		const sweep = (a: string, b: string) =>
			`V1 ${a} ${b} AC 1\nR1 ${a} out 10k\nC1 out ${b} 10n\nR2 ${b} 0 1`;
		expect(volts(dc('in', 'mid'))[0]).toBe(5);
		for (const word of ['dc', 'DC', 'Dc', 'ac', 'AC', 'aC']) {
			expect(volts(dc(word, 'mid')), word).toEqual(volts(dc('in', 'mid')));
			expect(volts(dc('in', word)), word).toEqual(volts(dc('in', 'mid')));
			expect(volts(`V1 0 ${word} DC 5\nR1 ${word} 0 1k`), word).toEqual(
				volts('V1 0 a DC 5\nR1 a 0 1k')
			);
			expect(levels(sweep(word, 'low')), word).toEqual(levels(sweep('in', 'low')));
			expect(levels(sweep('in', word)), word).toEqual(levels(sweep('in', 'low')));
		}
		/* An ammeter's comment carries its name, which may be a keyword too. */
		expect(volts('V1 a 0 DC 5\nV_AC a b DC 0 ; ammeter AC\nR1 b 0 1k')).toHaveLength(3);
	});
	it('reads every spelling of a node as one node, as SPICE does', () => {
		expect(measure('V1 IN gnd DC 6\nR1 in Out 1k\nR2 OUT GND 2k')).toMatchObject({
			volts: [
				{ node: 'IN', volts: 6 },
				{ node: 'Out', volts: expect.closeTo(4, 9) },
				{ node: '0', volts: 0 }
			]
		});
	});
	it('adds no load of its own, whatever the size of the resistors', () => {
		for (const value of ['1m', '1', '1k', '1Meg', '1G', '1T', '1000T'])
			expect(
				measure(`V1 N001 0 DC 5\nR1 N001 mid ${value}\nR2 mid 0 ${value}`),
				value
			).toMatchObject({
				floating: [],
				volts: [{ volts: expect.closeTo(5, 9) }, { node: 'mid', volts: expect.closeTo(2.5, 9) }, {}]
			});
		const { curves } = ac('V1 in 0 AC 1\nR1 in out 1T\nR2 out 0 1T');
		for (const level of curves[1]!.level) expect(level).toBeCloseTo(-6.0206, 4);
		/* At rest an inductor is a wire, so nothing at all is left across it. */
		expect(measure('V1 in 0 DC 5\nR1 in a 1\nL1 a 0 1m\nL2 a 0 1m')).toMatchObject({
			volts: [{ volts: 5 }, { node: 'a', volts: 0 }, {}]
		});
	});
	it('turns each source by its phase', () => {
		const middle = (left: string, right: string) => {
			const { curves } = ac(`V1 a 0 ${left}\nR1 a out 1k\nR2 out b 1k\nV2 b 0 ${right}`);
			return curves.find((curve) => curve.node === 'out')!.level.map((level) => 10 ** (level / 20));
		};
		for (const [left, right, share] of [
			['AC 1', 'AC 1', 1],
			['AC 1 0', 'AC 1 0', 1],
			['AC 1 0', 'AC 1 90', Math.SQRT1_2],
			['AC 1 0', 'AC 1 -90', Math.SQRT1_2],
			['AC 1 0', 'AC 1 180', 0],
			['AC 1 0', 'AC 1 -540', 0],
			['AC 1 1e308', 'AC 1 1e308', 1],
			['AC 1 90', 'AC 1 270', 0],
			['AC 2 45', 'AC 2 45', 1],
			/* What follows the level may be something else. */
			['AC 1 DC 3', 'DC 180 AC 1', 1],
			['AC 1 pulse (0 1 0 1n 1n 5u 10u)', 'AC 1', 1],
			['AC 1 SIN(0 1 1k)', 'ac 1 180', 0]
		] as const)
			for (const value of middle(left, right))
				expect(value, left + ' and ' + right).toBeCloseTo(share, 6);
	});
	it.each(['AC 1 9x9', 'AC 1 typo', 'AC 1 SINtypo', 'AC 1 1e309', 'AC 1e309', 'DC -1e309 AC 1'])(
		'declines an invalid source before plotting it (%s)',
		(spec) => {
			expect(measure(`V1 a 0 ${spec}\nR1 a 0 1k`)).toMatchObject({ kind: 'none', part: 'V1' });
		}
	);
	it('gives no voltage to a node that nothing ties to ground', () => {
		expect(measure('V1 a b DC 5\nR1 a mid 1k\nR2 mid b 1k')).toEqual({
			kind: 'none',
			part: undefined,
			reason:
				'Nothing connects this circuit to ground, so its voltages have no reference. Add a ground symbol.'
		});
		/* An island beside a grounded circuit, and a node between two capacitors at rest. */
		expect(measure('V1 a 0 DC 5\nR1 a 0 1k\nV2 x y DC 3\nR2 x y 1k\nC1 a m 1u\nC2 m 0 1u')).toEqual(
			{
				kind: 'dc',
				models: [],
				floating: ['x', 'y', 'm'],
				volts: [
					{ node: 'a', volts: 5 },
					{ node: '0', volts: 0 }
				]
			}
		);
		/* A sweep passes through the capacitors, so only the island is left out. */
		const swept = ac('V1 a 0 AC 1\nR1 a 0 1k\nR2 x y 1k\nC1 a m 1u\nC2 m 0 1u');
		expect(swept.floating).toEqual(['x', 'y']);
		expect(swept.curves.map((curve) => curve.node)).toEqual(['a', 'm']);
		expect(swept.curves[1]!.level[0]).toBeCloseTo(-6.0206, 4);
	});
	it('refuses an answer that rounding would decide', () => {
		for (const deck of [
			'V1 a 0 DC 5\nR1 a x 1T\nR2 x y 1m\nR3 y 0 1T',
			'V1 a 0 DC 5\nL1 a 0 1m',
			'V1 a 0 DC 5\nV2 b a DC 1.1\nV3 b 0 DC 3.3'
		])
			expect(measure(deck), deck).toMatchObject({ kind: 'none' });
	});
	it('refuses a circuit too large to sweep', () => {
		const rungs = Array.from({ length: 700 }, (_, i) => `R${i} n${i} n${i + 1} 1k`);
		expect(measure(['V1 n0 0 AC 1', ...rungs, 'C1 n700 0 1n'].join('\n'))).toEqual({
			kind: 'none',
			reason: 'This circuit is too large to measure here.'
		});
	});
	it('names a part it has no model for, and a circuit it cannot solve', () => {
		expect(measure('V1 in 0 DC 5\nD1 in 0 D_LED')).toMatchObject({ kind: 'none', part: 'D1' });
		expect(measure('R1 in 0 1k')).toMatchObject({ kind: 'none' });
		expect(measure('V1 a 0 DC 5\nV2 a 0 DC 3')).toMatchObject({ kind: 'none' });
	});
	it('measures the filters the site shows', async () => {
		const tools = await nativeTools();
		for (const [id, node, expected] of [
			/* Recorded, so a change to the ladder or the solver is noticed. */
			['ladder', 'out', 10_223],
			/* From the transfer function of a unity-gain Sallen-Key filter. */
			['sallen-key', 'vout', 1_121.6]
		] as const) {
			const prepared = await prepare(circuit(id)!, tools);
			const { nets } = await drawing(prepared);
			const { frequencies, curves } = ac((await view('spice', prepared, nets, tools)).text);
			const found = cutoff(frequencies, curves.find((curve) => curve.node === node)!.level)!;
			expect(Math.abs(found / expected - 1), id).toBeLessThan(0.002);
		}
	});
});
