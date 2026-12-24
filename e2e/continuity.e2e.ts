import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { failOnClientErrors } from './support';

/*
 * The playground makes three promises: looking at another format never edits the
 * source, a followed net stays recognisable, and a check says what it checked.
 * Each test below breaks if one of them stops being true.
 */
const FILTER = `source:V1 "5 V" at (90, 160) #blue [type=voltage-dc]
resistor:R1 "10 k" at (250, 80) #amber
resistor:R2 "1 k" at (410, 80) #amber
capacitor:C1 "1 nF" at (560, 160) #cyan [orientation=down]
ground:G1 at (250, 300) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #amber [ortho net=mid]
R2.out -> C1.in #cyan [ortho net=vout]
C1.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]`;

const source = (page: Page) => page.getByRole('textbox', { name: 'schemd source editor' });
const mode = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const net = (page: Page, name: string) =>
	page.getByRole('group', { name: 'Nets', exact: true }).getByRole('button', { name });
/** The playground starts on the net the drawing leads to, and a second click lets go of it. */
async function follow(page: Page, name: string): Promise<void> {
	const button = net(page, name);
	if ((await button.getAttribute('aria-pressed')) !== 'true') await button.click();
	await expect(button).toHaveAttribute('aria-pressed', 'true');
}
const saved = (page: Page) =>
	expect(page.locator('.draft-status')).toContainText('Saved in this browser');

