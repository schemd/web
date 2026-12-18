import { test, expect } from '@playwright/test';
import { failOnClientErrors } from './support';
test.beforeEach(async ({ page }) => {
	failOnClientErrors(page);
	await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
});
test('typeset reference and proof zoom together and highlight only changed sources', async ({
	page
}) => {
	await page.goto('/packages/circuitikz');
	const button = page.getByRole('button', { name: 'Compare drawings' });
	await button.click();
	const modal = page.getByRole('dialog', { name: 'Publication preview' });
	await expect(modal).toBeVisible();
	const images = modal.getByRole('img');
	await expect(images).toHaveCount(2);
	await expect(images.first()).toHaveAttribute('src', '/circuitikz/series.png');
	for (const image of await images.all())
		await expect
			.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth))
			.toBeGreaterThan(0);
	await modal.getByRole('button', { name: 'Zoom in' }).click();
	expect(
		await images.evaluateAll((els) => els.map((el) => (el as HTMLElement).style.width))
	).toEqual(['125%', '125%']);
	await images
		.first()
		.locator('..')
		.evaluate((el) => (el.scrollLeft = 40));
	await expect
		.poll(() =>
			images
				.last()
				.locator('..')
				.evaluate((el) => el.scrollLeft)
		)
		.toBeCloseTo(40, 0);
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'voltage RP' }).click();
	await expect(page.locator('.drawing .polarity-change')).toHaveCount(1);
	await expect(page.locator('.drawing .polarity-change')).toHaveAttribute('data-node-id', 'B1');
	await button.click();
	await expect(images.first()).toHaveAttribute('src', '/circuitikz/series-rp.png');
});
test('the local publication preview exports the actual styled drawing without editing the draft', async ({
	page
}) => {
	await page.goto('/playground/latest');
	const field = page.getByRole('textbox', { name: 'schemd source editor' });
	const draft = await field.inputValue();
	await page.getByRole('button', { name: 'Publication preview' }).click();
	const modal = page.getByRole('dialog', { name: 'Publication preview' });
	await modal.getByLabel('Drawing style').selectOption('monochrome');
	await modal.getByLabel('Width (px)').fill('900');
	await expect(modal).toContainText('900 ×');
	const download = page.waitForEvent('download');
	await modal.getByRole('button', { name: 'Download SVG' }).click();
	const svg = await (
		await import('node:fs/promises')
	).readFile(await (await download).path(), 'utf8');
	expect(svg).toContain('width="900"');
	expect(svg).toContain('color="#000"');
	expect(svg).not.toContain('<style');
	await page.keyboard.press('Escape');
	await expect(field).toHaveValue(draft);
	const wire = page.locator('.preview-stage [data-net-id]').first();
	await wire.focus();
	await expect(page.locator('.drawing-readout:visible')).toContainText('→');
	await wire.press('Enter');
	await expect(wire).toHaveClass(/probed/);
	await wire.press('Escape');
	await expect(wire).not.toHaveClass(/probed/);
	const pin = page.locator('.preview-stage [data-port-id]').first();
	await pin.focus();
	await expect(page.locator('.drawing-readout:visible')).toContainText(
		(await pin.getAttribute('data-port-id')) as string
	);
});
