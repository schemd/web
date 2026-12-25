import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { LAB_IDS } from '../src/lib/labs/ids';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => {
	failOnClientErrors(page);
});

const source = (page: Page) => page.locator('.bench .source textarea').first();
/** The draft that this browser stores for a lab. */
const kept = (page: Page, id: string) =>
	page.evaluate(
		(key) => JSON.parse(localStorage.getItem('schemd:lab:' + key) ?? '{}').source as string,
		id
	);
/** Whether a part and its label are wholly inside the drawing's pane. */
const visible = (id: string) => {
	const pane = document.querySelector('.stage .paper')!.getBoundingClientRect();
	const part = document.querySelector(`.stage [data-node-id="${id}"]`)!.getBoundingClientRect();
	return (
		part.left >= pane.left - 1 &&
		part.right <= pane.right + 1 &&
		part.top >= pane.top - 1 &&
		part.bottom <= pane.bottom + 1
	);
};
const LINKED = `//! run 5 ms step 5 us
source:V1 "5 V 1 kHz" at (80,140) #blue [type=voltage-pulse orientation=down]
resistor:R1 "1 kΩ" at (260,80) #amber
capacitor:C1 "100 nF" at (420,160) #cyan [orientation=down]
ground:G at (260,280) #slate
V1.positive -> R1.in #blue [ortho net=IN]
R1.out -> C1.in #cyan [ortho net=OUT]
V1.negative -> G.in #slate [ortho]
C1.out -> G.in #slate [ortho]`;
const reading = (page: Page, name: string) =>
	page.locator('.lens dl > div').filter({ hasText: name }).locator('dd');
async function open(page: Page, id: string, locale = '') {
	await page.goto(`${locale}/simulations/latest/${id}`);
	await ran(page);
}
/** The results on the page belong to the source in the editor. */
const ran = (page: Page) =>
	expect(page.locator('.bench')).toHaveAttribute('data-state', 'current', { timeout: 15_000 });
const problems = (page: Page) => page.locator('.source .problem');
const linkTo = (text: string) =>
	'/simulations/latest/new?lab=' + Buffer.from(text).toString('base64url');

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('a lab shows its source, its nets and its drawing', async ({ page }) => {
		await page.goto('/simulations/latest/rc');
		await expect(source(page)).toBeVisible();
		await expect(source(page)).toHaveValue(/R1\.out -> OUT\.node/);
		await expect(page.locator('.nets [data-net] b').filter({ hasText: /^OUT$/ })).toBeVisible();
		await expect(page.locator('.drawing [data-node-id="R1"]')).toBeVisible();
	});
	test('a circuit from a link never shows the drawing of another one', async ({ page }) => {
		await page.goto(linkTo(LINKED));
		await expect(source(page)).toHaveValue(LINKED);
		await expect(page.locator('.drawing svg')).toHaveCount(0);
		await expect(page.locator('.drawing')).toContainText(
			'The drawing appears after your browser has run this source.'
		);
		await expect(page.locator('body')).not.toContainText('TANK');
	});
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
		const problem = problems(page);
		for (;;) {
			const change = page.locator('.words .btn.primary');
			if (await change.count()) {
				const before = await source(page).inputValue();
				await change.click();
				await expect(source(page)).not.toHaveValue(before);
				await ran(page);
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
	const moved = await source(page).inputValue();
	await page.getByRole('button', { name: 'Reset' }).click();
	await expect(amplitude).toHaveText(before!);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(source(page)).toHaveValue(moved);
});

test('a broken source names its line and keeps the last drawing', async ({ page }) => {
	await open(page, 'rc');
	const whole = await source(page).inputValue();
	await source(page).fill(whole.replace('resistor:R1', 'resistr:R1'));
	await expect(problems(page)).toBeVisible();
	expect((await problems(page).innerText()).match(/Line \d/g)).toHaveLength(1);
	await expect(page.locator('.bench')).toHaveAttribute('data-state', 'failed');
	await expect(page.locator('.drawing')).toContainText('This source does not run');
	await expect(page.getByRole('button', { name: 'Keep this run' })).toBeDisabled();
	await expect(page.locator('.drawing [data-node-id="R1"]')).toBeVisible();
	await source(page).fill(whole);
	await ran(page);
	await expect(problems(page)).toHaveCount(0);
});

