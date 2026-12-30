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
	await expect(editor).toHaveValue(/"V1"/);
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
	await expect(page.locator('.draft-status')).toContainText('Saved in this browser');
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
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(schemd).toHaveValue(original);
});

test('unfinished JSON says where it stops, stays as typed and never reaches the source', async ({
	page
}) => {
	await page.goto('/playground/latest');
	const schemd = page.getByRole('textbox', { name: 'schemd source editor' });
	const original = await schemd.inputValue();
	await page.getByRole('radio', { name: 'JSON', exact: true }).click();
	const field = page.getByRole('textbox', { name: 'JSON source' });
	await expect(field).toHaveValue(/"components"/);
	const bad = '{\n  "components": [],\n}';
	await field.fill(bad);
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	await expect(page.locator('.json-studio .gutter-line.error')).toHaveText('3');
	await expect(page.locator('.preview-stage svg')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Apply to source' })).toBeDisabled();
	await page.getByRole('radio', { name: 'schemd', exact: true }).click();
	await expect(schemd).toHaveValue(original);
	await page.getByRole('radio', { name: 'JSON', exact: true }).click();
	await expect(field).toHaveValue(bad);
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
	await expect(
		page.getByRole('group', { name: 'Nets', exact: true }).locator('[data-net]')
	).toHaveCount(3);
	await field.fill('\\begin{circuitikz}');
	await expect(page.locator('.preview-stage svg')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Apply to source' })).toBeDisabled();
	await page.getByRole('radio', { name: 'schemd', exact: true }).click();
	await tex.click();
	await expect(field).toHaveValue('\\begin{circuitikz}');
	expect(new URL(page.url()).search).toBe('');
});

test('every listing is coloured, and numbered unless it is a shell command', async ({ page }) => {
	for (const path of [
		'/docs/1.11/overview',
		'/docs/1.11/framework-adapters',
		'/docs/1.11/grammar',
		'/docs/1.11/references',
		'/docs/rust/latest/kicad',
		'/docs/rust/latest/rendering',
		'/docs/json/latest/validation',
		'/docs/circuitikz/latest/getting-started',
		'/packages/json',
		'/packages/kicad',
		'/conformance',
		'/grammar'
	]) {
		await page.goto(path);
		const faults = await page.locator('pre[data-lang]').evaluateAll((blocks) =>
			blocks.flatMap((block) => {
				const text = block.textContent!;
				const rows = block.querySelectorAll('.row');
				const shell = block.getAttribute('data-lang') === 'shell';
				const number = getComputedStyle(rows[0]!, '::before').content;
				const problems = [
					rows.length !== text.split('\n').length && 'rows',
					!block.querySelector('[class^="tok-"]') && 'colours',
					shell === (number !== 'none') && 'numbers'
				].filter(Boolean);
				return problems.length ? [problems.join() + ': ' + text.slice(0, 60)] : [];
			})
		);
		expect(faults, path).toEqual([]);
		/* Nothing on the page shows code without passing through the highlighter. */
		await expect(page.locator('pre:not([data-lang]):not(.highlight)')).toHaveCount(0);
	}
	await page.goto('/packages/json');
	await expect(page.locator('pre[data-lang=shell]').first()).toContainText('npm install');
});

test('copying a listing leaves its numbers out, and the keyboard can scroll and leave it', async ({
	page
}) => {
	await page.goto('/docs/1.7/overview');
	const block = page.locator('.prose > pre.numbered').first();
	const copied = await block.evaluate((node) => {
		getSelection()!.selectAllChildren(node);
		return getSelection()!.toString();
	});
	expect(copied.trim()).toBe((await block.textContent())!.trim());
	await block.focus();
	await expect(block).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(block).not.toBeFocused();
});

test('listings arrive coloured from the server and follow the theme', async ({ page }) => {
	const response = await page.goto('/docs/1.7/overview');
	expect(await response!.text()).toContain('<span class="tok-color">import</span>');
	const listing = page.locator('pre[data-lang=ts]').first();
	const colours = () =>
		listing
			.locator('span[class^="tok-"]')
			.evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).color));
	const paper = await colours();
	expect(new Set(paper).size).toBeGreaterThanOrEqual(3);
	await page.getByRole('button', { name: 'Dark', exact: true }).click();
	await expect(page.locator('html')).toHaveAttribute('data-blueprint', 'negative');
	expect((await colours())[0]).not.toEqual(paper[0]);
});
