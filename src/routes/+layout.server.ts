import { rust } from '#lib/server/rust-guide.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { packageHref } from '#lib/package-href.ts';
import { packageSummary } from '../routes/packages/guides.server';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { localeOf, unlocalized } from '#lib/i18n/index.ts';
import type { LayoutServerLoad } from './$types';
import { getRegistry } from '#lib/server/registry.ts';
import { DOC_SLUGS_BY_LINE, docSearchIndex } from '#lib/server/docs.ts';
import {
	DOCUMENTED_VERSIONS,
	LATEST_DOCUMENTED_VERSION,
	resolveDocVersion
} from '#lib/server/versions.ts';

const references = [
	{ href: '/grammar', title: 'Grammar' },
	{ href: '/coverage', title: 'Coverage' },
	{ href: '/conformance', title: 'Conformance' }
];
const sections = [
	references,
	[
		{ href: '/changelog', title: 'Changelog' },
		{ href: '/downloads', title: 'Downloads' },
		{ href: '/packages/releases', title: 'Compare releases' }
	]
];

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
		sectionLinks: sections.find((group) =>
			group.some(
				(link) => link.href === unlocalized(url.pathname) && !link.href.startsWith('/packages/')
			)
		),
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
			{
				name: rust.name,
				slug: 'core-rs',
				latest: rust.version,
				installedVersion: undefined,
				published: true,
				capability: 'compiler',
				summary: 'Rust · crates.io'
			},
			{
				name: 'schemd-spice',
				slug: 'spice',
				latest: '0.1.0',
				installedVersion: undefined,
				published: true,
				capability: 'netlist',
				summary: 'SPICE · crates.io'
			}
		],
		paletteEntries: [
			{ title: 'Landing', hint: `@schemd/core · v${latest}`, href: '/' },
			{ title: 'Playground', hint: `route · v${latest}`, href: `/playground/${latest}` },
			{ title: 'Simulation Lab', hint: `route · v${latest}`, href: `/simulations/${latest}` },
			{ title: 'Components', hint: 'route', href: '/components' },
			{ title: 'Templates', hint: 'route', href: '/templates' },
			{ title: 'Examples', hint: 'route', href: '/examples' },
			...references.map((link) => ({ ...link, hint: 'route' })),
			{ title: 'Inspector', hint: 'route', href: `/inspector/${latest}` },
			{ title: 'Diagram diff', hint: 'route', href: `/diff/${latest}` },
			{ title: 'Changelog', hint: 'route', href: '/changelog' },
			{ title: 'Install telemetry', hint: 'route · live npm', href: '/downloads' },
			{ title: 'SPICE netlists', hint: 'schemd-spice · crates.io', href: '/packages/spice' },
			{ title: 'Rust by example', hint: 'schemd-core', href: '/packages/core-rs' },
			{ title: 'Packages', hint: 'npm', href: '/packages' },
			{ title: 'Pipeline', hint: 'Packages', href: '/packages/pipeline' },
			{ title: 'Compatibility', hint: 'Packages', href: '/packages/compatibility' },
			{ title: 'Releases', hint: 'Packages', href: '/packages/releases' },
			...packages
				.filter((pkg) => pkg.slug !== 'core')
				.map((pkg) => ({
					title: pkg.name,
					hint: pkg.latest ? 'npm · v' + pkg.latest : 'GitHub',
					href: packageHref(pkg.slug)
				})),
			...docSearchIndex(activeVersion, locale)
		]
	};
};
