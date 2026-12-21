import ports from '../src/lib/server/port-snapshot.json' with { type: 'json' };
const rust = ports.find((p) => p.language === 'Rust')!;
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
	await expect(list.locator('li[data-registry=npm]')).toHaveCount(catalog.packages.length);
	await expect(list.locator('li[data-registry=cargo]')).toContainText([
		'schemd-core',
		'schemd-spice',
		'schemd-kicad'
	]);
	for (const pkg of catalog.packages) {
		const item = list.locator('li[data-registry=npm]').filter({ hasText: pkg.name });
		const expectedHref = pkg.slug === 'core' ? '/' : '/packages/' + pkg.slug;
		await expect(item.locator('.entry')).toHaveAttribute('href', expectedHref);
		if (pkg.slug !== 'core') {
			expect(sitemap).toContain('/packages/' + pkg.slug + '</loc>');
			expect(sitemap).toContain('/es/packages/' + pkg.slug + '</loc>');
		}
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
	page,
	request
}) => {
	const coreRedirect = await request.get('/packages/core', { maxRedirects: 0 });
	expect(coreRedirect.status()).toBe(308);
	expect(coreRedirect.headers()['location']).toBe('/');
	const esCoreRedirect = await request.get('/es/packages/core', { maxRedirects: 0 });
	expect(esCoreRedirect.status()).toBe(308);
	expect(esCoreRedirect.headers()['location']).toBe('/es');
	for (const slug of ['layout', 'json', 'circuitikz']) {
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
	expect(
		JSON.parse((await page.locator('.demo pre').textContent())!).mcpServers.schemd.args
	).toContain('@schemd/mcp');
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
	const jsonLink = page.getByRole('link', { name: 'Edit JSON in playground' });
	const encoded = new URL((await jsonLink.getAttribute('href'))!, page.url()).searchParams.get(
		'json'
	)!;
	expect(JSON.parse(Buffer.from(encoded, 'base64url').toString())).toEqual(json);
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
	await expect(page.locator('.suite')).toContainText('JSON conversion');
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
	await expect(page.locator('.suite .grid .terminal')).toHaveCount(0);
	await expect(page.locator('.suite .terminal')).toContainText(
		'cargo add schemd-core@=' + rust.version
	);
});

test('ecosystem switcher, stack composer, datasheet variants, MCP capabilities and CSP embed work end-to-end', async ({
	page,
	request
}) => {
	await page.goto('/');
	await expect(
		page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Packages' })
	).toHaveCount(0);
	const switcher = page.getByRole('button', { name: 'Switch @schemd package' });
	await expect(switcher).toBeVisible();
	await switcher.click();
	const menu = page.getByRole('region', { name: '@schemd packages' });
	await expect(menu).toBeVisible();
	await menu.getByRole('link', { name: /@schemd\/layout/ }).click();
	await expect(page).toHaveURL(/\/packages\/layout$/);
	await expect(page.getByRole('heading', { name: '@schemd/layout' })).toBeVisible();

	await page.getByRole('button', { name: 'IEC standard', exact: true }).click();
	const iecLink = new URL(
		(await page.getByRole('link', { name: 'Open in playground' }).getAttribute('href'))!,
		page.url()
	);
	expect(iecLink.searchParams.get('s')).toBe('iec');

	await switcher.click();
	await page
		.getByRole('region', { name: '@schemd packages' })
		.getByRole('link', { name: /@schemd\/core/ })
		.click();
	await expect(page).toHaveURL(/\/$/);

	await page.goto('/packages');
	const composer = page.getByRole('region', { name: 'Compose a package stack' });
	await composer.getByRole('button', { name: 'AI Agent (MCP)' }).click();
	const stackCode = composer.locator('.stack-cmd code');
	await expect(stackCode).toContainText('@schemd/core');
	await expect(stackCode).toContainText('@schemd/layout');
	await expect(stackCode).toContainText('@schemd/json');
	await expect(stackCode).toContainText('@schemd/mcp');

	await page.goto('/packages/mcp');
	const tabs = page.getByRole('tablist', { name: 'MCP capabilities' });
	await expect(tabs.getByRole('tab', { name: '10 Tools' })).toHaveAttribute(
		'aria-selected',
		'true'
	);
	await tabs.getByRole('tab', { name: '5 Resources' }).click();
	await expect(page.locator('.capabilities')).toContainText('schemd://reference/grammar.ebnf');
	await tabs.getByRole('tab', { name: '3 Prompts' }).click();
	await expect(page.locator('.capabilities')).toContainText('design_circuit');

	const code = Buffer.from('resistor:R1 "10 k\\Omega" at (140, 100) #amber').toString('base64url');
	const cspRes = await request.get(`/embed/1.7.0?s=iec&csp=1&desc=IEC+resistor&code=${code}`);
	expect(cspRes.status()).toBe(200);
	const cspSvg = await cspRes.text();
	expect(cspSvg.startsWith('<svg ')).toBe(true);
	expect(cspSvg).not.toContain('<style');
	expect(cspSvg).toContain('symbol-resistor-iec');
	expect(cspSvg).toContain('<desc id="embed-description">IEC resistor</desc>');
});

