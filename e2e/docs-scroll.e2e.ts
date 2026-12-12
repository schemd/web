import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 800 } });

test('scrolling the article keeps the visible diagram, source and playground link in sync', async ({
	page
}) => {
	await page.goto('/docs/1.6/math-labels');
	const rail = page.getByRole('complementary', { name: 'Compiled example for the active section' });
	const caption = rail.locator('figcaption.rail-caption');
	await expect(caption).toHaveText('Math that stays upright');
	for (const [section, title, declaration] of [
		['quantum', 'A custom gate that carries its matrix', 'qgate:UH'],
		['label-control', 'Selective visibility and side anchors', 'capacitor:CL1'],
		['scripts', 'Math that stays upright', 'source:V9']
	]) {
		// Jump directly into the body, as when paging or dragging the scrollbar.
		await page
			.locator('h2#' + section)
			.evaluate((heading) => window.scrollBy(0, heading.getBoundingClientRect().top + 50));
		await expect(caption).toHaveText(title);
		await expect(page.locator('.section-tree a.active')).toHaveAttribute('href', '#' + section);
		await expect(rail.locator('.rail-src')).toContainText(declaration);
		const href = await rail.getByRole('link', { name: 'Open in playground' }).getAttribute('href');
		const params = new URL(href!, page.url()).searchParams;
		expect(params.get('t')).toBe(title);
		const code = params.get('code');
		expect(Buffer.from(code!, 'base64url').toString('utf8')).toContain(declaration);
		await expect(rail.locator('.rail-figure')).toBeInViewport();
	}
});

test('a deep link and a section without a diagram use the nearest preceding example', async ({
	page
}) => {
	await page.goto('/docs/1.6/overview#patch-1-6-1');
	await expect(page.locator('.section-tree a.active')).toHaveAttribute('href', '#patch-1-6-1');
	await expect(page.locator('.rail-caption')).toHaveText('Audited Sallen-Key low-pass stage');
});

test('collapsing contents keeps the article and example side by side', async ({ page }) => {
	await page.goto('/docs/1.6/math-labels');
	await page.getByRole('button', { name: 'Hide contents' }).click();
	const article = await page.locator('.doc-article').boundingBox();
	const rail = await page.locator('.doc-rail').boundingBox();
	expect(article!.width).toBeGreaterThan(400);
	expect(rail!.x).toBeGreaterThanOrEqual(article!.x + article!.width - 1);
});

test('on a short mobile viewport the example sheet follows a section link', async ({ page }) => {
	await page.setViewportSize({ width: 740, height: 390 });
	await page.goto('/docs/1.6/math-labels#label-control');
	await page.getByRole('button', { name: 'Show compiled example' }).click();
	await expect(page.locator('.rail-caption')).toBeInViewport();
	await expect(page.locator('.rail-caption')).toHaveText('Selective visibility and side anchors');
});
