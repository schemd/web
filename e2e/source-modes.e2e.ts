import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	page.on('pageerror', (error) => {
		throw error;
	});
	page.on('console', (message) => {
		if (message.type() !== 'error') return;
		throw new Error(message.text());
	});
	await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
});

test('JSON is a view until it is edited, and its draft is applied on request', async ({ page }) => {
	await page.goto('/playground/latest');
	const mode = (name: string) => page.getByRole('radio', { name, exact: true });
	const schemd = page.getByRole('textbox', { name: 'schemd source editor' });
	const original = await schemd.inputValue();
	const drafts = page.getByRole('region', { name: 'Draft' });
	const apply = page.getByRole('button', { name: 'Apply to source' });
	await mode('JSON').click();
	const editor = page.getByRole('textbox', { name: 'JSON source' });
	await expect(editor).toHaveValue(/"components"/);
	await expect(editor).toHaveValue(/"VIN"/);
	await expect(page.locator('.json-state')).toContainText('Read from your source');
	await expect(drafts).toHaveCount(0);
	expect(await editor.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
	const draft = JSON.stringify({
		fence: { title: 'Ω stage', bounds: { width: 640, height: 350 }, standard: 'iec', labels: 'id' },
		components: [{ kind: 'resistor', id: 'R7', label: '2k', color: '#amber' }],
		connections: []
	});
	await editor.fill(draft);
	await expect(apply).toBeEnabled();
	await expect(apply).toBeInViewport();
	await expect(drafts).toContainText('Applying it changes: Connections, Parts');
	/* The middle of a part can be bare paper; the page picks the part around the point. */
	await page.locator('.preview-stage [data-node-id="R7"]').click({ force: true });
	await expect(page.locator('.preview-stage [data-node-id="R7"].is-selected')).toHaveCount(1);
	await mode('schemd').click();
	await expect(schemd).toHaveValue(original);
	await mode('JSON').click();
	await expect(editor).toHaveValue(draft);
	await editor.fill(draft.replace('resistor', 'imaginary'));
	await expect(editor).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('.json-state')).toContainText('/components/0/kind');
	await expect(page.locator('.preview-stage svg')).toHaveCount(0);
	await expect(apply).toBeDisabled();
	await editor.fill(draft);
	await page.getByRole('button', { name: 'Format JSON' }).click();
	const formatted = JSON.stringify(JSON.parse(draft), null, 2);
	await expect(editor).toHaveValue(formatted);
	await expect(page.locator('.draft-status')).toHaveText('Saved in this browser');
	await page.reload();
	await expect(editor).toHaveValue(formatted);
	await apply.click();
	await expect(schemd).toHaveValue(/resistor:R7/);
	await expect(page.locator('.preview-stage svg > title')).toHaveText('Ω stage');
	await page.locator('#sheet-toggle').click();
	const sheet = page.locator('#parts-panel');
	await expect(sheet.getByLabel('Width', { exact: true })).toHaveValue('640');
	await expect(sheet.getByLabel('Height', { exact: true })).toHaveValue('350');
	await expect(sheet.getByRole('combobox', { name: 'Labels' })).toHaveValue('id');
	await expect(sheet.getByRole('combobox', { name: 'Standard' })).toHaveValue('iec');
	expect(new URL(page.url()).search).toBe('');
	await page.getByRole('button', { name: 'Undo workspace edit' }).click();
	await expect(schemd).toHaveValue(original);
});

test('the JSON package hands off the edited input, including unfinished JSON', async ({ page }) => {
	await page.goto('/packages/json');
	await page.getByRole('button', { name: 'IEC fence IR' }).click();
	const field = page.getByLabel('JSON source', { exact: true });
	await expect(field).toHaveValue(/IEC RC stage/);
	await expect(page.locator('#pkg-sandbox .drawing svg')).toBeVisible();
	await field.fill('{\n  "components": [\n}');
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	const bad = '{\n  "components": [],\n}';
	await field.fill(bad);
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('#pkg-sandbox .drawing svg')).toHaveCount(0);
	await page.getByRole('link', { name: 'Edit JSON in playground' }).click();
	await expect(field).toHaveValue(bad);
	await expect(page.locator('.json-studio .gutter-line.error')).toHaveText('3');
	await expect(page.locator('.preview-stage svg')).toHaveCount(0);
});

