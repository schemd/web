import { expect, test } from '@playwright/test';
import { failOnClientErrors, withoutTelemetry } from './support';

test.beforeEach(async ({ page }) => {
	await withoutTelemetry(page);
	failOnClientErrors(page);
});

const editor = 'schemd source editor';

test('a circuit written in the playground follows the reader into SPICE, KiCad and Rust', async ({
	page
}) => {
	await page.goto('/playground/latest');
	const source = page.getByRole('textbox', { name: editor });
	const mine = (await source.inputValue()).replace('"10 k', '"47 k');
	await source.fill(mine);
	await expect(page.locator('.draft-status')).toContainText('Saved in this browser');
	const live = page.getByRole('complementary', { name: 'Live result' });
	const result = page.getByRole('textbox', { name: 'Result', exact: true });
	for (const [path, text] of [
		['/packages/spice?fn=export', /47k/],
		['/packages/kicad?fn=netlist', /\(comp \(ref "?R1"?\)/],
		['/packages/core-rs?fn=snapshot', /R1/]
	] as const) {
		await page.goto(path);
		await live.getByRole('button', { name: 'Use my circuit' }).click();
		await expect(live).toContainText('from your playground');
		await expect(result, path).toHaveValue(text);
	}
	await page.goto('/playground/latest');
	await expect(source).toHaveValue(mine);
});

test('the Rust build in the page writes the same bytes as the npm package', async ({ page }) => {
	await page.goto('/packages/core-rs');
	const live = page.getByRole('complementary', { name: 'Live result' });
	for (const name of ['Voltage divider', 'Three-qubit GHZ state', 'Half adder']) {
		await live.getByRole('link', { name, exact: true }).click();
		await expect(live.locator('.drawn figure').first()).toContainText(name);
		await expect(live).toContainText(/\d bytes, the same as @schemd\/core wrote/);
	}
});

test('SPICE and KiCad are written, read and checked in the page with no local build', async ({
	page
}) => {
	const requests: string[] = [];
	page.on('request', (req) => requests.push(req.url()));
	await page.goto('/packages/spice?fn=import');
	const live = page.getByRole('complementary', { name: 'Live result' });
	await expect(live).toContainText('Connections match the file it read');
	await page.goto('/packages/kicad?fn=import');
	await expect(live).toContainText('Connections match the file it read');
	expect(requests.filter((url) => url.includes('/compilers/local/'))).toEqual([]);
	expect(requests.filter((url) => url.includes('/api/compile'))).toEqual([]);
});

test('every showcase story draws its circuit and opens it in the playground', async ({ page }) => {
	await page.goto('/showcase');
	await expect(page.locator('main').getByRole('heading', { level: 2 })).toHaveCount(5);
	for (const name of [
		'CircuiTikZ source of the bridge',
		'SPICE netlist of the ladder',
		'KiCad netlist of the board'
	]) {
		const text = page.getByRole('textbox', { name, exact: true });
		await expect(text).toHaveValue(/\S/);
		await expect(
			page.locator('section, article').filter({ has: text }).last().locator('.net-on').first()
		).toBeAttached();
	}
	const links = page.locator('main').getByRole('link', { name: 'Open in the playground' });
	for (const href of await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')!))) {
		await page.goto(href);
		await expect(page.locator('.preview-stage svg')).toBeVisible();
		await expect(page.locator('#compiler-diagnostic')).toHaveCount(0);
	}
});

test('every tool on the Tools page opens', async ({ page, request }) => {
	await page.goto('/tools');
	const links = await page
		.locator('main a')
		.evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
	expect(links.length).toBeGreaterThan(8);
	for (const path of links) expect((await request.get(path)).status(), path).toBe(200);
});
