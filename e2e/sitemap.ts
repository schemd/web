import { expect, type APIRequestContext } from '@playwright/test';

export async function readSitemaps(request: APIRequestContext) {
	const index = await request.get('/sitemap.xml');
	expect(index.status()).toBe(200);
	const origin = new URL(index.url()).origin;
	const xml = await index.text();
	expect(xml).toContain('<sitemapindex ');
	const maps = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!);
	expect(maps.sort()).toEqual(
		['components', 'docs', 'packages', 'pages'].map((key) => origin + '/sitemap-' + key + '.xml')
	);
	const pages = await Promise.all(
		maps.map(async (url) => {
			const response = await request.get(url);
			expect(response.status()).toBe(200);
			const body = await response.text();
			expect(body).toContain('<urlset ');
			expect(body).toContain('<url><loc>' + origin + '/');
			if (!url.endsWith('-pages.xml')) expect(body).not.toContain('<lastmod>');
			return body;
		})
	);
	return { origin, xml: pages.join('\n') };
}