test('circuitikz package studio, API docs, subset explorer and playground CircuiTikZ Studio work end-to-end', async ({
	page
}) => {
	await page.goto('/packages/circuitikz');
	await expect(
		page.getByRole('heading', { name: '@schemd/circuitikz', exact: true })
	).toBeVisible();
	await expect(page.locator('#pkg-api .api-card')).toHaveCount(5);
	await expect(page.locator('.drawing svg')).toBeVisible();

	// Switch to Zener regulator preset and inspect canonical nets & source map
	const presets = page.getByRole('combobox', { name: 'CircuiTikZ presets' });
	await presets.selectOption({ label: 'Zener regulator' });
	await expect(page.getByLabel('CircuiTikZ LaTeX input')).toHaveValue(/zD/);
	await expect(page.locator('#pkg-sandbox')).toContainText('6 components and 7 connections');
	const outTabs = page.getByRole('tablist', { name: 'Converter output view' });
	await outTabs.getByRole('tab', { name: /Nets/ }).click();
	await expect(page.locator('#pkg-sandbox .net-list li')).toHaveCount(3);
	await outTabs.getByRole('tab', { name: /schemd/ }).click();
	await page.getByLabel('Generated schemd').click({ position: { x: 30, y: 14 } });
	await expect(page.locator('#pkg-sandbox')).toContainText('← TeX L');

	// Test the published converter through the same path visitors use.
	await presets.selectOption('label-sides');
	await expect(page.getByRole('button', { name: 'Strict', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await expect(page.getByLabel('Generated schemd')).toHaveValue(
		/label-pos=top[\s\S]*label-pos=bottom/
	);
	await page
		.locator('#pkg-sandbox')
		.getByRole('combobox', { name: 'Labels', exact: true })
		.selectOption('value');
	await outTabs.getByRole('tab', { name: 'TS', exact: true }).click();
	await expect(page.locator('.snippet-view textarea')).toHaveValue(
		/convertCircuitikz\(tex, .*labels: 'value'/
	);
	await presets.selectOption('buttons');
	await outTabs.getByRole('tab', { name: /schemd/ }).click();
	await expect(page.getByLabel('Generated schemd')).toHaveValue(
		/type=spst-closed[\s\S]*type=pushbutton\][\s\S]*type=pushbutton-nc/
	);

	// Strict warnings preset escalates warnings into blocking errors when strict mode is enabled
	await outTabs.getByRole('tab', { name: 'Drawing' }).click();
	await presets.selectOption({ label: 'Strict warnings' });
	await expect(page.locator('#pkg-sandbox')).toContainText('unsupported');
	await page.getByRole('button', { name: 'Strict', exact: true }).click();
	await expect(page.locator('#pkg-sandbox')).toContainText('No partial output');
	await page.getByRole('button', { name: 'Strict', exact: true }).click();

	// Supported subset explorer tab switch & filter
	const subsetTabs = page.getByRole('tablist', { name: 'Supported subset sections' });
	await subsetTabs.getByRole('tab', { name: 'Labels & Math' }).click();
	await page.getByLabel('Filter subset table').fill('ensuremath');
	await expect(page.locator('#pkg-subset tbody tr')).not.toHaveCount(0);

	// Deep-link straight into Playground CircuiTikZ Studio via ?tex=
	await presets.selectOption({ label: 'Series battery' });
	const editTexLink = page.getByRole('link', { name: /Edit TeX in playground/ });
	await expect(editTexLink).toHaveAttribute('href', /\/playground\/[^?]+\?tex=/);
	await expect(editTexLink).toHaveAttribute('href', /[&?]l=value/);
	await editTexLink.click();
	await expect(
		page.locator('.ctkz-studio').getByRole('combobox', { name: 'Labels', exact: true })
	).toHaveValue('value');

	await expect(page.getByRole('region', { name: 'CircuiTikZ Studio' })).toBeVisible();
	await expect(page.locator('.preview-stage svg')).toBeVisible();

	// Switch preset inside Playground CircuiTikZ Studio and adopt into schemd editor
	await page
		.getByRole('combobox', { name: 'CircuiTikZ presets' })
		.selectOption({ label: 'Zener regulator' });
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	await page.getByRole('button', { name: /Adopt into schemd editor/ }).click();
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	await expect(editor).toHaveValue(/diode:D1/);
	await expect(editor).toHaveValue(/type=zener/);
	await page.getByRole('button', { name: 'Sheet', exact: true }).click();
	await expect(
		page.locator('.sheet-settings').getByRole('combobox', { name: 'Labels' })
	).toHaveValue('value');
});

test('CircuiTikZ source conventions work in both editors', async ({ page }) => {
	for (const url of ['/packages/circuitikz', '/playground/latest']) {
		await page.goto(url);
		const docked = url.startsWith('/playground');
		if (docked) await page.getByRole('radio', { name: 'CircuiTikZ', exact: true }).click();
		const presets = page.getByRole('combobox', { name: 'CircuiTikZ presets' });
		await presets.selectOption('sources');
		if (!docked) await page.getByRole('tab', { name: /schemd & map/ }).click();
		const generated = page.getByLabel('Generated schemd', { exact: true });
		await expect(generated).toHaveValue(/V1\.positive -> I2\.negative/);
		const direction = page.getByRole('combobox', { name: 'Voltage direction' });
		await direction.selectOption('RP');
		await expect(generated).toHaveValue(/V1\.negative -> I2\.negative/);
		await expect(generated).toHaveValue(/I1\.negative -> B1\.negative/);
		await direction.selectOption('EF');
		await expect(generated).toHaveValue(/V1\.positive -> I2\.negative/);
		await expect(generated).toHaveValue(/I1\.negative -> B1\.negative/);
		await presets.selectOption('resistors');
		await direction.selectOption('old');
		await expect(generated).toHaveValue(/standard=iec/);
	}
});
test('Rust guides keep the chosen drawing across tabs, downloads and the playground', async ({
	page
}) => {
	await page.goto('/packages/core-rs');
	const select = page.getByRole('combobox', { name: 'Example', exact: true });
	await select.selectOption({ index: 1 });
	await expect(page).toHaveURL(/example=/);
	const source = await page.getByLabel('diagram.schemd', { exact: true }).inputValue();
	await page.getByRole('link', { name: 'Typed builder' }).click();
	await expect(page.getByLabel('examples/builder.rs', { exact: true })).toHaveValue(
		/SchematicBuilder/
	);
	await page.getByRole('button', { name: 'diagram.schemd' }).click();
	await expect(page.getByLabel('diagram.schemd', { exact: true })).toHaveValue(source);
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: /Download project/ }).click();
	expect((await download).suggestedFilename()).toBe('schemd-example.zip');
	await expect(page.locator('.guide .bar a')).toHaveAttribute('href', /engine=rust/);
	await page.setViewportSize({ width: 375, height: 740 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