async function open(page: Page, text = FILTER): Promise<void> {
	await page.goto('/playground/latest');
	await source(page).fill(text);
	await expect(net(page, 'vout')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
	failOnClientErrors(page);
	await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('looking at every format leaves the source exactly as it was', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	const first = page.getByLabel('First output');
	for (const label of await first.locator('option').allTextContents()) {
		await first.selectOption({ label });
		await expect(page.locator('.slot').first()).not.toBeEmpty();
	}
	for (const name of ['JSON', 'SPICE', 'KiCad', 'CircuiTikZ', 'schemd'])
		await mode(page, name).click();
	await expect(source(page)).toHaveValue(FILTER);
	await expect(page.getByRole('region', { name: 'Draft' })).toHaveCount(0);
	/* Looking added no step: the first Undo goes back to what was there before the circuit. */
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(source(page)).not.toHaveValue(FILTER);
	await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});

test('a followed net keeps its name and colour in every pane, through an edit and a reload', async ({
	page
}) => {
	await open(page);
	await follow(page, 'vout');
	const colour = (name = 'vout') => net(page, name).evaluate((el) => el.getAttribute('style'));
	const before = await colour();
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	await page.getByLabel('First output').selectOption({ label: 'JSON' });
	await expect(page.locator('.pane.source .net-on').first()).toBeVisible();
	await expect(page.locator('.slot[data-view="json"] .net-on').first()).toBeVisible();
	await expect(page.locator('.preview-stage .net-layer path').first()).toBeVisible();
	await expect(page.locator('.net-bar')).toContainText('R2.out');

	/* Reordered lines and a moved part are still the same net. */
	const lines = FILTER.replace('at (560, 160)', 'at (600, 170)').split('\n');
	await source(page).fill([...lines.slice(0, 5), ...lines.slice(5).reverse()].join('\n'));
	await expect(net(page, 'vout')).toHaveAttribute('aria-pressed', 'true');
	expect(await colour()).toBe(before);
	await saved(page);
	await page.reload();
	await expect(net(page, 'vout')).toHaveAttribute('aria-pressed', 'true');
	expect(await colour()).toBe(before);

	/* A new name is still the same net too. */
	await source(page).fill(FILTER.replace('net=vout', 'net=filtered'));
	await expect(net(page, 'filtered')).toHaveAttribute('aria-pressed', 'true');
	expect(await colour('filtered')).toBe(before);
});

test('an edit that splits or removes the followed net asks instead of guessing', async ({
	page
}) => {
	const cut = '\nC1.in -> P1.in #cyan [ortho]';
	const branch =
		'\nport:P1 "P" at (700, 80) #blue\nport:P2 "Q" at (700, 240) #blue\nP1.in -> P2.in #cyan [ortho]';
	const plain = FILTER.replace(' net=mid', '').replace(' net=vout', '');
	await page.goto('/playground/latest');
	await source(page).fill(plain + branch + cut);
	const joined = page.locator('[data-net][title*="C1.in"][title*="P2.in"]');
	await joined.click();
	await page.mouse.move(2, 2);
	const bar = page.locator('.net-bar');
	await source(page).fill(plain + branch);
	await expect(bar.getByRole('status')).toHaveText(
		'The net you followed is now separate nets. Choose one:'
	);
	await expect(page.locator('[data-net][aria-pressed="true"]')).toHaveCount(0);
	const end = page.locator('[data-net][title*="P2.in"]');
	await bar.getByRole('button', { name: (await end.locator('b').innerText()).trim() }).click();
	await expect(end).toHaveAttribute('aria-pressed', 'true');

	await source(page).fill(plain);
	await expect(bar.getByRole('status')).toHaveText(
		'The net you followed is no longer in the drawing.'
	);
	await bar.getByRole('button', { name: 'Unpin' }).click();
	await expect(bar.getByRole('status')).toHaveCount(0);
});

test('a draft in JSON changes nothing until applied, and can be cancelled or undone', async ({
	page
}) => {
	await open(page);
	await mode(page, 'JSON').click();
	const json = page.getByRole('textbox', { name: 'JSON source' });
	const draft = page.getByRole('region', { name: 'Draft' });
	await expect(json).toHaveValue(/"10 k"/);
	const viewed = await json.inputValue();
	await json.fill(viewed.replace('"10 k"', '"22 k"'));
	await expect(draft).toContainText('Applying it changes: Values and labels');
	await draft.getByText('Show each change').click();
	await expect(draft).toContainText('22 k');
	await draft.getByRole('button', { name: 'Cancel draft' }).click();
	await expect(draft).toHaveCount(0);
	await expect(source(page)).toHaveValue(FILTER);
	await mode(page, 'JSON').click();
	await expect(json).toHaveValue(viewed);

	await json.fill(viewed.replace('"10 k"', '"33 k"'));
	await expect(draft).toContainText('Values and labels');
	await draft.getByRole('button', { name: 'Apply to source' }).click();
	await expect(source(page)).toHaveValue(/resistor:R1 "33 k"/);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(source(page)).toHaveValue(FILTER);
});

test('a draft older than the source has to be reviewed first, and the review names what it would undo', async ({
	page
}) => {
	await open(page);
	await mode(page, 'JSON').click();
	const json = page.getByRole('textbox', { name: 'JSON source' });
	await expect(json).toHaveValue(/"10 k"/);
	await json.fill((await json.inputValue()).replace('"10 k"', '"22 k"'));
	const draft = page.getByRole('region', { name: 'Draft' });
	await expect(draft).toContainText('Values and labels');

	await mode(page, 'schemd').click();
	await source(page).fill(FILTER.replace('"1 nF"', '"47 nF"'));
	await saved(page);
	/* The warning has to outlive the page: closing the tab must not make an old draft look new. */
	await page.reload();
	await mode(page, 'JSON').click();
	await expect(draft).toContainText('Your source changed after this draft began.');
	await expect(draft.getByRole('button', { name: 'Apply to source' })).toHaveCount(0);
	await draft.getByRole('button', { name: 'Review against current source' }).click();
	await expect(draft).toContainText('Applying it changes: Values and labels');
	await draft.getByText('Show each change').click();
	await expect(draft).toContainText('22 k');
	await expect(draft).toContainText('47 nF');
	await draft.getByRole('button', { name: 'Apply to source' }).click();
	await expect(source(page)).toHaveValue(/"22 k"[\s\S]*"1 nF"/);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(source(page)).toHaveValue(/"10 k"[\s\S]*"47 nF"/);
});

test('a draft opens as a copy in its own tab and leaves this one alone', async ({
	page,
	context
}) => {
	await open(page);
	await mode(page, 'JSON').click();
	const json = page.getByRole('textbox', { name: 'JSON source' });
	await expect(json).toHaveValue(/"10 k"/);
	await json.fill((await json.inputValue()).replace('"10 k"', '"22 k"'));
	const opened = context.waitForEvent('page');
	await page.getByRole('button', { name: 'Open as copy' }).click();
	const copy = await opened;
	await expect(source(copy)).toHaveValue(/resistor:R1 "22 k"/);
	await mode(page, 'schemd').click();
	await expect(source(page)).toHaveValue(FILTER);
});

test('the circuit is in no address and no request until someone copies a link', async ({
	page,
	context
}) => {
	await context.grantPermissions(['clipboard-read', 'clipboard-write']);
	const secret = 'PRIVATE_CIRCUIT_41';
	const encoded = [0, 1, 2].map((shift) =>
		/* The three base64 alignments a value can land on inside a longer document. */
		Buffer.from('x'.repeat(shift) + secret)
			.toString('base64url')
			.slice(shift ? 4 : 0, -4)
	);
	const holds = (text: string) => [secret, ...encoded].some((form) => text.includes(form));
	const leaks: string[] = [];
	page.on('request', (request) => {
		const sent = decodeURIComponent(request.url()) + (request.postData() ?? '');
		if (holds(sent)) leaks.push(request.method() + ' ' + request.url().slice(0, 120));
	});
	await open(page, FILTER.replace('"10 k"', `"${secret}"`));
	await follow(page, 'vout');
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	await mode(page, 'JSON').click();
	const json = page.getByRole('textbox', { name: 'JSON source' });
	await expect(json).toHaveValue(new RegExp(secret));
	await json.fill((await json.inputValue()).replace('"1 k"', '"2 k"'));
	await page.getByRole('button', { name: 'Apply to source' }).click();
	await expect(source(page)).toHaveValue(/"2 k"/);
	await saved(page);
	await page.reload();
	await expect(source(page)).toHaveValue(new RegExp(secret));
	expect(new URL(page.url()).search).toBe('');
	expect(leaks).toEqual([]);

	await page.getByRole('button', { name: 'Copy link' }).click();
	await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible();
	const link = new URL(await page.evaluate(() => navigator.clipboard.readText()));
	expect(Buffer.from(link.searchParams.get('code')!, 'base64url').toString()).toContain(secret);
});

test('an opened link stays as it arrived until the first edit makes it local', async ({ page }) => {
	const query = '?code=' + Buffer.from(FILTER).toString('base64url') + '&w=760&h=440';
	await page.goto('/playground/latest' + query);
	await expect(net(page, 'vout')).toBeVisible();
	await expect(page.locator('.draft-status')).toContainText('Opened from a link.');
	expect(new URL(page.url()).searchParams.get('code')).toBeTruthy();
	await source(page).fill(FILTER.replace('"10 k"', '"22 k"'));
	await expect(page).not.toHaveURL(/[?&]code=/);
	await saved(page);
	await page.reload();
	await expect(source(page)).toHaveValue(/"22 k"/);
});

test('net paths show one net, every net or none', async ({ page }) => {
	await open(page);
	const paths = page.locator('.cables [data-cable]');
	const strip = page.getByRole('group', { name: 'Nets', exact: true }).getByRole('button');
	await follow(page, 'vout');
	await page.mouse.move(2, 2);
	await expect(mode(page, 'Focus')).toHaveAttribute('aria-checked', 'true');
	await expect(paths).toHaveCount(1);
	await mode(page, 'Continuity').click();
	await expect(paths).toHaveCount(await strip.count());
	await mode(page, 'Clean').click();
	await expect(paths).toHaveCount(0);
	/* Without a path the net is still named and still marked. */
	await expect(net(page, 'vout')).toHaveAttribute('aria-pressed', 'true');
	await expect(page.locator('.pane.source .net-on').first()).toBeVisible();
});

for (const motion of ['reduce', 'no-preference'] as const)
	test(`a net path ends on the lines it belongs to, with motion set to ${motion}`, async ({
		page
	}) => {
		await page.emulateMedia({ reducedMotion: motion });
		await page.setViewportSize({ width: 1360, height: 870 });
		await page.goto('/playground/latest');
		await expect(page.locator('.pane.source .net-on').first()).toBeVisible();
		await page.getByRole('button', { name: 'Outputs', exact: true }).click();
		await expect(page.locator('.slot .net-on').first()).toBeInViewport();
		/* Every marked line in view needs a path end at its height, inside its own pane. */
		const loose = () =>
			page.evaluate(() => {
				const board = document.querySelector('.board')!.getBoundingClientRect();
				const tip = document.querySelector('.cables .tip')?.getAttribute('d') ?? '';
				const ends = [...tip.matchAll(/M([\d.]+) ([\d.]+)/g)].map((m) => ({
					x: Number(m[1]) + board.left,
					y: Number(m[2]) + board.top
				}));
				const missing: string[] = [];
				for (const pane of document.querySelectorAll('[data-cable-text]')) {
					const frame = pane.getBoundingClientRect();
					const view = pane.querySelector('.source-stack')!.getBoundingClientRect();
					for (const line of pane.querySelectorAll('.net-on')) {
						const box = line.getBoundingClientRect();
						const y = box.top + box.height / 2;
						if (y < view.top + 6 || y > view.bottom - 6) continue;
						if (
							!ends.some(
								(end) =>
									Math.abs(end.y - y) < 2 && end.x > frame.left - 2 && end.x < frame.right + 8
							)
						)
							missing.push(pane.getAttribute('data-cable-text') + ': ' + line.textContent);
					}
				}
				return ends.length ? missing : ['no path'];
			});
		await expect.poll(loose).toEqual([]);
		await page.locator('.slot[data-view="json"] textarea').evaluate((field) => {
			field.scrollTop += 60;
		});
		await expect.poll(loose).toEqual([]);
	});

test('a check names what was checked and what was not', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	await page.getByLabel('First output').selectOption({ label: 'Checks' });
	const checks = page.locator('.slot[data-view="checks"]');
	await expect(checks).toContainText('connected each wire to a named pin');
	await expect(checks).toContainText('It does not simulate the circuit or check its ratings.');
	await source(page).fill('broken');
	await expect(checks).toContainText('Your newer source has an error.');
});

