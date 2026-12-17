import { expect, test } from '@playwright/test';
import { failOnClientErrors } from './support';

test.beforeEach(({ page }) => failOnClientErrors(page));

test('gallery search narrows the catalogue and keeps docs separate from the drawing', async ({
	page
}) => {
	await page.goto('/examples');
	const search = page.getByRole('searchbox', { name: 'Search diagrams' });
	const sample = page.locator('.sample').first();
	const title = await sample.getByRole('heading').innerText();
	await search.fill('not-an-existing-example-123');
	await page.getByRole('button', { name: 'Reset filters' }).click();
	await expect(search).toHaveValue('');
	await search.fill(title);
	await expect(sample.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', /\/docs\//);
	await expect(sample.getByRole('link', { name: 'Open ' + title })).toHaveAttribute(
		'href',
		/\/playground\//
	);
	await sample.locator('.drawing').evaluate((e) => e.scrollIntoView({ block: 'center' }));
	const box = await sample.locator('.drawing').boundingBox();
	await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await expect(page).toHaveURL(/\/playground\/.*code=/);
});

test('reading mode gives the article the full page and restores the preview', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/docs/latest/overview');
	const mode = page.getByRole('button', { name: 'Reading mode' });
	const slider = page.getByRole('slider', { name: 'Preview width' });
	await slider.press('ArrowRight');
	const width = await slider.inputValue();
	await mode.click();
	await expect(page.locator('.doc-rail')).toBeHidden();
	await mode.click();
	await expect(page.locator('.doc-rail')).toBeVisible();
	await expect(slider).toHaveValue(width);
});

test('inspector selects the right line and protects an edited draft from stale results', async ({
	page
}) => {
	await page.goto('/inspector/latest');
	const editor = page.getByRole('textbox', { name: 'schemd source editor' });
	const line = page.locator('.lex button').nth(1);
	await line.click();
	await expect(editor).toBeFocused();
	expect(
		await editor.evaluate((e: HTMLTextAreaElement) =>
			e.value.slice(e.selectionStart, e.selectionEnd)
		)
	).toBe((await editor.inputValue()).split('\n')[1]);
	await editor.fill('// work in progress');
	await expect(line).toBeDisabled();
	await page.getByRole('button', { name: /Format/ }).click();
	await expect(page.getByRole('button', { name: 'Load in editor' }).first()).toBeDisabled();
});

