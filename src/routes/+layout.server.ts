import { rust } from '#lib/server/rust-guide.ts';
import converter from '#lib/convert/module.json';
import { PACKAGES } from '#lib/packages/catalog.ts';
import { toolLinks } from '#lib/tools.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { packageHref } from '#lib/package-href.ts';
import { packageSummary } from '../routes/packages/guides.server';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { localeOf } from '#lib/i18n/index.ts';
import type { LayoutServerLoad } from './$types';
import { getRegistry } from '#lib/server/registry.ts';
import { DOC_SLUGS_BY_LINE, docSearchIndex } from '#lib/server/docs.ts';
import { LIBRARIES, resolveLibraryLine } from '#lib/server/library-docs.ts';
import {
	DOCUMENTED_VERSIONS,
	LATEST_DOCUMENTED_VERSION,
	resolveDocVersion
} from '#lib/server/versions.ts';

const { crates } = converter;

export const load: LayoutServerLoad = async ({ params, url }) => {
	const locale = localeOf(url.pathname);
	const [registry, { packages }] = await Promise.all([getRegistry(), getEcosystem()]);
	const versions = registry.releases.map((release) => release.version);
	const latest = registry.latest;
	/* Palette docs entries live per documented line; any release maps onto one. */
	const activeVersion =
		(params.version !== undefined ? resolveDocVersion(params.version) : undefined) ??
		LATEST_DOCUMENTED_VERSION;
	return {
		locale,
		messages: messagesFor(url.pathname, locale),
		versions,
		latest,
		/* The header band prints the revision's date, as a datasheet does. */
		latestPublishedAt: registry.releases.find((release) => release.version === latest)?.publishedAt,
		/* Docs are versioned by line, engines by release. The switcher offers
		 * whichever domain the current route actually navigates in. */
		docLines: DOCUMENTED_VERSIONS,
		docSlugs: DOC_SLUGS_BY_LINE,
		registryLive: registry.live,
		ecosystemPackages: [
			...packages.map((pkg) => ({
				name: pkg.name,
				slug: pkg.slug,
				latest: pkg.latest,
				installedVersion: pkg.installedVersion,
				published: pkg.published,
				capability: pkg.capability,
				summary: packageSummary(pkg.slug, pkg.description)
			})),
			...PACKAGES.filter((entry) => entry.registry === 'crates.io').map((entry) => ({
				name: entry.name,
				slug: entry.slug,
				latest: entry.slug === 'core-rs' ? rust.version : crates[entry.name as keyof typeof crates],
				installedVersion: undefined,
				published: true,
				capability: 'rust',
				summary: entry.task
			}))
		],
		paletteEntries: [
			{ title: 'Home', hint: 'Page', href: '/' },
			{ title: 'Playground', hint: 'Page', href: `/playground/${latest}` },
			{ title: 'Packages', hint: 'Page', href: '/packages' },
			{ title: 'Parts', hint: 'Page', href: '/components' },
			{ title: 'Labs', hint: 'Page', href: `/simulations/${latest}` },
			{ title: 'Circuit guides', hint: 'Page', href: '/guides' },
			{ title: 'Examples', hint: 'Page', href: '/examples' },
			{ title: 'Showcase', hint: 'Page', href: '/showcase' },
			{ title: 'Tools', hint: 'Page', href: '/tools' },
			...toolLinks(latest).map(({ title, href }) => ({ title, hint: 'Tool', href })),
			...PACKAGES.map((entry) => ({
				title: entry.name,
				hint: entry.task,
				href: packageHref(entry.slug)
			})),
			...docSearchIndex(activeVersion, locale),
			...LIBRARIES.flatMap((entry) => {
				const reading = params.library === entry.library;
				const line = (reading && resolveLibraryLine(entry, params.line ?? '')) || entry.latest;
				return docSearchIndex(`${entry.library}/${line}`, locale, reading);
			})
		]
	};
};
