import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => failOnClientErrors(page));

test('gallery search narrows the catalogue and keeps docs separate from the drawing', async ({
	page
}) => {
	await page.goto('/examples');
	const search = page.getByRole('searchbox', { name: 'Search diagrams' });
	const sample = page.locator('.sample').first();
	const title = await sample.getByRole('heading').innerText();
	await search.fill('not-an-existing-example-123');
	await page.getByRole('button', { name: 'Reset filters' }).click();
	await expect(search).toHaveValue('');
	await search.fill(title);
	await expect(sample.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', /\/docs\//);
	await expect(sample.getByRole('link', { name: 'Open ' + title })).toHaveAttribute(
		'href',
		/\/playground\//
	);
	await sample.locator('.drawing').evaluate((e) => e.scrollIntoView({ block: 'center' }));
	const box = await sample.locator('.drawing').boundingBox();
	await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await expect(page).toHaveURL(/\/playground\/.*code=/);
});

test('reading mode gives the article the full page and restores the preview', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/docs/latest/overview');
	const mode = page.getByRole('button', { name: 'Reading mode' });
	const slider = page.getByRole('slider', { name: 'Preview width' });
	await slider.press('ArrowRight');
	const width = await slider.inputValue();
	await mode.click();
	await expect(page.locator('.doc-rail')).toBeHidden();
	await mode.click();
	await expect(page.locator('.doc-rail')).toBeVisible();
	await expect(slider).toHaveValue(width);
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
	await page.getByRole('checkbox', { name: 'Sync scrolling' }).uncheck();
	await scroll(b, 0);
	await expect(b).toHaveJSProperty('scrollTop', 0);
	await expect(a).toHaveJSProperty('scrollTop', 5);
});