test('an answer and a kept run stay in this browser', async ({ page }) => {
	await open(page, 'rc');
	await page.getByRole('button', { name: 'Keep this run' }).click();
	await page.reload();
	await ran(page);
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
	await expect(problems(page)).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Quantum state' })).toHaveCount(0);
	const sent: string[] = [];
	page.on('request', (request) => sent.push(request.url() + (request.postData() ?? '')));
	const text = (await source(page).inputValue()) + '\n// private-marker\n';
	await source(page).fill(text);
	await ran(page);
	await expect.poll(() => kept(page, 'new')).toBe(text);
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

test('every view of an own circuit opens, also after the circuit is replaced', async ({ page }) => {
	await open(page, 'new');
	const gates = `//! run 1 us
clock:A "2 MHz" at (80,80) #blue
not:N "n" at (240,80) #purple
port:Q at (400,80) #blue
A.out -> N.in1 #blue [ortho net=A]
N.out1 -> Q.in #blue [ortho net=Q]`;
	for (const text of [undefined, LINKED, gates]) {
		if (text) {
			await source(page).fill(text);
			await ran(page);
			await expect(problems(page)).toHaveCount(0);
		}
		const tabs = page.locator('.lens .tabs > button[aria-pressed]');
		expect(await tabs.count()).toBeGreaterThan(1);
		for (const tab of await tabs.all()) {
			await tab.click();
			await expect(tab).toHaveAttribute('aria-pressed', 'true');
		}
		await expect(page.getByRole('button', { name: 'Sweep' })).toHaveCount(0);
		await page.locator('.lens .tabs > button').first().click();
	}
});

test('a link shows its own circuit, and both drafts survive it', async ({ page }) => {
	await open(page, 'new');
	const own = (await source(page).inputValue()) + '\n// my draft';
	await source(page).fill(own);
	/* No wait: leaving the page must store what the timer has not stored yet. */
	await page.goto(linkTo(LINKED));
	await expect(source(page)).toHaveValue(LINKED);
	await ran(page);
	await expect(page.locator('.drawing [data-node-id="R1"]')).toBeVisible();
	const changed = LINKED.replace('1 kΩ', '2 kΩ');
	await source(page).fill(changed);
	await ran(page);
	await page.reload();
	await expect(source(page)).toHaveValue(LINKED);
	await page.getByRole('button', { name: 'Open your version' }).click();
	await expect(source(page)).toHaveValue(changed);
	await page.getByRole('link', { name: 'Run your own circuit' }).click();
	await expect(source(page)).toHaveValue(own);
});

test('an old link keeps its circuit, and an unreadable one says so', async ({ page }) => {
	await page.goto(linkTo(JSON.stringify({ id: 'mine', title: 'Mine', source: LINKED })));
	await expect(source(page)).toHaveValue(LINKED);
	await expect(page.locator('.source')).toContainText('earlier lab builder');
	await ran(page);
	await expect(problems(page)).toHaveCount(0);
	await page.goto(linkTo('{"id":"mine"}'));
	await expect(page.locator('.source')).toContainText('does not hold a circuit');
	await expect(source(page)).toHaveValue(/TANK/);
});

test('a step and a fault leave the changes of the reader alone', async ({ page }) => {
	await open(page, 'rc');
	const next = page.getByRole('button', { name: 'Next step' });
	const change = page.locator('.words .btn.primary');
	while (!(await change.count())) await next.click();
	const own = (await source(page).inputValue()) + '\n// mine';
	await source(page).fill(own);
	await change.click();
	await expect(source(page)).toHaveValue(/\/\/ mine$/);
	const more = (await source(page).inputValue()) + ' too';
	await source(page).fill(more);
	await page.getByRole('button', { name: 'Put the line back' }).click();
	await expect(source(page)).toHaveValue(own + ' too');

	await page.getByRole('button', { name: 'Find the fault' }).click();
	await page.getByRole('button', { name: 'Put this fault in' }).first().click();
	await expect(source(page)).not.toHaveValue(/mine/);
	await expect.poll(() => kept(page, 'rc')).toBe(own + ' too');
	await page.getByRole('button', { name: 'Back to your source' }).click();
	await expect(source(page)).toHaveValue(own + ' too');
});

test('a change that no longer fits says so and shows itself on the lab source', async ({
	page
}) => {
	await open(page, 'rc');
	const next = page.getByRole('button', { name: 'Next step' });
	while (!(await page.locator('.words .diff').count())) await next.click();
	const own = LINKED + '\n// mine';
	await source(page).fill(own);
	await expect(page.locator('.words')).toContainText('does not fit your source');
	await page.getByRole('button', { name: 'Show it on the source of this lab' }).click();
	await expect(source(page)).not.toHaveValue(/mine/);
	await page.getByRole('button', { name: 'Back to your source' }).click();
	await expect(source(page)).toHaveValue(own);
});

test('the playground opens the source that the editor holds', async ({ page }) => {
	await open(page, 'rc');
	const early: string[] = [];
	page.on('request', (request) => early.push(request.url()));
	const text = (await source(page).inputValue()) + '\n// edited here';
	await source(page).fill(text);
	const link = page.getByRole('link', { name: 'Open the source in the playground' });
	await link.hover();
	await ran(page);
	expect(early.filter((address) => address.includes('playground'))).toEqual([]);
	const code = new URL((await link.getAttribute('href'))!, page.url()).searchParams.get('code')!;
	expect(Buffer.from(code, 'base64url').toString()).toBe(text);
	await source(page).fill(text + '\n// ' + 'x'.repeat(16_000));
	await expect(link).toHaveCount(0);
	await expect(page.locator('header nav')).toContainText(['This source is too long']);
});

test('an edit ends a sweep of the old source and is measured at once', async ({ page }) => {
	await open(page, 'rc');
	await page.locator('.lens .tabs').getByRole('button', { name: 'Sweep' }).click();
	const run = page.locator('.sweep form button');
	await run.click();
	await source(page).fill((await source(page).inputValue()).replace('"1 V', '"2 V'));
	await ran(page);
	await expect(run).toBeEnabled();
	await expect(page.locator('.sweep .plot')).toHaveCount(0);
	await run.click();
	await expect(page.locator('.sweep .plot')).toBeVisible({ timeout: 20_000 });
});

test('a dense drawing opens readable, and arrow keys reach both ends', async ({ page }) => {
	await open(page, 'uart');
	const pane = page.getByRole('group', { name: /^Drawing of the circuit/ });
	const size = () =>
		pane.evaluate((node) => {
			const heights = [...node.querySelectorAll('.ink [data-node-id] text')].map(
				(text) =>
					parseFloat(getComputedStyle(text).fontSize) * (text as SVGTextElement).getScreenCTM()!.a
			);
			return heights.sort((one, other) => one - other)[Math.floor(heights.length / 2)]!;
		});
	await expect.poll(size).toBeGreaterThan(7.5);
	const net = page.locator('.nets [data-net][aria-pressed="true"]');
	const followed = await net.getAttribute('data-net');
	const inside = (id: string) =>
		pane.evaluate((node, part) => {
			const [box, own] = [
				node.querySelector(`.ink [data-node-id="${part}"]`)!.getBoundingClientRect(),
				node.getBoundingClientRect()
			];
			return box.left >= own.left - 1 && box.right <= own.right + 1;
		}, id);
	const ends = await pane.evaluate((node) => {
		const parts = [...node.querySelectorAll('.ink [data-node-id]')].map((part) => ({
			id: part.getAttribute('data-node-id')!,
			at: part.getBoundingClientRect().left
		}));
		parts.sort((one, other) => one.at - other.at);
		return [parts[0]!.id, parts.at(-1)!.id];
	});
	await pane.focus();
	for (const [key, id] of [
		['ArrowLeft', ends[0]!],
		['ArrowRight', ends[1]!]
	] as const) {
		for (let i = 0; i < 25; i += 1) await page.keyboard.press(key);
		await expect.poll(() => inside(id)).toBe(true);
	}
	await expect(net).toHaveAttribute('data-net', followed!);
	await page.keyboard.press('0');
	for (const id of ends) await expect.poll(() => inside(id)).toBe(true);
	/* Hundreds of wires are not hundreds of tab stops. */
	await expect(pane.locator('.ink [tabindex="0"]')).toHaveCount(0);
});

test.describe('on a phone', () => {
	test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
	test('the index begins with the list', async ({ page }) => {
		await page.goto('/simulations/latest');
		await expect(page.locator('.map-node').first()).toBeHidden();
		expect((await page.locator('#list').boundingBox())!.y).toBeLessThan(700);
		await page.getByRole('button', { name: 'Show the map of all labs' }).click();
		await expect(page.locator('.map-node').first()).toBeVisible();
	});
	test('a part leads to its line, by finger and by key', async ({ page }) => {
		await open(page, 'rc');
		const pane = page.locator('.panes');
		await pane.getByRole('button', { name: 'Circuit' }).tap();
		await expect(source(page)).toBeHidden();
		await page.locator('.drawing .ink [data-node-id="C1"]').tap();
		await expect(source(page)).toBeInViewport();
		await expect(source(page)).not.toBeFocused();
		await source(page).fill('resistr:R1 "1 kΩ" at (80,80)');
		await pane.getByRole('button', { name: 'Circuit' }).tap();
		const line = page.locator('.elsewhere').getByRole('button', { name: 'Line 1' });
		await line.focus();
		await page.keyboard.press('Enter');
		await expect(source(page)).toBeFocused();
	});
	test('one finger moves a dense drawing', async ({ page }) => {
		await open(page, 'uart');
		await page.locator('.panes').getByRole('button', { name: 'Circuit' }).tap();
		const pane = page.getByRole('group', { name: /^Drawing of the circuit/ });
		await pane.scrollIntoViewIfNeeded();
		await page.waitForTimeout(400);
		const view = () => pane.locator('.over').getAttribute('viewBox');
		const before = await view();
		const box = (await pane.boundingBox())!;
		const touch = await page.context().newCDPSession(page);
		const at = (x: number) => [{ x: box.x + x, y: box.y + box.height / 2 }];
		await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(250) });
		for (const x of [200, 150, 100])
			await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x) });
		await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		const moved = await view();
		expect(Number(moved!.split(' ')[0]) - Number(before!.split(' ')[0])).toBeGreaterThan(100);
	});
});

