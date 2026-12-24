import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { circuit } from '#lib/circuits.ts';
import { packageEntry } from '#lib/packages/catalog.ts';
import { recipes } from '#lib/server/recipes.ts';
import { renderScript } from './render-script.server';

for (const recipe of recipes) {
	if (packageEntry(recipe.pkg)?.registry !== 'npm') continue;
	it('renders the published Node example for ' + recipe.slug, () => {
		// Resolve imports through this checkout, without installing packages in the test.
		mkdirSync(resolve('.svelte-kit'), { recursive: true });
		const cwd = mkdtempSync(resolve('.svelte-kit', 'guide-'));
		try {
			const { from, text, title } = circuit(recipe.example)!;
			writeFileSync(resolve(cwd, 'diagram.' + from), text);
			writeFileSync(resolve(cwd, 'render.mts'), renderScript(from, title));
			execFileSync('node', ['render.mts'], { cwd, timeout: 5000 });
			expect(readFileSync(resolve(cwd, 'diagram.svg'), 'utf8')).toMatch(/^<svg\b[\s\S]*<\/svg>$/);
		} finally {
			rmSync(cwd, { recursive: true, force: true });
		}
	});
}
