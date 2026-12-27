import { expect, test, type Page } from '@playwright/test';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import ports from '../src/lib/server/port-snapshot.json' with { type: 'json' };
import { failOnClientErrors } from './support';

const rust = ports.find((p) => p.language === 'Rust')!;

test.beforeEach(async ({ page }) => {
	// Exercise the same privacy opt-out a visitor can use. Batch navigation across
	// these routes should not spend the shared test server's telemetry quota.
	await page.addInitScript(() => Object.defineProperty(navigator, 'doNotTrack', { value: '1' }));
	failOnClientErrors(page);
});

/** The text a package page shows for the function that is chosen. */
const result = (page: Page) => page.getByRole('textbox', { name: 'Result', exact: true });
const live = (page: Page) => page.getByRole('complementary', { name: 'Live result' });

test('the chooser covers every package, npm and Rust, and installs the one that is picked', async ({
	page,
	request,
	context
}) => {
	const sitemap = await (await request.get('/sitemap-packages.xml')).text();
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await page.goto('/packages');
	const tasks = page.getByRole('navigation', { name: 'Tasks' });
	await expect(tasks.getByRole('link')).toHaveCount(PACKAGES.length);
	for (const { slug, name } of PACKAGES) {
		await expect(tasks.locator(`a[href="/packages?tool=${slug}"]`)).toContainText(name);
		expect(sitemap).toContain('/packages/' + slug + '</loc>');
		expect(sitemap).toContain('/es/packages/' + slug + '</loc>');
	}
	await tasks.locator('a[href="/packages?tool=kicad"]').click();
	const picked = page.getByRole('region', { name: 'schemd-kicad', exact: true });
	await expect(picked).toContainText('cargo add schemd-kicad');
	await tasks.locator('a[href="/packages?tool=json"]').click();
	await page.getByRole('combobox', { name: 'Package manager' }).selectOption('pnpm');
	const json = page.getByRole('region', { name: '@schemd/json', exact: true });
	await expect(json).toContainText('pnpm add @schemd/json');
	await json.getByRole('button', { name: 'Copy' }).first().click();
	await expect
		.poll(() => page.evaluate(() => navigator.clipboard.readText()))
		.toMatch(/^pnpm add @schemd\/json/);
	await json.getByRole('link', { name: 'Open @schemd/json' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('@schemd/json');
	await expect(live(page).getByRole('combobox', { name: 'Package manager' })).toHaveValue('pnpm');
	expect((await request.get('/packages/missing')).status()).toBe(404);
});

for (const entry of PACKAGES)
	test(`${entry.name} runs every function on its page`, async ({ page }) => {
		await page.goto('/packages/' + entry.slug);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(entry.name);
		await expect(live(page).locator('.drawn svg').first()).toBeVisible();
		await expect(live(page)).toContainText(
			entry.registry === 'npm' ? 'npm install ' + entry.name : 'cargo add ' + entry.name
		);
		const functions = page.locator('nav.functions a');
		await expect(functions).toHaveCount(entry.functions.length);
		for (const [index, fn] of entry.functions.entries()) {
			await functions.nth(index).click();
			await expect(page).toHaveURL(new RegExp('fn=' + fn.id));
			await expect(functions.nth(index)).toHaveAttribute('aria-current', 'true');
			await expect(live(page).locator('.result')).toHaveAttribute('aria-busy', 'false');
			/* Every function answers: with text, or with a refusal that says why. */
			await expect(live(page).locator('.result textarea, .result .refused').first()).toBeVisible();
			await expect(live(page).getByRole('region', { name: 'Call' })).not.toBeEmpty();
		}
	});

test('a KiCad sheet and a SPICE netlist from disk are read in the page and never uploaded', async ({
	page
}) => {
	const bodies: string[] = [];
	page.on('request', (r) => bodies.push(r.url() + (r.postData() ?? '')));
	await page.goto('/packages/spice?fn=import');
	const deck = 'divider\nVsecret top 0 DC 5\nR1 top mid 4k7\nR2 mid 0 3k3\n.end\n';
	await live(page)
		.locator('input[type=file]')
		.setInputFiles({ name: 'divider.cir', mimeType: 'text/plain', buffer: Buffer.from(deck) });
	await expect(live(page)).toContainText('It is not uploaded.');
	await expect(result(page)).toHaveValue(/resistor:R1/);
	await expect(live(page).locator('.drawn [data-node-id="R2"]')).toBeVisible();
	/* What a drawing cannot hold is said beside the result. */
	await live(page)
		.locator('input[type=file]')
		.setInputFiles({
			name: 'start.cir',
			mimeType: 'text/plain',
			buffer: Buffer.from(deck.replace('.end', 'C1 mid 0 1u IC=2\n.end'))
		});
	await expect(live(page).getByRole('list', { name: 'Warnings' })).toContainText("'IC=2' of 'C1'");
	await page.goto('/packages/kicad?fn=import');
	await expect(live(page).getByRole('button', { name: 'Use my circuit' })).toBeDisabled();
	await expect(live(page).locator('input[type=file]')).toHaveAttribute('accept', /kicad_sch/);
	await expect(result(page)).toHaveValue(/ at \(/);
	expect(bodies.filter((sent) => /secret|4k7/.test(sent))).toEqual([]);
});

test('a net followed on a package page is marked in the drawing and in the result', async ({
	page
}) => {
	await page.goto('/packages/kicad?fn=netlist');
	const nets = live(page).getByRole('group', { name: 'Nets', exact: true });
	const out = nets.getByRole('button', { name: /^GND/ });
	if ((await out.getAttribute('aria-pressed')) !== 'true') await out.click();
	await expect(out).toHaveAttribute('aria-pressed', 'true');
	await expect(live(page).locator('.result .net-on').first()).toBeVisible();
	await expect(result(page)).toHaveValue(/\(net /);
});

test('MCP lists its tools, prompts and resources with a client configuration', async ({ page }) => {
	await page.goto('/packages/mcp');
	await expect(
		page.getByRole('navigation', { name: 'Tools', exact: true }).getByRole('link')
	).toHaveCount(10);
	await expect(page.getByRole('region', { name: 'MCP client configuration' })).toContainText(
		'@schemd/mcp'
	);
	const resources = page.locator('#mcp-resources');
	await resources.locator('summary').click();
	await expect(resources).toContainText('schemd://reference/grammar.ebnf');
	const prompts = page.locator('#mcp-prompts');
	await prompts.locator('summary').click();
	await expect(prompts).toContainText('design_circuit');
});

test('package pages stay localized and within a narrow screen', async ({ page }) => {
	await page.setViewportSize({ width: 360, height: 800 });
	for (const slug of ['', ...PACKAGES.map((entry) => '/' + entry.slug)]) {
		await page.goto('/es/packages' + slug);
		await expect(page.locator('html')).toHaveAttribute('lang', 'es');
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
			slug
		).toBeLessThanOrEqual(360);
	}
	await page.goto('/es/packages/circuitikz');
	await expect(page.locator('.lead')).toContainText('CircuiTikZ');
	await expect(page.getByRole('heading', { name: 'Resultado', exact: true })).toBeVisible();
});

test('the pipeline carries every input format through the packages and stops at a mistake', async ({
	page
}) => {
	await page.goto('/packages/pipeline');
	const steps = page.getByRole('list', { name: 'Pipeline steps' });
	const drawing = steps.locator('[data-step] .drawn svg');
	const formats = page.getByRole('group', { name: 'Input format' });
	for (const name of ['schemd', 'CircuiTikZ', 'JSON', 'SPICE', 'KiCad']) {
		await formats.getByRole('button', { name, exact: true }).click();
		await expect(formats.getByRole('button', { name, exact: true })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		await expect(steps).toHaveAttribute('aria-busy', 'false');
		await expect(drawing, name).toBeVisible();
		await expect(steps.getByRole('alert')).toHaveCount(0);
	}
	await formats.getByRole('button', { name: 'JSON', exact: true }).click();
	const input = steps.getByRole('textbox', { name: 'Input', exact: true });
	const json = JSON.parse(await input.inputValue());
	await input.fill('{"components":');
	await expect(steps.getByRole('alert')).toBeVisible();
	await expect(drawing).toHaveCount(0);
	await input.fill(
		JSON.stringify({ ...json, fence: { ...json.fence, title: 'Sheet Δ', labels: 'id' } })
	);
	await expect(drawing).toBeVisible();
	const link = new URL(
		(await steps.getByRole('link', { name: 'Open in the playground' }).getAttribute('href'))!,
		page.url()
	);
	expect(link.searchParams.get('t')).toBe('Sheet Δ');
	expect(link.searchParams.get('l')).toBe('id');
	const saved = page.waitForEvent('download');
	await steps.getByRole('button', { name: 'Download SVG' }).click();
	expect((await saved).suggestedFilename()).toMatch(/\.svg$/);
});

test('MCP resolves transitive peers and incompatible pins block commands', async ({ page }) => {
	await page.goto('/packages/compatibility?pkg=mcp');
	const verdict = page.locator('.verdict');
	await expect(verdict).toContainText('@schemd/layout@');
	await expect(verdict).toContainText('@schemd/json@');
	await page.getByLabel('@schemd/core version').selectOption('1.0.2');
	await expect(verdict).toContainText('requires @schemd/core');
	await expect(verdict).not.toContainText('npm install');
	await verdict.getByRole('button', { name: /Use @schemd\/core@/ }).click();
	await verdict.getByRole('combobox', { name: 'Package manager' }).selectOption('pnpm');
	await expect(verdict).toContainText('pnpm add --save-exact');
	await page.getByLabel('@schemd/mcp version').selectOption('');
	await expect(verdict).not.toContainText('@schemd/json');
	await page.getByLabel('@schemd/layout version').selectOption({ index: 1 });
	await page.getByRole('link', { name: 'Link to selection' }).click();
	await expect(page).toHaveURL(/compatibility\?core=[\d.]+&layout=/);
	await page.reload();
	await expect(verdict).toContainText('@schemd/layout');
	await expect(verdict).not.toContainText('@schemd/mcp');
});

test('release ranges and package links preserve version context', async ({ page }) => {
	await page.goto('/packages/releases?pkg=core&to=1.6.1');
	const from = page.getByRole('combobox', { name: 'From', exact: true });
	await from.selectOption('1.3.0');
	await expect(page.locator('main')).toContainText('SVG output changed in 1.3.1');
	await page
		.getByRole('navigation', { name: 'Package release histories' })
		.getByRole('link', { name: '@schemd/json' })
		.click();
	await expect(page).toHaveURL(/pkg=json/);
	await page.getByRole('link', { name: 'Check versions' }).click();
	await expect(page.locator('.verdict')).toContainText('@schemd/json@');
	await page.setViewportSize({ width: 360, height: 790 });
	for (const [route, title] of [
		['pipeline', /Flujo|Cadena|Canal/],
		['releases', /Versiones/],
		['compatibility', /Compatibilidad/]
	] as const) {
		await page.goto('/es/packages/' + route);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
	}
});

test('the Rust crates have releases and can be checked beside the npm packages', async ({
	page
}) => {
	await page.goto('/packages/spice');
	await page.locator('.facts').getByRole('link', { name: 'Releases' }).click();
	await expect(page).toHaveURL(/releases\?pkg=spice/);
	const main = page.locator('main');
	await page.goto('/packages/releases?pkg=spice&to=0.2.0&from=0.1.0');
	await expect(main.getByRole('heading', { name: '0.2.0' })).toBeVisible();
	await expect(main).toContainText('GND_2');
	await expect(main).toContainText('schemd-core ^0.2.1, added by Cargo');
	await expect(main).toContainText('crates.io downloads');
	const histories = page.getByRole('navigation', { name: 'Package release histories' });
	await histories.getByRole('link', { name: 'schemd-kicad' }).click();
	await expect(page).toHaveURL(/releases\?pkg=kicad/);
	await page.goto('/packages/releases?pkg=kicad&to=0.2.0&from=0.1.0');
	await expect(main.locator('s', { hasText: '^0.2.1' })).toBeVisible();
	await expect(main).toContainText('^0.3.0, added by Cargo');
	await page.getByRole('link', { name: 'Check versions' }).click();
	const verdict = page.locator('.verdict');
	await expect(verdict).toContainText('cargo add schemd-kicad@=');
	await expect(verdict).not.toContainText('npm install');
	await page.getByLabel('schemd-core version', { exact: true }).selectOption('0.1.0');
	await expect(verdict).toContainText('schemd-kicad requires schemd-core ^0.3.0');
	await expect(verdict).not.toContainText('cargo add');
	await verdict.getByRole('button', { name: /Use schemd-core@/ }).click();
	await expect(verdict).toContainText('cargo add schemd-core@=');
	await page.getByLabel('@schemd/json version').selectOption({ index: 1 });
	await expect(verdict).toContainText('npm install --save-exact @schemd/core@');
	await expect(verdict).toContainText('cargo add schemd-core@=');
	/* Deselecting the last crate keeps @schemd/core unselected instead of forcing an empty verdict. */
	await page.goto('/packages/compatibility?pkg=kicad&kicad=0.1.0');
	await page.getByLabel('schemd-kicad version', { exact: true }).selectOption('');
	await expect(page.getByLabel('@schemd/core version', { exact: true })).toHaveValue('');
	await expect(verdict).toContainText('Select at least one package or crate.');
	await expect(verdict).not.toContainText('These versions work together.');
});

test('package tools carry the selected package between them', async ({ page }) => {
	await page.goto('/packages/json');
	const packages = page.getByRole('navigation', { name: 'Packages', exact: true }).first();
	await packages.getByRole('link', { name: 'Pipeline', exact: true }).click();
	await expect(
		page.getByRole('group', { name: 'Input format' }).getByRole('button', { name: 'JSON' })
	).toHaveAttribute('aria-pressed', 'true');
	await packages.getByRole('link', { name: 'Releases' }).click();
	await expect(page).toHaveURL(/releases\?pkg=json/);
	await page.goto('/packages/compatibility?core=9.9.9');
	await expect(page.locator('.verdict')).toContainText('No published version matches');
	await expect(page.locator('.verdict')).not.toContainText('npm install');
	await page.goto('/packages/core-rs');
	await expect(live(page)).toContainText('cargo add schemd-core@=' + rust.version);
});

test('an embedded drawing keeps its standard and description under a strict policy', async ({
	request
}) => {
	const code = Buffer.from('resistor:R1 "10 k\\Omega" at (140, 100) #amber').toString('base64url');
	const response = await request.get(`/embed/1.7.0?s=iec&csp=1&desc=IEC+resistor&code=${code}`);
	expect(response.status()).toBe(200);
	const svg = await response.text();
	expect(svg.startsWith('<svg ')).toBe(true);
	expect(svg).not.toContain('<style');
	expect(svg).toContain('symbol-resistor-iec');
	expect(svg).toContain('<desc id="embed-description">IEC resistor</desc>');
});

test('the CircuiTikZ options decide what is read, and applying it moves the labels too', async ({
	page
}) => {
	await page.goto('/playground/latest');
	await page.getByRole('radio', { name: 'CircuiTikZ', exact: true }).click();
	const studio = page.getByRole('region', { name: 'CircuiTikZ editor' });
	const presets = studio.getByRole('combobox', { name: 'CircuiTikZ presets' });
	await studio.locator('summary').filter({ hasText: 'Options' }).click();
	await studio.locator('summary').filter({ hasText: 'Generated schemd' }).click();
	const generated = studio.getByLabel('Generated schemd', { exact: true });
	await presets.selectOption('label-sides');
	await expect(generated).toHaveValue(/label-pos=top[\s\S]*label-pos=bottom/);
	await presets.selectOption('buttons');
	await expect(generated).toHaveValue(
		/type=spst-closed[\s\S]*type=pushbutton\][\s\S]*type=pushbutton-nc/
	);
	await presets.selectOption('sources');
	await expect(generated).toHaveValue(/V1\.positive -> I2\.negative/);
	const direction = studio.getByRole('combobox', { name: 'Voltage direction' });
	await direction.selectOption('RP');
	await expect(generated).toHaveValue(/V1\.negative -> I2\.negative/);
	await direction.selectOption('EF');
	await expect(generated).toHaveValue(/V1\.positive -> I2\.negative/);
	await presets.selectOption('resistors');
	await direction.selectOption('old');
	await expect(generated).toHaveValue(/standard=iec/);
	await presets.selectOption('inductors');
	await expect(generated).toHaveValue(/inductor:L1 [^\n]*standard=iec/);
	await presets.selectOption({ label: 'Zener regulator' });
	await studio.getByRole('combobox', { name: 'Labels', exact: true }).selectOption('value');
	await expect(page.locator('.preview-stage svg')).toBeVisible();
	await page.getByRole('button', { name: 'Apply to source' }).click();
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	await expect(editor).toHaveValue(/diode:D1[\s\S]*type=zener/);
	await page.locator('#sheet-toggle').click();
	await expect(page.locator('#parts-panel').getByRole('combobox', { name: 'Labels' })).toHaveValue(
		'value'
	);
});

test('an import says what it could not keep on the pipeline page', async ({ page }) => {
	const deck =
		'Low pass filter 10k\nV1 in 0 SIN(0 1 1k)\nR1 in out 1k\nC1 out 0 1u IC=2\n.control\nrun\n.endc\n.end\n';
	await page.goto('/packages/pipeline');
	const warnings = page.locator('[data-step="convert"]').getByRole('list', { name: 'Warnings' });
	await page.getByRole('button', { name: 'SPICE', exact: true }).click();
	await expect(page.locator('[data-step="kicad"]')).toBeVisible();
	await expect(warnings).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Input', exact: true }).fill(deck);
	await expect(warnings.getByRole('listitem')).toHaveText([/SIN\(0 1 1k\)/, /IC=2/]);
	await expect(page.locator('[data-step="spice"]')).toContainText('C1 ');
});
