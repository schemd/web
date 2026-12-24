import { describe, expect, it } from 'vitest';
import { CIRCUITS, circuit } from '../circuits.ts';
import { PACKAGES } from './catalog.ts';
import { nativeTools } from './native.ts';
import { drawing, prepare, run, view } from './run.ts';

const tools = await nativeTools();

describe('every package page', () => {
	for (const entry of PACKAGES)
		it(entry.name + ' answers each function on each of its examples', async () => {
			for (const id of entry.examples) {
				const prepared = await prepare(circuit(id)!, tools);
				for (const item of entry.functions) {
					const answer = await run(entry.slug, item.id, prepared, tools);
					const label = [entry.slug, item.id, id].join(' ');
					expect(answer.refused, label).toBeUndefined();
					expect(answer.text.length, label).toBeGreaterThan(1);
					expect(answer.call.length, label).toBeGreaterThan(5);
					expect(answer.verified, label).not.toBe(false);
					expect(answer.bytes?.same, label).not.toBe(false);
					if (answer.check) expect(answer.check.same, label).toBe(true);
				}
			}
		});
	it('returns a refusal as an answer', async () => {
		const adder = await prepare(circuit('adder')!, tools);
		const answer = await run('spice', 'export', adder, tools);
		expect(answer.text).toBe('');
		expect(answer.refused).toContain('xor:X1');
	});
	it('gives an MCP tool the arguments a client would send', async () => {
		const { SERVER_INFO, createSchemdMcpServer } = await import('@schemd/mcp');
		const mcp = PACKAGES.find((entry) => entry.slug === 'mcp')!;
		expect(SERVER_INFO.name).toBe(mcp.name);
		expect(mcp.functions.map((item) => item.id).sort()).toEqual(
			createSchemdMcpServer()
				.tools.map((tool) => tool.name)
				.sort()
		);
	});
});

it('draws every starting circuit and checks each format that can hold it', async () => {
	const refused: string[] = [];
	for (const item of CIRCUITS) {
		const prepared = await prepare(item, tools);
		const drawn = await drawing(prepared);
		expect(drawn.wires.length, item.id).toBeGreaterThan(0);
		for (const id of ['json', 'spice', 'kicad', 'words'] as const) {
			const made = await view(id, prepared, drawn.nets, tools);
			if (made.refused) refused.push(item.id + ' ' + id);
			else if (id !== 'words') expect(made.check?.same, item.id + ' ' + id).toBe(true);
		}
	}
	expect(refused).toEqual(['ghz spice', 'adder spice']);
});
