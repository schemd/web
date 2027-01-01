import { expect, test } from '@playwright/test';
import { failOnClientErrors, withoutTelemetry } from './support';

test.beforeEach(({ page }) => withoutTelemetry(page));

for (const locale of ['en', 'es']) {
	test(`1.3.1 ${locale} docs explain polarity fixes on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.3.1/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.3/overview`);
		await page.goto(`${prefix}/docs/1.3.1/overview#patch-1-3-1`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.3/overview#patch-1-3-1$`));
		await expect(page.locator('h1')).toContainText('1.3.1');
		await expect(page.locator('#patch-1-3-1')).toContainText('1.3.1');
		await expect(
			page.locator('select[aria-label]').filter({ has: page.locator('option[value="1.3"]') })
		).toHaveValue('1.3');
		const article = page.locator('main article');
		await expect(article).toContainText('in = negative');
		await expect(article).toContainText('out = positive');
		await page.goto(`${prefix}/docs/1.3.1/component-reference`);
		await expect(page.locator('#electrical')).toBeVisible();
		await expect(page.locator('main article')).toContainText('SPICE');
	});

	test(`1.4.0 ${locale} docs explain measured sheets and draft placement on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.4.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.4/overview`);
		await page.goto(`${prefix}/docs/1.4.0/overview`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.4/overview$`));
		await expect(page.locator('h1')).toContainText('1.4');
		await expect(
			page.locator('select[aria-label]').filter({ has: page.locator('option[value="1.4"]') })
		).toHaveValue('1.4');
	});

	test(`1.5.0 ${locale} docs explain label control and expanded math on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.5.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.5/overview`);
		await page.goto(`${prefix}/docs/1.5.0/overview`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.5/overview$`));
		await expect(page.locator('h1')).toContainText('1.5');
		await expect(
			page.locator('select[aria-label]').filter({ has: page.locator('option[value="1.5"]') })
		).toHaveValue('1.5');
	});

	test(`1.5.1 ${locale} docs record speedups and tarball compaction on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.5.1/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.5/overview`);
		await page.goto(`${prefix}/docs/1.5.1/overview#patch-1-5-1`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.5/overview#patch-1-5-1$`));
		await expect(page.locator('h1')).toContainText('1.5.1');
		await expect(page.locator('#patch-1-5-1')).toContainText('1.5.1');
	});

	test(`1.6.0 ${locale} docs expose machine subpaths on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.6.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.6/overview`);
		await page.goto(`${prefix}/docs/1.6.0/overview#machine-subpaths`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.6/overview#machine-subpaths$`));
		await expect(page.locator('h1')).toContainText('1.6');
		await expect(page.locator('#machine-subpaths')).toContainText(
			locale === 'es' ? '1.6: gramática opcional' : '1.6: opt-in grammar'
		);
		await expect(page.locator('main article')).toContainText('@schemd/core/grammar');
		await page.goto(`${prefix}/docs/1.6/machine-interfaces`);
		await expect(page.locator('#grammar-subpath')).toBeVisible();
		await expect(page.locator('#diagnostics-subpath')).toBeVisible();
		await expect(page.locator('#format-subpath')).toBeVisible();
	});

	test(`1.6.1 ${locale} docs record speedups and smaller bundles on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'es' ? '/es' : '';
		const alias = await request.get(`${prefix}/docs/1.6.1/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.6/overview`);
		await page.goto(`${prefix}/docs/1.6.1/overview#patch-1-6-1`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.6/overview#patch-1-6-1$`));
		await expect(page.locator('h1')).toContainText('1.6.1');
		await expect(page.locator('#patch-1-6-1')).toContainText('1.6.1');
	});
}

