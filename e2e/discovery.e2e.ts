import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { DEFAULT_LOCALE, hasLocalizedDocs, LANGUAGES } from '../src/lib/i18n/locales.ts';
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { RUST_GUIDES } from '../src/lib/server/rust-topics.ts';
import { readSitemaps } from './sitemap';

const CURRENT_DOC_LINE = readdirSync('src/lib/content/schemd', { withFileTypes: true })
	.filter((entry) => entry.isDirectory() && /^\d+\.\d+$/.test(entry.name))
	.map((entry) => entry.name)
	.sort((left, right) =>
		right.localeCompare(left, undefined, { numeric: true, sensitivity: 'base' })
	)[0]!;
const RUST_DOC_LINE = (
	JSON.parse(readFileSync('src/lib/server/port-snapshot.json', 'utf8')) as {
		repo: string;
		version: string;
	}[]
)
	.find((entry) => entry.repo === 'schemd/core-rs')!
	.version.split('.')
	.slice(0, 2)
	.join('.');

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
		if (entry.slug === 'kicad') {
			const link = page.locator('article a[href$="/kicad"][href*="/docs/rust/"]');
			await expect(link).toHaveAttribute('href', /^\/docs\/rust\/\d+\.\d+\/kicad$/);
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
	const slugs = readdirSync(join('src/lib/content/schemd', CURRENT_DOC_LINE))
		.filter((name) => name.endsWith('.md'))
		.map((name) => name.slice(0, -3));
	const expected = [
		...slugs.flatMap((slug) =>
			LANGUAGES.filter(({ code }) => hasLocalizedDocs(code, CURRENT_DOC_LINE)).map(({ code }) => {
				const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
				return `${prefix}/docs/${CURRENT_DOC_LINE}/${slug}`;
			})
		),
		...RUST_GUIDES.flatMap(([slug]) =>
			LANGUAGES.map(({ code }) => {
				const prefix = code === DEFAULT_LOCALE ? '' : `/${code}`;
				return `${prefix}/docs/rust/${RUST_DOC_LINE}/${slug}`;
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
