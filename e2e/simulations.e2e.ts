import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { LAB_IDS } from '../src/lib/labs/ids';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => {
	failOnClientErrors(page);
});

const source = (page: Page) => page.locator('.bench .source textarea').first();
const reading = (page: Page, name: string) =>
	page.locator('.lens dl > div').filter({ hasText: name }).locator('dd');
async function open(page: Page, id: string, locale = '') {
	await page.goto(`${locale}/simulations/latest/${id}`);
	await expect(page.locator('.bench')).toHaveAttribute('data-live', 'true');
}

test('a lab shows its source, its nets and its drawing without JavaScript', async ({ request }) => {
	const html = await (await request.get('/simulations/latest/rc')).text();
	const text = html.replace(/<style>[^]*?<\/style>|<[^>]+>/g, '').replaceAll('&gt;', '>');
	expect(text).toContain('R1.out -> OUT.node');
	expect(html).toMatch(/data-net="[^"]+"[^]*?<b[^>]*>OUT</);
	expect(html).toContain('data-node-id="R1"');
});

test('the index lists every lab and links its map to the same pages', async ({ page }) => {
	await page.goto('/simulations/latest');
	const ids = await page
		.locator('#list a')
		.evaluateAll((links) =>
			[...new Set(links.map((link) => link.getAttribute('href')!.split('/').at(-1)!))].sort()
		);
	expect(ids).toEqual([...LAB_IDS].sort());
	await expect(page.locator('.map-node')).toHaveCount(LAB_IDS.length);
	await page.locator('#list a[href$="/adder"]').click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Four-bit adder');
});

for (const id of LAB_IDS)
	test(`${id}: every change and every fault runs, and each can be taken back`, async ({ page }) => {
		await open(page, id);
		const next = page.getByRole('button', { name: 'Next step' });
		const problem = page.locator('.bench .problem');
		for (;;) {
			const change = page.locator('.words .btn.primary');
			if (await change.count()) {
				const before = await source(page).inputValue();
				await change.click();
				await expect(source(page)).not.toHaveValue(before);
				await expect(page.locator('.bench')).toHaveAttribute('data-live', 'true');
				await expect(problem).toHaveCount(0);
				await page.getByRole('button', { name: 'Put the line back' }).click();
				await expect(source(page)).toHaveValue(before);
			}
			if (await next.isDisabled()) break;
			await next.click();
		}
		const whole = await source(page).inputValue();
		await page.getByRole('button', { name: 'Find the fault' }).click();
		const faults = page.locator('.faults li');
		expect(await faults.count()).toBeGreaterThan(0);
		for (const fault of await faults.all()) {
			await fault.getByRole('button', { name: 'Put this fault in' }).click();
			await expect(source(page)).not.toHaveValue(whole);
			await fault.getByRole('button', { name: 'Show me the line' }).click();
			await expect(fault.locator('.diff')).toBeVisible();
			await fault.getByRole('button', { name: 'Repair it' }).click();
			await expect(source(page)).toHaveValue(whole);
		}
	});

test('one net is followed through the source, the drawing and the traces', async ({ page }) => {
	await open(page, 'rc');
	const net = page.locator('.nets [data-net]').filter({ hasText: /^IN/ });
	await net.click();
	await expect(net).toHaveAttribute('aria-pressed', 'true');
	const cable = page.locator(`.cables [data-cable="${await net.getAttribute('data-net')}"]`);
	await expect(cable).toHaveClass(/on/);
	await expect(cable.locator('path').first()).toHaveAttribute('d', /M.+/);
	const marked = page.locator('.source .net-on');
	await expect(marked).toHaveCount(1);
	for (const line of await marked.allInnerTexts()) expect(line).toContain('net=IN');
});

