import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import { checkPins, kicadGroups, spiceGroups } from '../continuity/check.ts';
import { linesByNet, traceNets } from '../continuity/nets.ts';
import { nativeTools, sha256 } from '../packages/native.ts';
import { adapter } from './adapter.ts';
import manifest from './module.json';
import { buildNetlist, parseSchematic } from '@schemd/core';

const bytes = readFileSync('src/lib/convert/convert.wasm');
const convert = adapter(new WebAssembly.Module(bytes));
const netsOf = (source: string) =>
	traceNets(buildNetlist(parseSchematic(source, { title: 'Test', bounds: 'auto' })));
const board = circuit('board')!.text;
const divider = circuit('divider')!.text;

describe('SPICE and KiCad converter module', () => {
	it('is the build its manifest describes, within the size limits of an optional module', () => {
		expect(sha256(bytes)).toBe(manifest.sha256);
		expect(bytes.length).toBe(manifest.bytes);
		expect(bytes.length).toBeLessThan(600 * 1024);
		expect(gzipSync(bytes).length).toBeLessThan(220 * 1024);
		const lock = readFileSync('integrations/convert/Cargo.lock', 'utf8');
		for (const [name, version] of Object.entries(manifest.crates))
			expect(lock).toContain(`name = "${name}"\nversion = "${version}"\nsource = "registry`);
	});

	it('reads a KiCad sheet, keeps its positions, and confirms the connections', () => {
		const kept = convert('from-kicad', board);
		expect(kept).toMatchObject({ verified: true, warnings: [] });
		expect(kept.text).toContain('resistor:R1 "330" at (300, 120)');
		expect(kept.text).toContain('net=LED_A');
		const arranged = convert('from-kicad', board, { arrange: true });
		expect(arranged.verified).toBe(true);
		expect(arranged.text).not.toContain(' at (');
	});

	it('writes a KiCad netlist with the same pins on the same nets', () => {
		const { text } = convert('to-kicad', divider);
		const nets = netsOf(divider);
		const check = checkPins(nets, kicadGroups(text));
		expect(check).toMatchObject({ same: true, compared: 6, total: 8 });
		expect(check.missing).toEqual(['OUT.in', 'G1.in']);
		const found = linesByNet(text, nets);
		const out = nets.find((net) => net.name === 'out')!;
		const lines = text.split('\n');
		expect(found.get(out.key)!.map((line) => lines[line]!.trim())).toEqual([
			'(net (code "2") (name "out")',
			'(node (ref "R1") (pin "out") (pinfunction "out"))',
			'(node (ref "R2") (pin "in") (pinfunction "in"))'
		]);
	});

	it('carries a KiCad board to SPICE and back without changing a connection', () => {
		const source = convert('from-kicad', board).text;
		const deck = convert('to-spice', source, { strict: false });
		expect(checkPins(netsOf(source), spiceGroups(deck.pins).values()).same).toBe(true);
		expect(convert('from-spice', deck.text).verified).toBe(true);
	});

	it('refuses what it cannot hold, and names the line', () => {
		expect(() => convert('to-spice', circuit('adder')!.text, { strict: true })).toThrow('line 3');
		expect(() => convert('from-kicad', '(kicad_sch')).toThrow('line 1');
		expect(() => convert('to-spice', '')).toThrow('between 1 byte and 256 KB');
	});
});

describe('pin checks', () => {
	const nets = [
		{ key: 'a', pins: ['R1.out', 'R2.in'] },
		{ key: 'b', pins: ['R2.out', 'G.in'] }
	];
	it('counts what it saw and names what it did not', () => {
		expect(checkPins(nets, [['R1.out', 'R2.in'], ['R2.out']])).toEqual({
			compared: 3,
			total: 4,
			missing: ['G.in'],
			same: true
		});
	});
	it('fails when a net was split, two were joined, or a pin is not in the drawing', () => {
		expect(checkPins(nets, [['R1.out'], ['R2.in']]).same).toBe(false);
		expect(checkPins(nets, [['R1.out', 'R2.in', 'R2.out']]).same).toBe(false);
		expect(checkPins(nets, [['R1.out', 'R9.in']]).same).toBe(false);
	});
});

it('records what the shipped Rust compiler really writes', async () => {
	const { CIRCUITS } = await import('../circuits.ts');
	const { prepare } = await import('../packages/run.ts');
	const { default: recorded } = await import('../server/rust-hashes.json');
	const tools = await nativeTools();
	for (const item of CIRCUITS) {
		const { source, fence } = await prepare(item, tools);
		const { svg, snapshot } = tools.rust(source, fence);
		expect({ svg: sha256(svg), snapshot: sha256(snapshot) }, item.id).toEqual(
			(recorded as Record<string, unknown>)[item.id]
		);
	}
});
