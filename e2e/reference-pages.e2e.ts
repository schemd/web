import { expect, test } from '@playwright/test';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => failOnClientErrors(page));

test('gallery search narrows the catalogue and keeps docs separate from the drawing', async ({
	page
}) => {
	await page.goto('/examples');
	const search = page.getByRole('searchbox', { name: 'Find an example' });
	const sample = page.locator('.sample').first();
	await search.fill('not-an-existing-example-123');
	await page.getByRole('button', { name: 'Show all examples' }).click();
	await expect(search).toHaveValue('');
	await page.locator('.filters select').selectOption('Math labels');
	await expect(sample.getByRole('link', { name: 'Math labels' })).toHaveAttribute(
		'href',
		/\/docs\//
	);
	await expect(sample.locator('h2').getByRole('link')).toHaveAttribute('href', /\/playground\//);
	await sample.locator('.drawing').evaluate((e) => e.scrollIntoView({ block: 'center' }));
	const box = await sample.locator('.drawing').boundingBox();
	await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await expect(page).toHaveURL(/\/playground\/.*code=/);
});

test('inspector selects the right line and protects an edited draft from stale results', async ({
	page
}) => {
	await page.goto('/inspector/latest');
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	const line = page.locator('.lex button').nth(1);
	await line.click();
	await expect(editor).toBeFocused();
	expect(
		await editor.evaluate((e: HTMLTextAreaElement) =>
			e.value.slice(e.selectionStart, e.selectionEnd)
		)
	).toBe((await editor.inputValue()).split('\n')[1]);
	await editor.fill('// work in progress');
	await expect(line).toBeDisabled();
	await page.getByRole('button', { name: /Format/ }).click();
	await expect(page.getByRole('button', { name: 'Load in editor' }).first()).toBeDisabled();
});

test('revisions scroll in both directions until unlinked', async ({ page }) => {
	// On a short screen both starter revisions extend beyond their panes.
	await page.setViewportSize({ width: 1280, height: 550 });
	await page.goto('/diff/latest');
	const a = page.getByRole('textbox', { name: 'Before revision source' });
	const b = page.getByRole('textbox', { name: 'After revision source' });
	await expect(page.locator('.dot-paper svg').first()).toBeVisible();
	const long = Array.from({ length: 40 }, (_, i) => `// line ${i + 1}`).join('\n') + '\n';
	for (const field of [a, b]) await field.fill(long + (await field.inputValue()));
	const scroll = (field: typeof a, top: number) =>
		field.evaluate((e, n) => {
			e.scrollTop = n;
		}, top);
	for (const field of [a, b])
		expect(await field.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(30);
	await scroll(a, 30);
	await expect(b).toHaveJSProperty('scrollTop', 30);
	await scroll(b, 5);
	await expect(a).toHaveJSProperty('scrollTop', 5);
	await page.getByRole('checkbox', { name: 'Scroll together' }).uncheck();
	await scroll(b, 0);
	await expect(b).toHaveJSProperty('scrollTop', 0);
	await expect(a).toHaveJSProperty('scrollTop', 5);
});

test('a part keeps its options, pins and source together, and opens in the playground', async ({
	page
}) => {
	await page.goto('/components');
	await page.getByRole('searchbox', { name: 'Find a part' }).fill('resistor');
	await page.getByRole('link', { name: 'resistor', exact: true }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('resistor');
	await page.getByLabel('type', { exact: true }).selectOption({ index: 2 });
	const chosen = await page.getByLabel('type', { exact: true }).inputValue();
	const source = page.locator('.bench .line');
	await expect(source).toContainText('type=' + chosen);
	const href = await page
		.getByRole('link', { name: 'Open in the playground' })
		.getAttribute('href');
	expect(
		Buffer.from(new URL(href!, page.url()).searchParams.get('code')!, 'base64url').toString()
	).toContain('type=' + chosen);
	await page.locator('.pane-bar').getByRole('button', { name: 'Reset' }).click();
	await expect(source).not.toContainText('type=' + chosen);
});

for (const path of ['/examples', '/templates']) {
	test(
		path + ' previews browse the filtered set and keep source, drawing and playground in sync',
		async ({ page }) => {
			await page.goto(path);
			const filter = page.locator('.filters select');
			await filter.selectOption({ index: 1 });
			const samples = page.locator('.sample');
			const count = await samples.count();
			expect(count).toBeGreaterThan(1);
			const opener = samples.first().getByRole('button', { name: /^Look closer/ });
			const firstHref = await samples.first().locator('a.open').getAttribute('href');
			const lastHref = await samples.last().locator('a.open').getAttribute('href');
			await opener.click();
			const dialog = page.getByRole('dialog');
			await expect(dialog.locator('.large svg')).toBeVisible();
			const open = dialog.getByRole('link', { name: 'Open in the playground' });
			await expect(open).toHaveAttribute('href', firstHref!);
			await page.keyboard.press('ArrowLeft');
			await expect(open).toHaveAttribute('href', lastHref!);
			await dialog.getByRole('button', { name: 'Show the source' }).click();
			const code = new URL(lastHref!, page.url()).searchParams.get('code')!;
			await expect(dialog.getByRole('textbox')).toHaveValue(
				Buffer.from(code, 'base64url').toString()
			);
			await expect(dialog.locator('.gutter-line').first()).toHaveText('1');
			await dialog.getByRole('button', { name: 'Next' }).click();
			await expect(open).toHaveAttribute('href', firstHref!);
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await expect(opener).toBeFocused();
			await expect(samples).toHaveCount(count);
		}
	);
}

test('the header, the phone menu and the footer lead to every section', async ({ page }) => {
	const sections = [
		'Playground',
		'Docs',
		'Packages',
		'Parts',
		'Labs',
		'Examples',
		'Showcase',
		'Tools'
	];
	await page.setViewportSize({ width: 1440, height: 960 });
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Primary' });
	await expect(nav.getByRole('link')).toHaveText(sections);
	const footer = page.getByRole('contentinfo');
	for (const { slug, name } of PACKAGES)
		await expect(footer.getByRole('link', { name, exact: true })).toHaveAttribute(
			'href',
			'/packages/' + slug
		);
	await page.setViewportSize({ width: 390, height: 844 });
	await expect(nav).toBeHidden();
	const menu = page.getByRole('button', { name: 'Menu', exact: true });
	await menu.click();
	await expect(nav).toBeInViewport();
	await page.keyboard.press('Escape');
	await expect(nav).toBeHidden();
	await menu.click();
	await nav.getByRole('link', { name: 'Tools' }).click();
	await expect(page).toHaveURL(/\/tools$/);
	await expect(nav).toBeHidden();
});

test('the KiCad and SPICE guides carry a whole project and follow a net into its files', async ({
	page
}) => {
	for (const [topic, arrives, made] of [
		['kicad', 'board.kicad_sch', 'diagram.net'],
		['spice', 'input.cir', 'diagram.cir']
	] as const) {
		await page.goto(`/docs/${topic}/latest/getting-started`);
		const files = page.getByRole('group', { name: 'Cargo project' });
		await expect(files.getByRole('button', { name: arrives })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(page.getByRole('region', { name: arrives })).toBeVisible();
		await files.getByRole('button', { name: made }).click();
		await expect(page.getByRole('textbox', { name: made })).toBeVisible();
		await expect(page.locator('[data-cable-text="left"] .net-on').first()).toBeVisible();
		/* The guide has a drawing of its own, whose link opens that one. */
		await expect(
			page.locator('.after').getByRole('link', { name: 'Open in the playground' })
		).toHaveAttribute('href', new RegExp(`\\?${topic}=`));
		await page.getByRole('combobox', { name: 'Circuit' }).selectOption('divider');
		await expect(files.getByRole('button', { name: arrives })).toHaveCount(0);
	}
});

test('the API reference link of a guide opens the reference', async ({ page }) => {
	const first = page.locator('#pkg-api section').first().locator('.listing').first();
	for (const [guide, link] of [
		['/docs/rust/latest/getting-started', 'API reference'],
		['/docs/json/latest/getting-started', 'API reference'],
		['/fr/docs/mcp/latest/setup', 'Référence API']
	] as const) {
		await page.goto(guide);
		await page.locator('main').getByRole('link', { name: link, exact: true }).click();
		await expect(page, guide).toHaveURL(/#pkg-api$/);
		await expect(first, guide).toBeInViewport();
	}
	/* The address works on its own too, and a visit without it starts folded. */
	await page.goto('/packages/spice#pkg-api');
	await expect(first).toBeInViewport();
	await page.goto('/packages/circuitikz');
	await expect(first).toBeHidden();
});
