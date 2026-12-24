import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 800 } });

const pane = 'Source of the drawing in view';

test('scrolling the article keeps the source and playground link on the drawing in view', async ({
	page
}) => {
	await page.goto('/docs/1.6/math-labels');
	const source = page.getByRole('complementary', { name: pane });
	const title = source.getByRole('heading');
	for (const [name, declaration] of [
		['A custom gate that carries its matrix', 'qgate:UH'],
		['Selective visibility and side anchors', 'capacitor:CL1'],
		['Math that stays upright', 'source:V9']
	] as const) {
		/* Jump straight to it, as when paging or dragging the scrollbar. */
		await page
			.locator('.prose figure.doc-example')
			.filter({ hasText: name })
			.evaluate((figure) => figure.scrollIntoView({ block: 'center' }));
		await expect(title).toHaveText(name);
		await expect(source.getByRole('textbox')).toHaveValue(new RegExp(declaration));
		const href = await source
			.getByRole('link', { name: 'Open in the playground' })
			.getAttribute('href');
		const params = new URL(href!, page.url()).searchParams;
		expect(params.get('t')).toBe(name);
		expect(Buffer.from(params.get('code')!, 'base64url').toString('utf8')).toContain(declaration);
		await expect(title).toBeInViewport();
	}
});

test('an edit beside the article redraws the figure in the text, and Reset brings it back', async ({
	page
}) => {
	await page.goto('/docs/1.6/math-labels');
	const source = page.getByRole('complementary', { name: pane });
	const field = source.getByRole('textbox');
	const before = await field.inputValue();
	await field.fill(before + '\nresistor:R77 "1 k\\Omega" at (80, 60) #amber');
	await expect(page.locator('.prose [data-node-id="R77"]')).toBeAttached();
	await field.fill('not a circuit');
	await expect(source.getByRole('status')).toContainText('Line 1');
	await source.getByRole('button', { name: 'Reset' }).click();
	await expect(field).toHaveValue(before);
	await expect(page.locator('.prose [data-node-id="R77"]')).toHaveCount(0);
});

test('a deep link keeps the drawing before it and marks its section', async ({ page }) => {
	await page.goto('/docs/1.6/math-labels#label-control');
	await expect(
		page
			.getByRole('navigation', { name: 'Documentation' })
			.getByRole('link', { name: /Control visibility and placement/ })
	).toHaveAttribute('aria-current', /./);
	await expect(page.getByRole('complementary', { name: pane }).getByRole('heading')).toHaveText(
		'Selective visibility and side anchors'
	);
});

test('on a phone the contents open from the top and lead to a section', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 740 });
	await page.goto('/docs/1.6/math-labels');
	const contents = page.locator('.contents summary').first();
	await contents.click();
	await page.getByRole('link', { name: 'Grammar', exact: true }).first().click();
	await expect(page).toHaveURL(/\/docs\/1\.6\/grammar$/);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