test('two tabs with different labs keep the work of both', async ({ page, context }) => {
	await open(page, 'rc');
	const other = await context.newPage();
	await open(other, 'wien');
	const mine = async (tab: Page, id: string) => {
		const text = (await source(tab).inputValue()) + `\n// ${id} is mine`;
		await source(tab).fill(text);
		await expect.poll(() => kept(tab, id)).toBe(text);
		return text;
	};
	const wien = await mine(other, 'wien');
	const rc = await mine(page, 'rc');
	expect(await kept(page, 'wien')).toBe(wien);
	await Promise.all([page.reload(), other.reload()]);
	await expect(source(page)).toHaveValue(rc);
	await expect(source(other)).toHaveValue(wien);
	/* The board that lists the labs reads the same records. */
	expect(
		await page.evaluate(() =>
			Object.keys(localStorage)
				.filter((key) => key.startsWith('schemd:lab:'))
				.sort()
		)
	).toEqual(['schemd:lab:rc', 'schemd:lab:wien']);
});

test('two tabs with the same lab lose neither version', async ({ page, context }) => {
	await open(page, 'rc');
	const other = await context.newPage();
	await open(other, 'rc');
	const start = await source(page).inputValue();
	await source(other).fill(start + '\n// from the other tab');
	await expect.poll(() => kept(other, 'rc')).toContain('from the other tab');
	/* This tab still shows the first source. Its change replaces a version that it never showed. */
	await source(page).fill(start + '\n// from this tab');
	await expect.poll(() => kept(page, 'rc')).toContain('from this tab');
	const notes = await page.evaluate(
		() => JSON.parse(localStorage.getItem('schemd:lab:rc')!).notes as { source: string }[]
	);
	expect(notes.map((note) => note.source)).toEqual([start + '\n// from the other tab']);
});

