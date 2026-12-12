import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => {
	failOnClientErrors(page);
});

test('the package directory follows the registry and distinguishes source previews', async ({
	page,
	request,
	context
}) => {
	const catalog = await (await request.get('/api/ecosystem')).json();
	const sitemap = await (await request.get('/sitemap.xml')).text();
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/packages');
	const list = page.locator('.catalog ul');
	await expect(list.getByRole('listitem')).toHaveCount(catalog.packages.length);
	for (const pkg of catalog.packages) {
		const item = list.getByRole('listitem').filter({ hasText: pkg.name });
		await expect(item.locator('.entry')).toHaveAttribute('href', '/packages/' + pkg.slug);
		expect(sitemap).toContain('/packages/' + pkg.slug + '</loc>');
		expect(sitemap).toContain('/es/packages/' + pkg.slug + '</loc>');
		if (!pkg.published) {
			await expect(item).toContainText('Preview');
			await expect(item.getByRole('button')).toHaveCount(0);
		}
	}
	await page.getByRole('button', { name: 'pnpm', exact: true }).click();
	await list.getByRole('button', { name: 'Copy pnpm add @schemd/json' }).click();
	expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pnpm add @schemd/json');
	await page
		.getByRole('navigation', { name: 'Package connections' })
		.getByRole('link', { name: 'json' })
		.click();
	await expect(page.getByRole('heading', { name: '@schemd/json' })).toBeVisible();
	await expect(page.locator('.setup code')).toContainText('pnpm add');
	expect((await request.get('/packages/missing')).status()).toBe(404);
});

test('each drawing deep-links to its worked source and MCP provides a usable client configuration', async ({
	page
}) => {
	for (const slug of ['core', 'layout', 'json', 'circuitikz']) {
		await page.goto('/packages/' + slug);
		await expect(page.locator('.drawing svg')).toBeVisible();
		const url = new URL(
			(await page.getByRole('link', { name: 'Open in playground' }).getAttribute('href'))!,
			page.url()
		);
		expect(url.searchParams.get('w')).toBe('auto');
		const source = Buffer.from(url.searchParams.get('code')!, 'base64url').toString();
		expect(source).toContain('resistor:R1');
		if (slug === 'layout') expect(source).toContain(' at (');
		if (slug === 'circuitikz') {
			expect(source).toContain('source:B1 at (80, 180)');
			expect(source).toContain('B1.negative -> R1.in');
		}
	}
	await page.goto('/packages/mcp');
	expect(JSON.parse((await page.locator('pre').textContent())!).mcpServers.schemd.args).toContain(
		'@schemd/mcp'
	);
});

test('package guides stay localized and within a narrow screen', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await page.goto('/es/packages');
	await expect(page.getByRole('heading', { name: 'Paquetes', exact: true })).toBeVisible();
	await page.locator('.entry[href="/es/packages/circuitikz"]').click();
	await expect(page.locator('.detail')).toContainText('Convierte un entorno');
	await expect(page.getByRole('link', { name: 'Abrir en el área de pruebas' })).toHaveAttribute(
		'href',
		/^\/es\/playground\//
	);
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