test('choosing the view the other output shows swaps them', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Outputs', exact: true }).click();
	const [first, second] = [page.getByLabel('First output'), page.getByLabel('Second output')];
	await expect(first).toHaveValue('json');
	await expect(second).toHaveValue('spice');
	await first.selectOption('spice');
	await expect(second).toHaveValue('json');
});

test('panes resize from the keyboard, remember it, and give way to the drawing', async ({
	page
}) => {
	await open(page);
	const pane = page.locator('.pane.source');
	const width = async () => (await pane.boundingBox())!.width;
	const before = await width();
	await page.getByRole('separator', { name: 'Resize source' }).focus();
	for (let press = 0; press < 3; press += 1) await page.keyboard.press('ArrowRight');
	await expect.poll(width).toBeGreaterThan(before);
	const wider = await width();
	await page.reload();
	await expect.poll(width).toBe(wider);
	await page.getByRole('button', { name: 'Maximize' }).click();
	await expect(pane).toBeHidden();
	await page.getByRole('button', { name: 'Restore' }).click();
	await expect(pane).toBeVisible();
});

test('a phone shows one pane at a time and follows the same net in each', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/playground/latest');
	const panes = page.getByRole('navigation', { name: 'Workspace panes' });
	const pick = (name: string) => panes.getByRole('button', { name, exact: true }).click();
	await expect(page.locator('.preview-stage svg')).toBeInViewport();
	await expect(source(page)).toBeHidden();
	await pick('Source');
	await source(page).fill(FILTER);
	await expect(page.locator('.pane.drawing')).toBeHidden();
	await pick('Inspect');
	await follow(page, 'vout');
	for (const [name, target] of [
		['Drawing', '.preview-stage .net-layer path'],
		['Source', '.pane.source .net-on'],
		['Outputs', '.slot .net-on']
	] as const) {
		await pick(name);
		await expect(page.locator(target).first()).toBeInViewport();
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
		).toBeLessThanOrEqual(0);
	}
});

