import { example } from '../../routes/packages/guides.server';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compileSchematic, buildNetlist } from '@schemd/core';
import { guide } from './rust-guide';
import { workflow } from './package-workflows';
import samples from './spice-examples.json';
import { adapter } from '../spice/convert';
import { sourceTokens } from '../source-tokens';
import { WEBSITE_CORE_VERSION } from './registry';

function connectivity(source: string) {
	const { document } = compileSchematic(source, { title: 'Connectivity' });
	return buildNetlist(document)
		.nets.map((net) =>
			net.terminals
				.map((p) => p.componentId + '.' + p.port)
				.sort()
				.join(' ')
		)
		.sort();
}
const local = 'src/lib/spice/spice-local.json';
describe.each(samples)('$title', (sample) => {
	it('carries a circuit through the directory and the Rust project', () => {
		const choose = (slug: string) => workflow(slug, WEBSITE_CORE_VERSION, sample.id);
		for (const [id] of choose('core').routes) {
			const demo = choose(id);
			expect(demo.svg).toContain('<svg');
			expect(demo.id).toBe(sample.id);
			expect(connectivity(demo.source), id).toEqual(connectivity(sample.source));
			expect(demo.code).toBeTruthy();
			expect(demo.play).toContain('/playground/');
		}
		expect(JSON.parse(choose('json').code).fence.title).toBe(sample.title);
		expect(example('json', WEBSITE_CORE_VERSION, sample.id)?.variants[0]?.code).toBe(
			choose('json').code
		);
		expect(example('layout', WEBSITE_CORE_VERSION, sample.id)?.variants[0]?.drawing?.source).toBe(
			choose('layout').source
		);
		expect(example('circuitikz', WEBSITE_CORE_VERSION, sample.id)?.circuitikzPreview?.tex).toBe(
			choose('circuitikz').code
		);
		expect(JSON.parse(choose('mcp').code).params.arguments.source).toBe(sample.source);
		expect(guide('builder', 'spice-' + sample.id).files['diagram.schemd']).toBe(sample.source);
	});
	it('ships a readable deck, matching node names and a compilable reverse example', () => {
		expect(compileSchematic(sample.imported, { title: sample.title }).svg).toContain('<svg');
		expect(sample.verified).toBe(true);
		expect(sample.pinMap).toContain('vout R1.out');
		expect(
			sample.deck
				.split('\n')
				.flatMap((row) =>
					sourceTokens(row, 'spice')
						.tokens.map((t) => t.text)
						.concat('\n')
				)
				.join('')
		).toBe(sample.deck + '\n');
	});
	it.runIf(existsSync(local))('regenerates both directions in the local adapter', () => {
		const { sha256 } = JSON.parse(readFileSync(local, 'utf8'));
		const bytes = readFileSync('static/compilers/local/' + sha256 + '.wasm');
		expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha256);
		const convert = adapter(new WebAssembly.Module(Uint8Array.from(bytes)));
		const exportOptions = { reverse: false, strict: true, models: true, lt: false };
		expect(convert(sample.source, exportOptions)).toMatchObject({
			text: sample.deck,
			pinMap: sample.pinMap
		});
		expect(convert(sample.deck, { ...exportOptions, reverse: true })).toMatchObject({
			text: sample.imported,
			verified: true
		});
		expect(() => convert('x'.repeat(65537), exportOptions)).toThrow();
	});
});
