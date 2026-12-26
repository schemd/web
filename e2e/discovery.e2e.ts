import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { DEFAULT_LOCALE, hasLocalizedDocs, LANGUAGES } from '../src/lib/i18n/locales.ts';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { readSitemaps } from './sitemap';

const newestLine = (folder: string) =>
	readdirSync(folder, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name))
		.map((entry) => entry.name)
		.sort((left, right) =>
			right.localeCompare(left, undefined, { numeric: true, sensitivity: 'base' })
		)[0]!;
const guidesIn = (folder: string) =>
	readdirSync(folder)
		.filter((name) => name.endsWith('.md'))
		.map((name) => name.slice(0, -3));

const CURRENT_DOC_LINE = newestLine('src/lib/content/schemd');
const PACKAGE_DOCS = 'src/lib/content/packages';
/** `<library>/<line>/<topic>` for each guide of the newest release of a package. */
const PACKAGE_GUIDES = readdirSync(PACKAGE_DOCS, { withFileTypes: true })
	.filter(({ name }) => !LANGUAGES.some(({ code }) => code === name))
	.filter((entry) => entry.isDirectory())
	.flatMap(({ name }) => {
		const line = newestLine(join(PACKAGE_DOCS, name));
		return guidesIn(join(PACKAGE_DOCS, name, line)).map((topic) => `${name}/${line}/${topic}`);
	});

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
		if (entry.slug !== 'core') {
			const library = entry.slug === 'core-rs' ? 'rust' : entry.slug;
			const guides = PACKAGE_GUIDES.filter((guide) => guide.startsWith(library + '/'));
			expect(guides.length).toBeGreaterThan(0);
			for (const guide of guides)
				await expect(
					page.locator(`nav[aria-labelledby=guides] a[href="/docs/${guide}"]`)
				).toHaveCount(1);
		}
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
	for (const path of ['/fr/guides', '/fr/guides/circuitikz-to-svg']) {
		await page.goto(path + '/?ref=docs');
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', origin + path);
		await expect(page.locator('link[hreflang=en]')).toHaveAttribute('href', origin + path.slice(3));
	}
	await expect(page.locator('meta[name=description]')).toHaveAttribute(
		'content',
		await page.locator('article .lead').innerText()
	);
	await expect(page.locator('h1')).toHaveText('Convertir CircuiTikZ en SVG');
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		origin + '/fr/guides/circuitikz-to-svg'
	);
	expect((await request.get('/guides/missing')).status()).toBe(404);
});

test('only document state excludes a workspace from search', async ({ page, request }) => {
	const { origin, xml } = await readSitemaps(request);
	const version = xml.match(/<loc>https?:\/\/[^/]+\/playground\/([0-9.]+)<\/loc>/)![1]!;
	for (const [tool, suffix, state] of [
		[
			'playground',
			'',
			['code=YWJj&w=auto', 'engine=rust', 'w=500', 'json=e30', 'tex=YWJj', 'copy=1']
		],
		['inspector', '', ['code=YWJj']],
		['simulations', '/new', ['lab=e30']]
	] as const) {
		const current = origin + '/' + tool + '/' + version + suffix;
		const historical = origin + '/' + tool + '/0.3.2' + suffix;
		expect(xml).toContain('<loc>' + current + '</loc>');
		for (const url of [current, current + '?ref=docs', historical + '?utm_source=readme']) {
			expect((await page.goto(url))?.status()).toBe(200);
			await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,/);
			await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', current);
		}
		for (const query of state) {
			const url = historical + '?' + query;
			expect((await page.goto(url))?.status()).toBe(200);
			await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^noindex,/);
			await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', url);
			await expect(page.locator('link[hreflang]')).toHaveCount(0);
			await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', current);
		}
	}
	expect((await request.get('/sitemap-unknown.xml')).status()).toBe(404);
	expect((await request.get('/docs/latest/overview', { maxRedirects: 0 })).status()).toBe(307);
});