test('a package example takes a copy of the playground circuit', async ({ page }) => {
	await page.goto('/packages/json');
	const mine = page.getByRole('button', { name: 'Use my circuit' });
	await mine.click();
	await expect(page.getByText('No circuit is saved in this browser yet.')).toBeVisible();
	await open(page);
	await saved(page);
	await page.goto('/packages/json');
	await mine.click();
	await expect(page.getByText('from your playground. Nothing here changes it.')).toBeVisible();
	await expect(page.getByRole('textbox', { name: 'Result', exact: true })).toHaveValue(/"vout"/);
	await page.goto('/playground/latest');
	await expect(source(page)).toHaveValue(FILTER);
});

test('the home page follows one net from source to drawing and both outputs', async ({ page }) => {
	await page.goto('/');
	const nets = page.getByRole('group', { name: 'Nets', exact: true });
	/* Every click lands on a net the pointer is already over, so both states meet here. */
	for (const button of await nets.getByRole('button').all()) {
		if ((await button.getAttribute('aria-pressed')) === 'false') await button.click();
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		for (const pane of ['left', 'right'])
			await expect(
				page.locator(`.intro [data-cable-text="${pane}"] .net-on`).first()
			).toBeVisible();
	}
	await page.getByRole('button', { name: 'KiCad', exact: true }).click();
	await expect(page.locator('.intro [data-cable-text="right"] .net-on').first()).toBeVisible();
	const promises = page.getByRole('region', { name: 'Three promises this site keeps' });
	await expect(promises.locator('dt')).toHaveText([
		'Looking never edits',
		'A net stays the same net',
		'A check says what it checked'
	]);
});

