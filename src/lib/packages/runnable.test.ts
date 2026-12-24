/** Every JavaScript file a visitor can copy is saved and run with Node, as they would run it. */
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import { PACKAGES } from './catalog.ts';
import { nativeTools } from './native.ts';
import { prepare } from './run.ts';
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
				const { file, text } = await runnable(entry.slug, id, prepared);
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
