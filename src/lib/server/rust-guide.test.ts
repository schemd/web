import { it, expect } from 'vitest';
import { guide, rust, rustTopics } from './rust-guide';
import { sourceTokens } from '../source-tokens';
import { rustProject } from '../compilers/rust';
import { archive } from '../compilers/archive';
import { loadConformance } from './conformance';

it('pairs every reference drawing with its exact input, options and Rust project', () => {
	for (const entry of loadConformance().entries) {
		const { files, play } = guide('builder', entry.id);
		expect(files['diagram.schemd']).toEqual(entry.source);
		expect(files['Cargo.toml']).toContain('schemd-core = "=' + rust.version + '"');
		expect(files['src/main.rs']).toContain('include_str!');
		expect(play).toContain('engine=rust');
		if (entry.source.includes('inputs=2'))
			expect(files['examples/builder.rs']).toMatch(/inputs\(2\)|"inputs", "2"/);
		if (entry.source.includes('labels=both') && entry.labels && entry.labels !== 'both')
			expect(files['examples/builder.rs']).toContain('"labels", "both"');
	}
	expect(rustTopics.every((t) => guide(t.slug, null).article?.[0] === t.slug)).toBe(true);
});
it('keeps source inert and preserves text while highlighting', async () => {
	const files = rustProject({ title: '"\\u1234\nΩ', source: 'Ω' }, rust.version);
	expect(files['src/main.rs']).toContain('title: "\\"\\\\u1234\\u{a}Ω"');
	for (const [file, language] of [
		['src/main.rs', 'rust'],
		['Cargo.toml', 'toml']
	] as const) {
		const lines = files[file]!.split('\n').map((line) => sourceTokens(line, language).tokens);
		expect(lines.flat().some((token) => token.cls)).toBe(true);
		expect(lines.map((line) => line.map((t) => t.text).join('')).join('\n')).toBe(files[file]);
	}
	const zip = await archive(files).arrayBuffer();
	expect(new DataView(zip).getUint16(zip.byteLength - 12, true)).toBe(3);
});
