import { it, expect, vi } from 'vitest';
import { guide, rust } from './rust-guide';
import { sourceLines } from '../source-tokens';
import { rustProject } from '../compilers/rust';
import { archive } from '../compilers/archive';
import { loadConformance } from './conformance';
import { WEBSITE_CORE_VERSION } from './registry';

/* The crate may name an older release than the one installed here. */
vi.mock('./port-snapshot.json', async (original) => {
	const { default: ports } = await original<{ default: { core: string }[] }>();
	return { default: ports.map((port) => ({ ...port, core: '0.0.1' })) };
});

it('names the installed compiler beside the release that the crate follows', () => {
	const { coreVersion, rust } = guide(null);
	expect(coreVersion).toBe(WEBSITE_CORE_VERSION);
	expect(rust.core).toBe('0.0.1');
});

it('pairs every reference drawing with its exact input, options and Rust project', () => {
	for (const entry of loadConformance().entries) {
		const { files, play } = guide(entry.id);
		expect(files['diagram.schemd']).toEqual(entry.source);
		expect(files['Cargo.toml']).toContain('schemd-core = "=' + rust.version + '"');
		expect(files['src/main.rs']).toContain('include_str!');
		expect(play).toContain('engine=rust');
		if (entry.source.includes('inputs=2'))
			expect(files['examples/builder.rs']).toMatch(/inputs\(2\)|"inputs", "2"/);
		if (entry.source.includes('labels=both') && entry.labels && entry.labels !== 'both')
			expect(files['examples/builder.rs']).toContain('"labels", "both"');
	}
});
it('keeps source inert and preserves text while highlighting', async () => {
	const files = rustProject({ title: '"\\u1234\nΩ', source: 'Ω' }, rust.version);
	expect(files['src/main.rs']).toContain('title: "\\"\\\\u1234\\u{a}Ω"');
	for (const [file, language] of [
		['src/main.rs', 'rust'],
		['Cargo.toml', 'toml']
	] as const) {
		const lines = sourceLines(files[file]!, language).map((line) => line.tokens);
		expect(lines.flat().some((token) => token.cls)).toBe(true);
		expect(lines.map((line) => line.map((t) => t.text).join('')).join('\n')).toBe(files[file]);
	}
	const zip = await archive(files).arrayBuffer();
	expect(new DataView(zip).getUint16(zip.byteLength - 12, true)).toBe(3);
});