for (const locale of ['en', 'es', 'de', 'fr'] as const) {
	test(`1.12.0 ${locale} docs cover updated symbols, transistor enclosures and Rust 0.5`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.12.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.12/overview`);
		await page.goto(`${prefix}/docs/1.12.0/overview#symbols-1-12`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.12/overview#symbols-1-12$`));
		await expect(page.locator('h1')).toContainText('1.12.0');
		const note = page.locator('details:has(#symbols-1-12)');
		await expect(note.locator('a[href*="/download/v1.12.0/schemd-contract.json"]')).toHaveCount(2);
		await note.locator(`a[href="${prefix}/docs/rust/0.5/differences#upgrade"]`).click();
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/rust/0\\.5/differences#upgrade$`));
	});

	test(`1.11.0 ${locale} docs describe test points and draw wires to their centre`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.11.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.11/overview`);
		await page.goto(`${prefix}/docs/1.11.0/overview#test-points`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.11/overview#test-points$`));
		await expect(page.locator('h1')).toContainText('1.11.1');
		const patch = page.locator('details:has(#patch-1-11-1)');
		await expect(patch.locator('a[href*="/download/v1.11.1/schemd-contract.json"]')).toHaveCount(2);
		const note = page.locator('details:has(#test-points)');
		await expect(note.locator('a[href*="/download/v1.11.0/schemd-contract.json"]')).toHaveCount(2);
		await note.locator(`a[href="${prefix}/docs/rust/0.4/differences#upgrade"]`).click();
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/rust/0\\.4/differences#upgrade$`));
		await page.goto(`${prefix}/docs/1.11/integrations`);
		/* The gate, the test point at (590, 130) and the output are on one line, with no detour. */
		const wires = page.locator('.schematic-svg:has-text("TPD") .schematic-trace');
		const paths = await wires.evaluateAll((all) => all.map((wire) => wire.getAttribute('d')));
		expect(paths.join(' ')).toMatch(/H 590(?: |$)/);
		expect(paths.join(' ')).toContain('M 590 130 H');
	});

	test(`1.10.0 ${locale} docs draw voltage and current references and link the contract`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.10.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.10/overview`);
		await page.goto(`${prefix}/docs/1.10.0/overview#voltage-and-current`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.10/overview#voltage-and-current$`));
		await expect(page.locator('h1')).toContainText('1.10.1');
		const note = page.locator('details:has(#voltage-and-current)');
		const contract =
			'https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json';
		await expect(note.locator(`a[href="${contract}"]`)).toBeVisible();
		await expect(note.locator('.schematic-annotation')).toHaveCount(2);
		const patch = page.locator('details:has(#patch-1-10-1)');
		await expect(patch.locator('a[href*="/download/v1.10.1/schemd-contract.json"]')).toHaveCount(2);
		await expect(patch.locator(`a[href="${prefix}/docs/rust/0.3/getting-started"]`)).toHaveCount(1);
		await note.locator(`a[href="${prefix}/docs/1.10/references"]`).click();
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.10/references$`));
		await expect(
			page.locator('.schematic-annotation:has(.schematic-annotation--voltage)').first()
		).toBeVisible();
		await expect(
			page.locator('.schematic-annotation:has(.schematic-annotation--current)').first()
		).toBeVisible();
	});

	test(`1.9.0 ${locale} docs cover IEC fixed inductors, four-terminal transformer and v1.9.0 contract`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.9.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.9/overview`);
		await page.goto(`${prefix}/docs/1.9.0/overview#inductors-and-transformer`);
		await expect(page).toHaveURL(
			new RegExp(`${prefix}/docs/1\\.9/overview#inductors-and-transformer$`)
		);
		await expect(page.locator('h1')).toContainText('1.9.0');
		await expect(page.locator('#inductors-and-transformer')).toBeVisible();
		const contract = 'https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json';
		const section = page.locator('details:has(#inductors-and-transformer) ul').first();
		await expect(section.locator(`a[href="${contract}"]`)).toBeVisible();
		await expect(section.locator(`a[href="${contract}.sha256"]`)).toBeVisible();
		await expect(section).toContainText('primary-in');
		await expect(section).toContainText('valuesByType');
	});

	test(`1.8.0 ${locale} docs explain deferred rendering and retain the section link`, async ({
		page
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		await page.goto(`${prefix}/docs/1.8.0/overview`);
		await expect(page.locator('h1')).toContainText('1.8.2');
		await page
			.locator('a[href="' + prefix + '/docs/1.8/output-modes#without-svg"]')
			.first()
			.click();
		await expect(page).toHaveURL(/output-modes#without-svg$/);
		await expect(page.locator('#without-svg + p')).toContainText('render: false');
		await expect(
			page.locator('#without-svg ~ p').filter({ hasText: 'metrics.svgBytes' })
		).toBeVisible();
	});

	test(`1.8.1 ${locale} docs record portable release contracts and package compaction on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.8.1/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.8/overview`);
		await page.goto(`${prefix}/docs/1.8.1/overview#patch-1-8-1`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.8/overview#patch-1-8-1$`));
		await expect(page.locator('h1')).toContainText('1.8.2');
		await expect(page.locator('#patch-1-8-1')).toContainText('1.8.1');
		const contract = 'https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json';
		const intro = page.locator('#patch-1-8-1 + p');
		await expect(intro.locator('a')).toHaveCount(2);
		await expect(intro.locator('a').first()).toHaveAttribute('href', contract);
		await expect(intro.locator('a').last()).toHaveAttribute('href', contract + '.sha256');
		await expect(intro).toContainText(/277.*220/);
		const limits = page.locator('#patch-1-8-1 + p + ul li');
		await expect(limits.filter({ hasText: 'SCHEMATIC_FENCE_SCHEMA' })).toContainText('512');
		await expect(limits.filter({ hasText: 'buildSchemdJsonSchema()' })).toContainText('256');
	});

	test(`1.8.2 ${locale} docs record parsing, spatial-query and layout optimizations on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.8.2/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.8/overview`);
		await page.goto(`${prefix}/docs/1.8.2/overview#patch-1-8-2`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.8/overview#patch-1-8-2$`));
		await expect(page.locator('h1')).toContainText('1.8.2');
		await expect(page.locator('#patch-1-8-2')).toContainText('1.8.2');
	});

	test(`1.7.0 ${locale} docs expose IEC 60617 standards and CSP standalone output on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.7.0/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.7/overview`);
		await page.goto(`${prefix}/docs/1.7.0/overview#iec-and-csp`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.7/overview#iec-and-csp$`));
		await expect(page.locator('h1')).toContainText('1.7.1');
		await expect(page.locator('#iec-and-csp')).toBeVisible();
		await expect(page.locator('main article')).toContainText('IEC 60617');
		await expect(page.locator('main article')).toContainText('standard="iec"');
		await page.goto(`${prefix}/docs/1.7/output-modes#standalone-csp`);
		await expect(page.locator('#standalone-csp')).toBeVisible();
		await expect(page.locator('main article')).toContainText('standalone');
	});

	test(`1.7.1 ${locale} docs record leaner A* routing and smaller compiler bundles on the canonical minor line`, async ({
		page,
		request
	}) => {
		failOnClientErrors(page);
		const prefix = locale === 'en' ? '' : `/${locale}`;
		const alias = await request.get(`${prefix}/docs/1.7.1/overview`, { maxRedirects: 0 });
		expect(alias.status()).toBe(308);
		expect(alias.headers()['location']).toBe(`${prefix}/docs/1.7/overview`);
		await page.goto(`${prefix}/docs/1.7.1/overview#patch-1-7-1`);
		await expect(page).toHaveURL(new RegExp(`${prefix}/docs/1\\.7/overview#patch-1-7-1$`));
		await expect(page.locator('h1')).toContainText('1.7.1');
		await expect(page.locator('#patch-1-7-1')).toContainText('1.7.1');
	});
}

test('the version menu opens the same page in an older release', async ({ page }) => {
	await page.goto('/docs/latest/overview');
	const version = page.getByRole('combobox', { name: 'Documentation version' });
	await version.selectOption('0.8');
	await expect(page).toHaveURL(/\/docs\/0\.8\/overview$/);
	await expect(version).toHaveValue('0.8');
	await expect(page.locator('h1')).toContainText('0.8');
});
