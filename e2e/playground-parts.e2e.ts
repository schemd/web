import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => failOnClientErrors(page));

test('inspect pins independently of inserting consecutive parts', async ({ page }) => {
	await page.goto('/playground/latest');
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	await page.locator('#parts-toggle').click();
	const panel = page.locator('#parts-panel');
	const inspect = panel.getByRole('button', { name: 'resistor', exact: true });
	const before = await inspect.boundingBox();
	await inspect.click();
	await expect(inspect).toHaveAttribute('aria-expanded', 'true');
	await expect(panel.getByRole('link', { name: /Datasheet/ })).toHaveAttribute(
		'href',
		'/components/resistor'
	);
	await expect(panel.locator('.pins')).toBeVisible();
	expect((await inspect.boundingBox())?.y).toBe(before?.y);
	await inspect.click();
	for (const id of ['R3', 'R4']) {
		await panel.getByRole('button', { name: 'Insert resistor', exact: true }).click();
		await expect(page.locator('.preview-stage [data-node-id="' + id + '"]').first()).toBeVisible();
		await expect(page.locator('#compiler-diagnostic')).toHaveCount(0);
	}
});

test('part filters survive sheet edits and can be cleared from an empty result', async ({
	page
}) => {
	await page.goto('/playground/latest');
	await page.locator('#parts-toggle').click();
	const panel = page.locator('#parts-panel');
	const search = panel.getByRole('searchbox');
	const family = panel.getByRole('combobox', { name: 'Component family' });
	await family.selectOption('electrical');
	await search.fill('positive');
	await expect(panel.getByRole('button', { name: 'source', exact: true })).toBeVisible();
	await page.locator('#sheet-toggle').click();
	const width = panel.getByLabel('Width', { exact: true });
	const auto = panel.getByRole('switch', { name: 'Auto sheet' });
	await auto.click();
	await width.fill('900');
	await auto.click();
	await expect(width).toBeHidden();
	await expect(panel.locator('.measured')).toBeVisible();
	await auto.click();
	await expect(width).toHaveValue('900');
	await page.locator('#parts-toggle').click();
	await expect(search).toHaveValue('positive');
	await expect(family).toHaveValue('electrical');
	await search.fill('not-a-part');
	await panel.getByRole('button', { name: 'Reset filters' }).click();
	await expect(search).toHaveValue('');
	await expect(family).toHaveValue('');
});

test('parts and sheet settings are reachable on a phone', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/playground/latest');
	const panes = page.getByRole('navigation', { name: 'Workspace panes' });
	await panes.getByRole('button', { name: 'Inspect' }).click();
	const panel = page.locator('#parts-panel');
	await panel.getByRole('button', { name: 'Add part', exact: true }).click();
	await expect(panel.getByRole('searchbox')).toBeInViewport();
	await panel.getByRole('button', { name: 'Sheet', exact: true }).click();
	await expect(panel.getByLabel('Title', { exact: true })).toBeInViewport();
	await panes.getByRole('button', { name: 'Drawing' }).click();
	await expect(panel).toBeHidden();
});

test('the plus button inserts consecutive parts at the last caret and preserves the wires', async ({
	page
}) => {
	await page.goto('/playground/latest');
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	const field = page.getByRole('textbox', { name: 'schemd source editor' });
	const before = await field.inputValue();
	const offset = before.indexOf('\n\n') + 1;
	expect(offset).toBeGreaterThan(0);
	await field.focus();
	await field.evaluate((el: HTMLTextAreaElement, i) => el.setSelectionRange(i, i), offset);
	await page.locator('#parts-toggle').click();
	const panel = page.locator('#parts-panel');
	await panel.getByRole('searchbox').fill('resistor');
	const add = panel.getByRole('button', { name: 'Insert resistor', exact: true });
	await add.click();
	await expect(field).toBeFocused();
	const once = await field.inputValue();
	expect(once.slice(0, offset)).toBe(before.slice(0, offset));
	expect(once.slice(offset)).toMatch(/^resistor:R3 [^\n]+\nV1\.positive/);
	expect(await field.evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(
		once.indexOf('\n', offset)
	);
	await add.click();
	const twice = await field.inputValue();
	expect(twice.slice(offset)).toMatch(/^resistor:R3 [^\n]+\nresistor:R4 [^\n]+\nV1\.positive/);
	expect(twice.endsWith(before.slice(offset))).toBe(true);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(field).toHaveValue(once);
});