test('docs sitemap lists only the current documentation line and all Rust guides', async ({
	page,
	request
}) => {
	const response = await request.get('/sitemap-docs.xml');
	expect(response.status()).toBe(200);
	const origin = new URL(response.url()).origin;
	const docsXml = await response.text();
	const actual = Array.from(
		docsXml.matchAll(/<loc>([^<]+)<\/loc>/g),
		(match) => new URL(match[1]!).pathname
	).sort();
	const slugs = guidesIn(join('src/lib/content/schemd', CURRENT_DOC_LINE));
	const expected = [
		...slugs.flatMap((slug) =>
			LANGUAGES.filter(({ code }) => hasLocalizedDocs(code, CURRENT_DOC_LINE)).map(({ code }) => {
				const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
				return `${prefix}/docs/${CURRENT_DOC_LINE}/${slug}`;
			})
		),
		...PACKAGE_GUIDES.flatMap((guide) =>
			LANGUAGES.map(({ code }) => {
				const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
				return `${prefix}/docs/${guide}`;
			})
		)
	].sort();
	expect(actual).toEqual(expected);

	await page.goto('/docs/1.8/overview');
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^noindex,/);
	await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
		'href',
		origin + '/docs/1.8/overview'
	);
	await page.goto(`/docs/${CURRENT_DOC_LINE}/overview`);
	await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', /^index,/);
});

test('every package guide opens in every language, with its package in the contents', async ({
	page
}) => {
	test.setTimeout(180_000);
	for (const guide of PACKAGE_GUIDES)
		for (const { code } of LANGUAGES) {
			const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
			const path = `${prefix}/docs/${guide}`;
			expect((await page.goto(path))?.status(), path).toBe(200);
			const contents = page.locator('nav.toc.aside');
			await expect(contents.locator(`a[href="${path}"]`), path).toHaveAttribute(
				'aria-current',
				'page'
			);
			await expect(page.locator('article h1'), path).toHaveCount(1);
			await expect(page.locator('article'), path).not.toContainText('schemd-output');
		}
});

test('a short address of a package guide keeps the circuit that was picked', async ({ page }) => {
	for (const [from, to, circuit] of [
		['/docs/rust?example=sallen-key', '/docs/rust/', 'sallen-key'],
		['/docs/rust/0.2?example=sallen-key', '/docs/rust/0.2/', 'sallen-key'],
		['/es/docs/spice/latest?example=divider', '/es/docs/spice/', 'divider']
	] as const) {
		await page.goto(from);
		expect(page.url(), from).toContain(to);
		expect(page.url(), from).toMatch(new RegExp(`/getting-started\\?example=${circuit}$`));
		await expect(page.locator('.after').getByRole('combobox').first(), from).toHaveValue(circuit);
	}
});

test('older addresses of the crate guides lead to the package guides', async ({ request }) => {
	for (const [from, to] of [
		[
			'/docs/rust/latest/kicad?example=board',
			/\/docs\/kicad\/[\d.]+\/getting-started\?example=board$/
		],
		['/docs/rust/latest/spice', /\/docs\/spice\/[\d.]+\/getting-started$/],
		['/es/docs/rust/0.2/spice', /\/es\/docs\/spice\/[\d.]+\/getting-started$/],
		['/docs/rust/latest/builder', /\/docs\/rust\/[\d.]+\/builder$/],
		['/docs/mcp', /\/docs\/mcp\/[\d.]+\/setup$/]
	] as const) {
		const response = await request.get(from);
		expect(response.status(), from).toBe(200);
		expect(response.url(), from).toMatch(to);
	}
	expect((await request.get('/docs/json/latest/not-a-guide')).status()).toBe(404);
	expect((await request.get('/docs/not-a-package/latest/setup')).status()).toBe(404);
});

test('the API reference link of a guide opens the reference without scripts', async ({ page }) => {
	const first = page.locator('#pkg-api section').first().locator('.listing').first();
	for (const [guide, link] of [
		['/docs/rust/latest/getting-started', 'API reference'],
		['/docs/json/latest/getting-started', 'API reference'],
		['/fr/docs/mcp/latest/setup', 'Référence API']
	] as const) {
		await page.goto(guide);
		await page.locator('main').getByRole('link', { name: link, exact: true }).click();
		await expect(page, guide).toHaveURL(/#pkg-api$/);
		await expect(first, guide).toBeInViewport();
	}
	/* The address works on its own too, and a visit without it starts folded. */
	await page.goto('/packages/spice#pkg-api');
	await expect(first).toBeInViewport();
	await page.goto('/packages/circuitikz');
	await expect(first).toBeHidden();
});
