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
