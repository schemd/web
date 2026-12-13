import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test.beforeEach(async ({ page }) => {
	// Exercise the same privacy opt-out a visitor can use. Batch navigation across
	// these routes should not spend the shared test server's telemetry quota.
	await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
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

test('inspect a pipeline, round-trip JSON and invalidate results after edits', async ({ page }) => {
	await page.goto('/packages/pipeline');
	const stages = page.getByRole('group', { name: 'Pipeline stages' });
	const image = page.getByRole('img', { name: 'Compiled drawing' });
	await expect(image).toBeVisible();
	expect(await image.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
	await page.getByRole('button', { name: 'View SVG' }).click();
	await expect(page.locator('.result pre')).toContainText('--schematic-color-amber');
	await stages.getByRole('button', { name: /JSON IR/ }).click();
	const json = JSON.parse(await page.locator('.result pre').innerText());
	expect(json.components).toHaveLength(4);
	await stages.getByRole('button', { name: /Layout/ }).click();
	await expect(page.locator('.result pre')).toContainText('resistor:');
	await page.getByLabel('Input format').selectOption('json');
	await expect(stages.getByRole('button', { name: /SVG/ })).toBeDisabled();
	const input = page.getByLabel('Pipeline source');
	await input.fill('{"components":');
	await page.getByRole('button', { name: 'Run pipeline' }).click();
	await expect(page.locator('.suite [role=alert]')).toContainText('JSON IR');
	await input.fill(
		JSON.stringify({ ...json, fence: { bounds: 'auto', title: 'Sheet Δ', labels: 'id' } })
	);
	await page.locator('#direction').selectOption('keep');
	await page.getByRole('button', { name: 'Run pipeline' }).click();
	await expect(image).toBeVisible();
	const link = new URL(
		(await page.getByRole('link', { name: 'Open in playground' }).getAttribute('href'))!,
		page.url()
	);
	expect(link.searchParams.get('t')).toBe('Sheet Δ');
	expect(link.searchParams.get('l')).toBe('id');
	await input.fill('{}');
	await expect(image).toHaveCount(0);
});

test('MCP resolves transitive peers and incompatible pins block commands', async ({ page }) => {
	await page.goto('/packages/compatibility?pkg=mcp');
	const command = page.locator('.suite .terminal').first();
	await expect(command).toContainText('@schemd/layout@');
	await expect(command).toContainText('@schemd/json@');
	await page.getByLabel('@schemd/core version').selectOption('1.0.2');
	await expect(page.getByText('Version conflict')).toBeVisible();
	await expect(page.locator('.suite')).not.toContainText('npm install');
	await page.getByRole('button', { name: /Use @schemd\/core@/ }).click();
	await page.getByRole('button', { name: 'pnpm', exact: true }).click();
	await expect(command).toContainText('pnpm add --save-exact');
	await page.getByRole('checkbox', { name: '@schemd/mcp' }).uncheck();
	await expect(command).not.toContainText('@schemd/json');
	await page.getByRole('checkbox', { name: '@schemd/layout' }).check();
	await page.getByRole('link', { name: 'Link to selection' }).click();
	await expect(page).toHaveURL(/compatibility\?core=[\d.]+&layout=/);
	await page.reload();
	await expect(command).toContainText('@schemd/layout');
	await expect(command).not.toContainText('@schemd/mcp');
});

test('release ranges and package links preserve version context', async ({ page }) => {
	await page.goto('/packages/releases?pkg=core&to=1.6.1');
	await page.getByRole('combobox', { name: 'From', exact: true }).selectOption('1.3.0');
	await expect(page.locator('.suite')).toContainText('SVG output changed in 1.3.1');
	await page.locator('.suite nav a').filter({ hasText: 'json' }).click();
	await expect(page.locator('.suite')).toContainText('Convert structured JSON');
	await page.getByRole('link', { name: 'Check versions' }).click();
	await expect(page.locator('.suite .terminal').first()).toContainText('@schemd/json@');
	await page.setViewportSize({ width: 360, height: 790 });
	for (const route of ['pipeline', 'releases', 'compatibility']) {
		await page.goto('/es/packages/' + route);
		await expect(page.locator('.suite h1')).toHaveText(/Flujo|Versiones|Compatibilidad/);
		expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
	}
});

test('package tools carry the selected package without duplicate links', async ({ page }) => {
	await page.goto('/packages/json');
	await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
	await expect(page.getByLabel('Input format')).toHaveValue('json');
	await page
		.getByRole('navigation', { name: 'Package tools' })
		.getByRole('link', { name: 'Releases' })
		.click();
	await expect(page).toHaveURL(/releases\?pkg=json/);
	await page.goto('/packages/compatibility?core=9.9.9');
	await expect(page.locator('.suite')).toContainText('No published version matches');
	await expect(page.locator('.suite .terminal')).toHaveCount(0);
});