test('revisions scroll in both directions until unlinked', async ({ page }) => {
	// On a short screen both starter revisions extend beyond their panes.
	await page.setViewportSize({ width: 1280, height: 550 });
	await page.goto('/diff/latest');
	const a = page.getByRole('textbox', { name: 'Before revision source' });
	const b = page.getByRole('textbox', { name: 'After revision source' });
	await expect(page.locator('.dot-paper svg').first()).toBeVisible();
	const scroll = (field: typeof a, top: number) =>
		field.evaluate((e, n) => {
			e.scrollTop = n;
		}, top);
	for (const field of [a, b])
		expect(await field.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeGreaterThan(30);
	await scroll(a, 30);
	await expect(b).toHaveJSProperty('scrollTop', 30);
	await scroll(b, 5);
	await expect(a).toHaveJSProperty('scrollTop', 5);
	await page.getByRole('checkbox', { name: 'Sync scrolling' }).uncheck();
	await scroll(b, 0);
	await expect(b).toHaveJSProperty('scrollTop', 0);
	await expect(a).toHaveJSProperty('scrollTop', 5);
});

test('landing drawings keep their full source and authored sheet in playground links', async ({
	page
}, info) => {
	await page.goto('/');
	const section = page.getByRole('region', { name: 'What it draws' });
	const choices = section.getByRole('group', { name: 'What it draws' }).getByRole('button');
	await expect(choices).toHaveCount(5);
	const source = section.locator('textarea');
	await expect(source).toHaveValue(/^flipflop:FF.*$/);
	const firstLine = section.locator('.gutter-line').first();
	await expect(firstLine).toHaveText('3');
	await section.getByRole('button', { name: 'Full source' }).click();
	await expect(firstLine).toHaveText('1');
	for (const choice of await choices.all()) {
		await choice.click();
		await expect(choice).toHaveAttribute('aria-pressed', 'true');
		await expect(section.locator('.sheet-view svg')).toBeVisible();
		const target = new URL(
			await section.getByRole('link', { name: 'Open in playground' }).getAttribute('href')!,
			page.url()
		);
		expect(target.pathname).toMatch(/^\/playground\//);
		const code = Buffer.from(target.searchParams.get('code')!, 'base64url').toString();
		expect(code).toContain('\n');
		await expect(source).toHaveValue(code);
		expect(await section.locator('.sheet-view svg').getAttribute('viewBox')).toBe(
			['0', '0', target.searchParams.get('w'), target.searchParams.get('h')].join(' ')
		);
	}
	await section.getByRole('button', { name: 'Collapse source' }).click();
	await choices.nth(3).click();
	await section.getByRole('button', { name: '0.8', exact: true }).click();
	await expect(section.getByRole('button', { name: '0.8', exact: true })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	await choices.nth(1).click();
	await expect(source).toHaveValue(/^prepare:Q0/);
	await expect(section.getByRole('group', { name: 'Compare releases' })).toHaveCount(0);
	await info.attach('examples.png', { body: await section.screenshot(), contentType: 'image/png' });
});

test('phone drawing selector wraps both ways and preserves the chosen example', async ({
	page
}) => {
	await page.setViewportSize({ width: 360, height: 800 });
	await page.goto('/');
	const section = page.getByRole('region', { name: 'What it draws' });
	await section.getByRole('button', { name: 'Previous', exact: true }).click();
	await expect(section.locator('textarea')).toHaveValue(/^A\.out/);
	await section.getByRole('button', { name: 'Next', exact: true }).click();
	await expect(section.locator('textarea')).toHaveValue(/^flipflop:FF/);
	await section.getByRole('combobox').selectOption({ index: 2 });
	await expect(section.locator('textarea')).toHaveValue(/^API\.right/);
});

for (const path of ['/examples', '/templates']) {
	test(
		path + ' previews browse the filtered set and keep source, drawing and playground in sync',
		async ({ page }) => {
			await page.goto(path);
			const filter = page.locator('.filters select');
			await filter.selectOption({ index: 1 });
			const samples = page.locator('.sample');
			const count = await samples.count();
			expect(count).toBeGreaterThan(1);
			const opener = samples.first().getByRole('button');
			const firstHref = await samples.first().locator('a.open').getAttribute('href');
			const lastHref = await samples.last().locator('a.open').getAttribute('href');
			await opener.click();
			const dialog = page.getByRole('dialog');
			await expect(dialog.locator('.large svg')).toBeVisible();
			const open = dialog.getByRole('link', { name: 'Open in playground' });
			await expect(open).toHaveAttribute('href', firstHref!);
			await page.keyboard.press('ArrowLeft');
			await expect(open).toHaveAttribute('href', lastHref!);
			await dialog.getByRole('button', { name: 'View source' }).click();
			const code = new URL(lastHref!, page.url()).searchParams.get('code')!;
			await expect(dialog.getByRole('textbox')).toHaveValue(
				Buffer.from(code, 'base64url').toString()
			);
			await expect(dialog.locator('.gutter-line').first()).toHaveText('1');
			await dialog.getByRole('button', { name: 'Next' }).click();
			await expect(open).toHaveAttribute('href', firstHref!);
			await page.keyboard.press('Escape');
			await expect(dialog).toBeHidden();
			await expect(opener).toBeFocused();
			await expect(samples).toHaveCount(count);
		}
	);
}

test('desktop tools dismiss with Escape and the footer returns to the start', async ({
	page
}, info) => {
	await page.setViewportSize({ width: 1440, height: 960 });
	await page.goto('/');
	const nav = page.getByRole('navigation', { name: 'Primary' });
	const tools = nav.locator('summary');
	await tools.focus();
	await page.keyboard.press('Enter');
	const inspector = nav.getByRole('link', { name: 'Inspector' });
	await expect(inspector).toHaveAttribute('href', /^\/inspector\//);
	await inspector.focus();
	await page.keyboard.press('Escape');
	await expect(tools).toBeFocused();
	await expect(inspector).toBeHidden();
	const footer = page.getByRole('contentinfo');
	await expect(footer.getByRole('link', { name: '@schemd/json' })).toHaveAttribute(
		'href',
		'/packages/json'
	);
	await info.attach('footer.png', { body: await footer.screenshot(), contentType: 'image/png' });
	await footer.getByRole('link', { name: 'Back to top' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toBeInViewport();
	await expect(page.locator('#main')).toBeFocused();
});
