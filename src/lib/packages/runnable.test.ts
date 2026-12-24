/** Every file a visitor can copy is saved and run, with Node or with Cargo, as they would run it. */
import { execFile, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import manifest from '../convert/module.json';
import { PACKAGES } from './catalog.ts';
import { nativeTools } from './native.ts';
import { prepare, run as answerOf, type Prepared } from './run.ts';
import { runnable } from './runnable.ts';

const run = promisify(execFile);
/* Inside the project, so Node resolves the same installed packages. */
const folder = await mkdtemp(join(process.cwd(), 'node_modules', '.runnable-'));
const tools = await nativeTools();
afterAll(() => rm(folder, { recursive: true, force: true }));

describe.concurrent('files to copy', () => {
	for (const entry of PACKAGES)
		for (const { id } of entry.functions)
			it(`${entry.name} ${id}`, async () => {
				const prepared = await prepare(circuit(entry.examples[0])!, tools);
				const { file, text } = await runnable(entry.slug, id, prepared, tools);
				if (entry.registry !== 'npm') {
					expect(text).toMatch(/^\/\/ cargo add [\w-]+@=\d/);
					expect(text).toContain('fn main()');
					return;
				}
				const path = join(folder, `${entry.slug}-${id}-${file}`);
				await writeFile(path, text);
				const { stdout } = await run(process.execPath.includes('bun') ? 'node' : process.execPath, [
					path
				]);
				expect(stdout.trim()).not.toBe('');
				expect(stdout).not.toBe('undefined\n');
			}, 20_000);
});

/* One project holds them all, so the crates are fetched and built once. */
const cargo = spawnSync('cargo', ['--version']).status === 0;
if (!cargo && process.env.CI) throw new Error('The copied Rust files need Cargo to be checked.');
it.skipIf(!cargo)(
	'the Rust files build, run and print the answer the page shows',
	async () => {
		const project = join(folder, 'rust');
		await mkdir(join(project, 'src/bin'), { recursive: true });
		await writeFile(
			join(project, 'Cargo.toml'),
			'[workspace]\n\n[package]\nname = "copied"\nversion = "0.0.0"\nedition = "2024"\n\n[dependencies]\n' +
				Object.entries(manifest.crates)
					.map(([name, version]) => `${name} = "=${version}"\n`)
					.join('')
		);
		const copied: { bin: string; slug: string; id: string; circuit: Prepared }[] = [];
		for (const entry of PACKAGES.filter((item) => item.registry !== 'npm'))
			for (const { id } of entry.functions)
				/* The import reads a deck of its own or one made from the drawing, so it needs both. */
				for (const example of id === 'import' ? entry.examples : entry.examples.slice(0, 1)) {
					const bin = [entry.slug, id, example].join('-');
					const prepared = await prepare(circuit(example)!, tools);
					const { text } = await runnable(entry.slug, id, prepared, tools);
					await writeFile(join(project, 'src/bin', bin + '.rs'), text);
					copied.push({ bin, slug: entry.slug, id, circuit: prepared });
				}
		const from = new Set(
			copied.flatMap((file) =>
				file.slug === 'spice' && file.id === 'import' ? [file.circuit.from] : []
			)
		);
		expect([...from]).toEqual(expect.arrayContaining(['spice', 'schemd']));
		await run('cargo', ['build', '--quiet'], { cwd: project });
		for (const { bin, slug, id, circuit: given } of copied) {
			const { stdout } = await run(join(project, 'target/debug', bin), { cwd: project });
			/* The builder saves its drawing, as its file says. Every other one prints. */
			if (id === 'builder')
				expect(await readFile(join(project, 'diagram.svg'), 'utf8')).toContain('<svg');
			else expect(stdout.trim(), bin).not.toBe('');
			if (id !== 'import') continue;
			const answer = await answerOf(slug, id, given, tools);
			expect(answer.verified, bin).toBe(true);
			expect(stdout.trim(), bin).toBe('verified: true\n\n' + answer.text);
		}
	},
	180_000
);
