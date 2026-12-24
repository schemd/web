import { expect, test } from '@playwright/test';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { readSitemaps } from './sitemap';

test.use({ javaScriptEnabled: false });

test('each published package has a crawlable, self-canonical reference with its own identity', async ({
	page
}) => {
	await page.goto('/');
	const origin = new URL(page.url()).origin;
	const links = await page
		.locator('main a')
		.evaluateAll((items) => items.map((item) => item.getAttribute('href')));
	for (const entry of PACKAGES) {
		const path = '/packages/' + entry.slug;
		expect(links).toContain(path);
		expect((await page.goto(path))?.status()).toBe(200);
		await expect(page).toHaveTitle(entry.name + ' · ' + entry.subject + ' | schemd');
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path);
		const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
		const software = ld.map((s) => JSON.parse(s)).find((o) => o['@type'] === 'SoftwareSourceCode');
		const npm = entry.registry === 'npm';
		expect(software).toMatchObject({
			name: entry.name,
			url: origin + path,
			programmingLanguage: npm ? 'TypeScript' : 'Rust',
			codeRepository: 'https://github.com/schemd/' + (npm ? entry.slug : 'core-rs'),
			sameAs: (npm ? 'https://www.npmjs.com/package/' : 'https://crates.io/crates/') + entry.name,
			version: expect.stringMatching(/^\d+\.\d+\.\d+/)
		});
	}
});

test('circuit guides serve examples, source and links before hydration', async ({
	page,
	request
}) => {
	const { origin, xml } = await readSitemaps(request);
	await page.goto('/guides');
	const guides = await page
		.locator('main a[href^="/guides/"]')
		.evaluateAll((items) => items.map((item) => item.getAttribute('href')!));
	expect(guides.length).toBeGreaterThanOrEqual(8);
	for (const path of guides) {
		expect(xml).toContain('<loc>' + origin + path + '</loc>');
		expect((await page.goto(path))?.status()).toBe(200);
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path);
		await expect(page.locator('figure svg')).toBeVisible();
		await expect(page.locator('article pre').first()).toBeVisible();
		await expect(page.locator('article a[href*="/playground/"]')).toHaveAttribute(
			'href',
			/\?code=.+&w=auto/
		);
		const docs = await page.locator('article a[href^="/docs/"]').getAttribute('href');
		expect((await request.get(docs!, { maxRedirects: 0 })).status()).toBe(200);
	}
	await page.goto('/fr/guides/circuitikz-to-svg');
	await expect(page.locator('h1')).toHaveText('Convertir CircuiTikZ en SVG');
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		origin + '/fr/guides/circuitikz-to-svg'
	);
	expect((await request.get('/guides/missing')).status()).toBe(404);
});

test('the public editor and inspector are indexable, shared and historical pages are excluded', async ({
	page,
	request
}) => {
	const { xml } = await readSitemaps(request);
	for (const tool of ['playground', 'inspector']) {
		const current = xml.match(new RegExp('<loc>(https?://[^/]+/' + tool + '/[0-9.]+)</loc>'))![1]!;
		for (const url of [
			current,
			current + '?code=YWJj',
			new URL('/' + tool + '/0.3.2', current).href
		]) {
			expect((await page.goto(url))?.status()).toBe(200);
			await expect(page.locator('meta[name=robots]')).toHaveAttribute(
				'content',
				url === current ? /^index,/ : /^noindex,/
			);
			await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', current);
		}
	}
	expect((await request.get('/sitemap-unknown.xml')).status()).toBe(404);
	expect((await request.get('/docs/latest/overview', { maxRedirects: 0 })).status()).toBe(307);
});