test('the engine tab always shows the engine of the present circuit', async ({ page }) => {
	await open(page, 'new');
	const pane = page.locator('.bench .source');
	const shown = () => pane.locator('textarea').inputValue();
	await source(page).fill(`prepare:A at (80,120) #blue
hadamard:H "H" at (240,120) #blue
measure:M at (400,120) #rose
A.out -> H.in #blue [quantum]
H.out -> M.in #blue [quantum]`);
	await expect(pane.getByRole('button', { name: 'OpenQASM' })).toBeVisible();
	await pane.getByRole('button', { name: 'Engine' }).click();
	await expect.poll(shown).toContain('runQuantum');
	await pane.getByRole('button', { name: 'Reset' }).click();
	await expect.poll(shown).toContain('runCircuit');
	expect(await shown()).not.toContain('runQuantum');
	/* No cable ends at a line of TypeScript. */
	await expect
		.poll(() =>
			page.evaluate(() => {
				const strip = document.querySelector('[data-strip]')!.getBoundingClientRect();
				return [...document.querySelectorAll('.cables g')].filter(
					(cable) => cable.getBoundingClientRect().left < strip.left
				).length;
			})
		)
		.toBe(0);
	await pane.getByRole('button', { name: 'Undo' }).click();
	await expect.poll(shown).toContain('runQuantum');
	await pane.getByRole('button', { name: 'schemd' }).click();
	await expect.poll(shown).toContain('prepare:A');
	await expect(page.locator('.cables g').first()).toBeAttached();
	await pane.getByRole('button', { name: 'Engine' }).click();
	await expect.poll(shown).toContain('runQuantum');
});