test('a value moved by its slider is written into the source and measured again', async ({
	page
}) => {
	await open(page, 'rc');
	const amplitude = reading(page, 'Output amplitude');
	const before = await amplitude.textContent();
	const slider = page.locator('.knobs label').filter({ hasText: 'R1' }).getByRole('slider');
	await slider.focus();
	await page.keyboard.press('End');
	await expect(source(page)).not.toHaveValue(/resistor:R1 "1 k/);
	await expect(amplitude).not.toHaveText(before!);
	await page.getByRole('button', { name: 'Reset' }).click();
	await expect(amplitude).toHaveText(before!);
});

test('a broken source names its line and keeps the last drawing', async ({ page }) => {
	await open(page, 'rc');
	const whole = await source(page).inputValue();
	await source(page).fill(whole.replace('resistor:R1', 'resistr:R1'));
	await expect(page.locator('.problem')).toBeVisible();
	await expect(page.locator('.drawing [data-node-id="R1"]')).toBeVisible();
	await source(page).fill(whole);
	await expect(page.locator('.problem')).toHaveCount(0);
});

test('an answer and a kept run stay in this browser', async ({ page }) => {
	await open(page, 'rc');
	await page.getByRole('button', { name: 'Keep this run' }).click();
	await page.reload();
	await expect(page.locator('.bench')).toHaveAttribute('data-live', 'true');
	await page.getByRole('button', { name: 'Notebook (1)' }).click();
	await expect(page.locator('.notebook tbody tr')).toHaveCount(1);
});

test('a reader who asked for less motion starts the clock by hand', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page, 'timer');
	const cursor = page.getByRole('slider', { name: 'Time cursor' });
	const before = await cursor.inputValue();
	await page.waitForTimeout(400);
	await expect(cursor).toHaveValue(before);
	await page.getByRole('button', { name: 'Play', exact: true }).click();
	await expect(cursor).not.toHaveValue(before);
});

test('your own circuit leaves the browser only as a link that you copy', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	await open(page, 'new');
	await expect(page.locator('.bench .problem')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Quantum state' })).toHaveCount(0);
	const sent: string[] = [];
	page.on('request', (request) => sent.push(request.url() + (request.postData() ?? '')));
	const text = (await source(page).inputValue()) + '\n// private-marker\n';
	await source(page).fill(text);
	await expect(page.locator('.bench')).toHaveAttribute('data-live', 'true');
	await page.waitForTimeout(600);
	expect(page.url()).not.toContain('lab=');
	expect(sent.filter((entry) => entry.includes('private-marker'))).toEqual([]);
	await page.getByRole('button', { name: 'Copy a link to this circuit' }).click();
	const link = await page.evaluate(() => navigator.clipboard.readText());
	expect(link).toContain('lab=');
	await page.goto(link);
	await expect(source(page)).toHaveValue(text);
});

for (const [locale, next, fault, title] of [
	['es', 'Paso siguiente', 'Encontrar el fallo', 'Convertidor reductor con realimentación'],
	['de', 'Nächster Schritt', 'Den Fehler finden', 'Abwärtswandler mit Rückkopplung'],
	['fr', 'Étape suivante', 'Trouver la panne', 'Convertisseur abaisseur avec rétroaction']
] as const)
	test(`the lesson, the headings and the faults are translated in ${locale}`, async ({ page }) => {
		await open(page, 'buck', '/' + locale);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		await expect(page.getByRole('button', { name: next })).toBeEnabled();
		await expect(source(page)).not.toHaveValue(/\/\/# (?:Feedback|Load)\n/);
		await page.getByRole('button', { name: fault }).click();
		await expect(page.locator('.faults li').first()).not.toContainText(/\bthe\b/i);
	});

test('every view of a lab meets WCAG A and AA', async ({ page }) => {
	for (const [id, views] of [
		['wien', ['Traces', 'Spectrum', 'Sweep', 'Notebook']],
		['grover', ['Quantum state']]
	] as const) {
		await open(page, id);
		await page.getByRole('button', { name: 'Part by part' }).click();
		for (const view of views) {
			await page.locator('.lens .tabs').getByRole('button', { name: view }).click();
			const audit = await new AxeBuilder({ page })
				.include('.bench')
				.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
				.analyze();
			expect(audit.violations, `${id}: ${view}`).toEqual([]);
		}
	}
});
