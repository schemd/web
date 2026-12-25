import { describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import { nativeTools } from './native.ts';
import { pipeline } from './pipeline.ts';

const tools = await nativeTools();
const send = (id: string, more = {}) => {
	const { from, text, title } = circuit(id)!;
	return pipeline(
		{ from, text, title, arrange: true, throughJson: false, standard: 'ieee', ...more },
		tools
	);
};

describe('pipeline', () => {
	it.each([
		['bridge', ['convert', 'layout', 'core', 'spice', 'kicad']],
		['ladder', ['convert', 'layout', 'core', 'spice', 'kicad']],
		['board', ['convert', 'layout', 'core', 'spice', 'kicad']],
		['divider', ['layout', 'core', 'spice', 'kicad']]
	])('sends %s all the way through', async (id, expected) => {
		const { steps, source } = await send(id);
		expect(steps.map((step) => step.id)).toEqual(expected);
		expect(steps.find((step) => step.id === 'core')?.drawing?.svg).toContain('<svg');
		expect(source).toContain('->');
		expect(steps.at(-1)?.text).toContain('(export');
	});
	it('keeps every connection when schemd goes through JSON', async () => {
		const pins = async (throughJson: boolean) =>
			(await send('sallen-key', { throughJson, arrange: false })).steps
				.find((step) => step.drawing)!
				.drawing!.nets.map((net) => [...net.pins].sort().join(' '))
				.sort();
		expect(await pins(true)).toEqual(await pins(false));
	});
	it('stops at the package that refuses and gives its reason', async () => {
		const { steps } = await send('bridge', { text: String.raw`\draw (0,0) to[memristor] (2,0);` });
		expect(steps).toHaveLength(1);
		expect(steps[0]).toMatchObject({ name: '@schemd/circuitikz', text: '' });
		expect(steps[0]!.refused).toBeTruthy();
	});
	it('passes on what an import could not keep', async () => {
		const text = 'Low pass filter 10k\nV1 in 0 SIN(0 1 1k)\nR1 in out 1k\nC1 out 0 1u\n.end\n';
		const { steps } = await send('ladder', { text });
		expect(steps[0]!.warnings).toEqual([expect.stringContaining('lossy-waveform')]);
		expect(steps.at(-1)?.refused).toBeUndefined();
		expect((await send('ladder')).steps[0]!.warnings).toEqual([]);
	});
	it('still draws a circuit SPICE cannot hold', async () => {
		const { steps } = await send('ghz', { arrange: false });
		expect(steps.find((step) => step.id === 'core')?.refused).toBeUndefined();
		expect(steps.find((step) => step.id === 'spice')?.refused).toBeTruthy();
	});
});