for (const size of [
	{ width: 1280, height: 780 },
	{ width: 375, height: 812 }
])
	test(`a step shows what its text names at ${size.width} px`, async ({ page }) => {
		await page.setViewportSize(size);
		for (const [id, part] of [
			['uart', 'D7'],
			['adder', 'X0'],
			['pid', 'SET'],
			['teleport', 'MSG']
		] as const) {
			await open(page, id);
			await expect
				.poll(() => page.evaluate(visible, part), { message: `${id} ${part}` })
				.toBe(true);
		}
	});

test('compound arithmetic in a value blocks saving and marks the part missing in SPICE', async ({
	page
}) => {
	await open(page, 'rc');
	const original = await source(page).inputValue();
	for (const expr of ['5 kΩ+2 kΩ', '5 kΩ + 2 kΩ', '10 kΩ-5 kΩ', '5 kΩ+R2', '5 kΩ 2 kΩ']) {
		await source(page).fill(original.replace('10 kΩ', expr));
		await expect(problems(page)).toBeVisible();
		await expect(page.getByRole('button', { name: 'Keep this run' })).toBeDisabled();
		await expect(reading(page, 'Output amplitude')).toHaveText('–');
		await page.locator('.source .tabs').getByRole('button', { name: 'SPICE' }).click();
		await expect(page.locator('.source .gap')).toContainText('R1');
		await page.locator('.source .tabs').getByRole('button', { name: 'schemd' }).click();
	}
});

test('the engine tab asks again after a failed load', async ({ page }) => {
	await open(page, 'rc');
	const pane = page.locator('.source');
	const tab = (name: string) => pane.getByRole('button', { name, exact: true });
	const address = '**/api/lab-engine/circuit';
	await page.route(address, (route) => route.fulfill({ contentType: 'text/plain', body: '' }));
	const failed = page.waitForResponse(address);
	await tab('Engine').click();
	await failed;
	await page.unroute(address);
	await tab('schemd').click();
	await tab('Engine').click();
	await expect.poll(() => pane.locator('textarea').inputValue()).toContain('runCircuit');
});

test('an input button keeps a label that holds brackets', async ({ page }) => {
	await open(page, 'new');
	const text = (option: string) => `logic:A "D[0]" at (100,100) #blue${option}
port:Z at (360,100) #blue
A.out -> Z.in #blue [net=Y]`;
	await source(page).fill(text(''));
	const button = page.getByRole('button', { name: /^A\s*[01]$/ });
	await expect(button).toBeVisible();
	await button.click();
	await expect(source(page)).toHaveValue(text(' [type=high]'));
	await expect(button).toHaveAttribute('aria-pressed', 'true');
	await button.click();
	await expect(source(page)).toHaveValue(text(' [type=low]'));
	await expect(button).toHaveAttribute('aria-pressed', 'false');
});

test('a port may be named after a voltage', async ({ page }) => {
	await open(page, 'rc');
	const before = await reading(page, 'Output amplitude').textContent();
	const original = await source(page).inputValue();
	await source(page).fill(original.replace('to the next stage', '5 V / 2 A'));
	await expect(source(page)).toHaveValue(/5 V \/ 2 A/);
	await ran(page);
	await expect(reading(page, 'Output amplitude')).toHaveText(before!);
	await expect(problems(page)).toBeHidden();
});