test('release notes are folded, last on the page, and open from a link', async ({ page }) => {
	await page.goto('/docs/1.9/overview');
	const notes = page.locator('.release-note');
	expect(await notes.count()).toBeGreaterThan(5);
	await expect(page.locator('.release-note[open]')).toHaveCount(0);
	const headings = page.locator('.prose h2');
	await expect(headings.first()).toHaveText('Run one file first');
	await expect(notes.first()).toContainText('1.9.0');
	await page.goto('/docs/1.9/overview#patch-1-7-1');
	await expect(page.locator('details[open] #patch-1-7-1')).toBeInViewport();
	await expect(page.locator('.release-note[open]')).toHaveCount(1);
});

for (const theme of ['paper', 'negative'] as const)
	test(`the playground's panes and drafts are accessible in ${theme}`, async ({ page }) => {
		test.setTimeout(60_000);
		await open(page);
		if (theme === 'negative') {
			await page.getByRole('button', { name: 'Dark', exact: true }).click();
			await expect(page.locator('html')).toHaveAttribute('data-blueprint', 'negative');
		}
		const scan = async (state: string) =>
			expect(
				(await new AxeBuilder({ page }).analyze()).violations.map(
					({ id, nodes }) => id + ': ' + nodes[0]!.html.slice(0, 160)
				),
				state
			).toEqual([]);
		await follow(page, 'vout');
		await mode(page, 'Continuity').click();
		await page.getByRole('button', { name: 'Outputs', exact: true }).click();
		await expect(page.locator('.slot .net-on').first()).toBeVisible();
		await scan('every net, outputs open');
		await page.locator('#parts-toggle').click();
		await expect(page.getByRole('searchbox')).toBeVisible();
		await scan('parts');
		await page.locator('#sheet-toggle').click();
		await expect(page.getByRole('switch', { name: 'Auto sheet' })).toBeVisible();
		await scan('sheet');
		await mode(page, 'JSON').click();
		const json = page.getByRole('textbox', { name: 'JSON source' });
		await expect(json).toHaveValue(/"10 k"/);
		await json.fill((await json.inputValue()).replace('"10 k"', '"22 k"'));
		await expect(page.getByRole('region', { name: 'Draft' })).toContainText('Values and labels');
		await scan('a draft');
		await mode(page, 'schemd').click();
		await source(page).fill(FILTER.replace('"1 nF"', '"47 nF"'));
		await mode(page, 'JSON').click();
		await expect(page.getByRole('region', { name: 'Draft' })).toContainText('Your source changed');
		await scan('a draft older than the source');
	});