test('TeX draft survives mode changes and invalid input clears the old drawing', async ({
	page
}) => {
	await page.goto('/playground/latest');
	const tex = page.getByRole('radio', { name: 'CircuiTikZ', exact: true });
	await tex.click();
	const field = page.getByLabel('CircuiTikZ LaTeX source');
	await expect(page.locator('.ctkz-studio [data-language=tex] .gutter-line').first()).toHaveText(
		'1'
	);
	await expect(page.locator('.ctkz-studio [data-language=tex] .highlight')).toContainText('\\draw');
	await page.getByRole('tab', { name: /Nets \(3\)/ }).click();
	await expect(page.locator('.net-list')).toContainText('R1.');
	await field.fill('\\begin{circuitikz}');
	await expect(page.locator('.preview-stage svg')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Apply to source' })).toBeDisabled();
	await page.getByRole('radio', { name: 'schemd', exact: true }).click();
	await tex.click();
	await expect(field).toHaveValue('\\begin{circuitikz}');
	expect(new URL(page.url()).search).toBe('');
});

test('documentation source uses selectable numbered textareas with ordinary Tab navigation', async ({
	page
}) => {
	await page.goto('/docs/1.7/math-labels');
	const example = page.locator('.prose .code-example').first();
	const field = example.locator('textarea');
	await expect(field).toBeVisible();
	await expect(field).toHaveAttribute('readonly', '');
	await expect(example.locator('.gutter-line').first()).toHaveText('1');
	await expect(field).toHaveValue(/source:/);
	await field.focus();
	await page.keyboard.press('Tab');
	await expect(field).not.toBeFocused();
	await expect(page.locator('.prose pre.codeblock')).toHaveCount(0);
});

test('single-line schematic specimens stay selectable at phone width', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 780 });
	await page.goto('/');
	const section = page.getByRole('region', { name: 'What it draws' });
	const selector = section.getByRole('combobox');
	const editor = section.locator('figcaption .editor');
	const field = editor.locator('textarea');
	const count = await selector.getByRole('option').count();
	expect(count).toBeGreaterThan(0);
	for (let index = 0; index < count; index++) {
		await selector.selectOption({ index });
		await expect(field).toHaveAttribute('readonly', '');
		const excerpt = await field.inputValue();
		expect(excerpt.trim()).not.toBe('');
		const gutter = editor.locator('.gutter-line');
		await expect(gutter).toHaveCount(1);
		const line = Number(await gutter.innerText());
		await section.getByRole('button', { name: 'Full source' }).click();
		await expect(gutter.first()).toHaveText('1');
		expect((await field.inputValue()).split('\n')[line - 1]).toBe(excerpt);
		await section.getByRole('button', { name: 'Collapse source' }).click();
	}
	const menu = page.getByRole('button', { name: 'Menu', exact: true });
	await menu.click();
	const primary = page.getByRole('navigation', { name: 'Primary' });
	await expect(primary).toBeInViewport();
	await page.keyboard.press('Escape');
	await expect(primary).toBeHidden();
	await menu.click();
	await primary.getByRole('link', { name: 'Components' }).click();
	await expect(primary).toBeHidden();
	await page.getByRole('button', { name: 'Preview resistor', exact: true }).click();
	await expect(page.locator('.drawer-snippet textarea')).toHaveValue(/resistor:/);
	await expect(page.locator('.drawer-snippet .gutter-line').first()).toHaveText('1');
	expect(await page.locator('.drawer').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
		true
	);
});

test('script listings retain native colours and exact source across hydration, variants and themes', async ({
	page
}) => {
	const docs = '/docs/1.7/overview';
	const response = await page.goto(docs);
	expect(await response!.text()).toContain('<span class="tok-color">import</span>');
	const js = page.locator('#pkg-sandbox [data-language=js]');
	const ts = page.locator('[data-language=ts]').first();
	async function verify(listing: import('@playwright/test').Locator) {
		const field = listing.locator('textarea');
		await expect(field).toBeVisible();
		await expect(listing.locator('.gutter-line').first()).toHaveText('1');
		const ink = listing.locator('.highlight');
		await expect(ink.locator('.tok-color').first()).toBeVisible();
		expect(await ink.textContent()).toEqual(await field.inputValue());
		expect(await ink.locator('[style*="--shiki-"]').count()).toBe(0);
		const colours = await ink
			.locator('span[class^="tok-"]')
			.evaluateAll((nodes) => nodes.map((n) => getComputedStyle(n).color));
		expect(new Set(colours).size).toBeGreaterThanOrEqual(3);
		return colours[0];
	}
	await verify(ts);
	await page.goto('/packages/layout');
	const paper = await verify(js);
	await verify(ts);
	await page.getByRole('button', { name: 'IEC standard', exact: true }).click();
	await expect(js.locator('textarea')).toHaveValue(/IEC safety loop/);
	await verify(js);
	await page.locator('button:has(.mode-swatch)').click();
	await expect(page.locator('html')).toHaveAttribute('data-blueprint', 'negative');
	expect(await verify(js)).not.toEqual(paper);
});
