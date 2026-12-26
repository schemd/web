import { error } from '@sveltejs/kit';
import { LANGUAGES, hasLocalizedDocs, localized } from '#lib/i18n/index.ts';
import { PACKAGES } from '#lib/packages/catalog.ts';
import { packageHref } from '#lib/package-href.ts';
import { componentIndex } from './components';
import { docManifest } from './docs';
import { getRegistry } from './registry';
import { LIBRARIES } from './library-docs';
import { LAB_IDS } from '#lib/labs/ids.ts';
import { LATEST_DOCUMENTED_VERSION } from './versions';
import { recipes } from './recipes';

interface Entry {
	path: string;
	lastmod?: string;
}

const sections: Record<string, () => Entry[] | Promise<Entry[]>> = {
	packages: () =>
		[
			'/packages',
			'/packages/pipeline',
			'/packages/compatibility',
			'/packages/releases',
			...PACKAGES.map(({ slug }) => packageHref(slug))
		].map((path) => ({ path })),
	docs: () => [
		...LIBRARIES.flatMap(({ library, latest }) =>
			docManifest(`${library}/${latest}`).map(({ slug }) => ({
				path: `/docs/${library}/${latest}/${slug}`
			}))
		),
		...docManifest(LATEST_DOCUMENTED_VERSION).map(({ slug }) => ({
			path: `/docs/${LATEST_DOCUMENTED_VERSION}/${slug}`
		}))
	],
	components: () => [
		{ path: '/components' },
		...componentIndex().map(({ kind }) => ({ path: '/components/' + kind }))
	],
	pages: async () => {
		const { latest, releases } = await getRegistry();
		// Only the release ledger is dated by npm. Omit unknown edit dates.
		const published = releases
			.map((r) => r.publishedAt)
			.filter((at) => at > new Date(0).toISOString())
			.sort()
			.at(-1);
		return [
			{ path: '/changelog', lastmod: published?.slice(0, 10) },
			...[
				'/',
				'/downloads',
				'/examples',
				'/grammar',
				'/templates',
				'/showcase',
				'/tools',
				'/coverage',
				'/conformance',
				'/guides',
				...recipes.map((r) => '/guides/' + r.slug),
				'/playground/' + latest,
				'/inspector/' + latest,
				'/simulations/' + latest,
				'/simulations/' + latest + '/new',
				...LAB_IDS.map((id) => `/simulations/${latest}/${id}`)
			].map((path) => ({ path }))
		];
	}
};

function escapeXml(value: string) {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&apos;');
}

function xml(root: string, body: string) {
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?><?xml-stylesheet type="text/xsl" href="/sitemap.xsl"?>` +
			`<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${body}</${root}>`,
		{
			headers: {
				'content-type': 'application/xml; charset=utf-8',
				'cache-control': 'public, max-age=3600'
			}
		}
	);
}

// Keep child maps at the root so each can describe URLs anywhere on the site.
export function sitemapIndex(origin: string) {
	return xml(
		'sitemapindex',
		Object.keys(sections)
			.map((key) => `<sitemap><loc>${escapeXml(origin)}/sitemap-${key}.xml</loc></sitemap>`)
			.join('')
	);
}

export async function sitemap(origin: string, section: string) {
	if (!Object.hasOwn(sections, section)) error(404, 'Unknown sitemap');
	const entries = await sections[section]!();
	return xml(
		'urlset',
		entries
			.map(({ path, lastmod }) => {
				const line = /^\/docs\/(\d+\.\d+)\//.exec(path)?.[1];
				const urls = LANGUAGES.filter(({ code }) => !line || hasLocalizedDocs(code, line)).map(
					({ code }) => ({ code, url: escapeXml(origin + localized(path, code)) })
				);
				const links =
					urls.length > 1
						? [...urls, { code: 'x-default', url: escapeXml(origin + path) }]
								.map(
									({ code, url }) =>
										`<xhtml:link rel="alternate" hreflang="${code}" href="${url}"/>`
								)
								.join('')
						: '';
				return urls
					.map(
						({ url }) =>
							`<url><loc>${url}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${links}</url>`
					)
					.join('');
			})
			.join('')
	);
}
