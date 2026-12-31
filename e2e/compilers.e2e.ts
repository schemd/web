import { test, expect } from '@playwright/test';
import manifest from '../package.json' with { type: 'json' };
import ports from '../src/lib/server/port-snapshot.json' with { type: 'json' };
import { failOnClientErrors } from './support';

const core = '@schemd/core ' + manifest.dependencies['@schemd/core'];
const crate = 'schemd-core ' + ports.find((port) => port.language === 'Rust')!.version;

test('switch engines on one drawing, compare, export and restore a link', async ({ page }) => {
	failOnClientErrors(page);
	let fetched = 0;
	page.on('request', (r) => {
		if (r.url().endsWith('.wasm')) fetched++;
	});
	await page.goto('/playground/latest');
	const picker = page.getByLabel('Compiler', { exact: true });
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	const before = await editor.inputValue();
	expect(fetched).toBe(0);
	await picker.selectOption('rust');
	const project = page.getByRole('button', { name: 'Cargo project' });
	await expect(project).toBeEnabled();
	expect(fetched).toBe(1);
	await expect(editor).toHaveValue(before);
	await project.click();
	await expect(page.getByLabel('src/main.rs', { exact: true })).toHaveValue(/compile_with/);
	const dialog = page.getByRole('dialog');
	await dialog.getByRole('button', { name: 'Close' }).click();
	await page.locator('.compiler-row').getByText('Compare', { exact: true }).click();
	await expect(dialog.getByText('Match', { exact: true })).toHaveCount(4);
	await expect(page).toHaveURL(/engine=rust&compare=typescript/);
	await page.reload();
	await expect(dialog.getByText('Match', { exact: true })).toHaveCount(4);
	await page.keyboard.press('Escape');
	await expect(picker).toHaveValue('rust');
	await expect(editor).toHaveValue(before);
	await editor.fill('bad\nbroken');
	await expect(page.locator('#compiler-diagnostic')).toBeVisible();
	await page.locator('.compiler-row').getByText('Compare', { exact: true }).click();
	await expect(dialog).toContainText('Line 2');
});
test('an invalid binary fails closed with no server fallback', async ({ page }) => {
	let remote = false;
	await page.route('**/*.wasm', (route) => route.fulfill({ body: 'invalid' }));
	page.on('request', (r) => {
		if (r.url().includes('/api/compile')) remote = true;
	});
	await page.goto('/playground/latest?engine=rust');
	await expect(page.locator('#compiler-diagnostic')).toContainText('unavailable');
	expect(remote).toBe(false);
	await page.getByLabel('Compiler', { exact: true }).selectOption('typescript');
	await expect(page.locator('.preview-stage svg')).toBeVisible();
});

test('Rust compiles a guide in place and carries the same drawing to other source modes', async ({
	page
}) => {
	failOnClientErrors(page);
	await page.goto('/packages/core-rs');
	await expect(page.getByRole('complementary', { name: 'Live result' })).toContainText(
		'the same as @schemd/core wrote'
	);
	await page.goto('/docs/rust/latest/getting-started');
	await page.locator('a[href*="code="][href*="engine=rust"]').first().click();
	const picker = page.getByLabel('Compiler', { exact: true });
	await expect(picker).toHaveValue('rust');
	await page.getByRole('radio', { name: 'JSON', exact: true }).click();
	await expect(page.getByRole('textbox', { name: 'JSON source' })).toHaveValue(/"components"/);
	/* The opened link stays as it arrived. Looking at it as JSON writes nothing into it. */
	await expect(page).toHaveURL(/\?code=.*engine=rust/);
	expect(new URL(page.url()).searchParams.has('json')).toBe(false);
	await page.getByRole('radio', { name: 'CircuiTikZ', exact: true }).click();
	await expect(picker).toHaveValue('rust');
	expect(new URL(page.url()).searchParams.has('tex')).toBe(false);
	await expect(page).toHaveURL(/engine=rust/);
	await picker.selectOption('typescript');
	await picker.selectOption('rust');
	await page.goto('/docs/latest/math-labels');
	await page.getByRole('link', { name: 'Open in the playground' }).first().click();
	/* The choice belongs to the reader, so a drawing from the docs opens in it too. */
	await expect(picker).toHaveValue('rust');
	await expect(page.locator('.preview-stage svg')).toBeVisible();
});

for (const line of ['rust', 'spice', 'kicad'])
	test(`the ${line} guide names the compiler that drew its example`, async ({ page }) => {
		failOnClientErrors(page);
		await page.goto(`/docs/${line}/latest/getting-started`);
		/* A crate can follow an older release than the one installed here, so both are named. */
		const note = page.getByRole('status').filter({ hasText: '@schemd/core' });
		await expect(note).toContainText('Drawn by ' + core + '.');
		await page.getByRole('button', { name: 'Compile it with Rust' }).click();
		await expect(note).toContainText(crate + ' drew this here in');
		await expect(note).toContainText('the same as ' + core + ', byte for byte.');
	});

test('a guide names the compiler of its drawing when Rust cannot run', async ({ page }) => {
	await page.route('**/*.wasm', (route) => route.fulfill({ body: 'invalid' }));
	await page.goto('/docs/rust/latest/getting-started');
	await page.getByRole('button', { name: 'Compile it with Rust' }).click();
	await expect(
		page.getByRole('status').filter({ hasText: 'The Rust compiler could not run here' })
	).toContainText('This drawing is from ' + core + '.');
});

test('the Rust engine draws the same voltage and current references', async ({ page }) => {
	failOnClientErrors(page);
	await page.goto('/playground/latest?engine=rust');
	await page.getByRole('textbox', { name: 'schemd source editor' }).fill(
		`source:V1 "5 V" at (120, 180) #blue
resistor:R1 "1 k" at (320, 180) #amber
V1.out -> R1.in #blue [ortho]
voltage "V_R" across R1.in -> R1.out #rose [style=signs]
current "I" along V1.out -> R1.in`
	);
	await expect(page.locator('.preview-stage svg .schematic-annotation')).toHaveCount(2);
	await page.locator('.compiler-row').getByText('Compare', { exact: true }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('Match', { exact: true })).toHaveCount(4);
});
