import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { companionGuide } from './companion-guide';
import { guide } from './rust-guide';

/* The server reads its converter through SvelteKit, which is not running here. */
vi.mock('$app/server', () => ({
	read: () => ({
		arrayBuffer: () => readFile(new URL('../convert/convert.wasm', import.meta.url))
	})
}));

it.each(['kicad', 'spice'] as const)('gives a whole project for %s', async (topic) => {
	const first = await companionGuide(guide(topic, null), topic, null);
	expect(first.examples.length).toBeGreaterThan(3);
	const made = topic === 'kicad' ? 'diagram.net' : 'diagram.cir';
	const arrives = topic === 'kicad' ? 'board.kicad_sch' : 'input.cir';
	expect(first.files[arrives]).toBeTruthy();
	expect(first.files['src/main.rs']).toContain(`"${arrives}"`);
	expect(first.play).toContain(`?${topic}=`);
	for (const { id } of first.examples) {
		const { files, check, example } = await companionGuide(guide(topic, id), topic, id);
		expect(example.id).toBe(id);
		expect(files[made], id).toBeTruthy();
		expect(files['src/main.rs']).toContain(`"${made}"`);
		expect(files['Cargo.toml']).toContain(`schemd-${topic} = "=`);
		expect(check, id).toMatchObject({ same: true });
	}
	if (process.env.DUMP_GUIDES) {
		const { mkdirSync, writeFileSync } = await import('node:fs');
		for (const id of [first.examples[0]!.id, 'divider']) {
			const { files } = await companionGuide(guide(topic, id), topic, id);
			const dir = `${process.env.DUMP_GUIDES}/${topic}-${id}`;
			mkdirSync(dir + '/src', { recursive: true });
			for (const [name, text] of Object.entries(files)) writeFileSync(`${dir}/${name}`, text);
		}
	}
});
