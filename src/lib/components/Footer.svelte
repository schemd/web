<script lang="ts">
	import Mark from '#lib/components/Mark.svelte';
	import type { EcosystemNavPackage } from '#lib/components/PackageSwitcher.svelte';
	import { packageHref } from '#lib/package-href.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * The end matter every reading page closes with: where else to go, and the
	 * revision, licence and source of the figures on the page.
	 *
	 * It reports, never asserts: the registry line reads `registryLive`, so a
	 * page served while npm is unreachable says so instead of implying live
	 * figures.
	 */

	interface Props {
		/** Newest published release, for version-pinned links. */
		latest: string;
		/** Newest documented docs line, which is not always the newest release. */
		docLine: string;
		/** Whether the last registry poll actually reached npm. */
		registryLive: boolean;
		/** Published releases the registry knows about. */
		releases: number;
		/** Discovered `@schemd/*` ecosystem packages. */
		packages?: readonly EcosystemNavPackage[];
	}

	let { latest, docLine, registryLive, releases, packages = [] }: Props = $props();

	const columns = $derived([
		{
			heading: 'Documentation',
			links: [
				{ label: 'Quickstart', href: `/docs/${docLine}/overview` },
				{ label: 'Grammar', href: `/docs/${docLine}/grammar` },
				{ label: 'Machine interfaces', href: `/docs/${docLine}/machine-interfaces` },
				{ label: 'Component API', href: `/docs/${docLine}/component-reference` },
				{ label: 'Resource budgets', href: `/docs/${docLine}/limits` },
				{ label: 'Roadmap', href: `/docs/${docLine}/roadmap` }
			]
		},
		{
			heading: 'Tools',
			links: [
				{ label: 'Packages', href: '/packages' },
				{ label: 'Playground', href: `/playground/${latest}` },
				{ label: 'Inspector', href: `/inspector/${latest}` },
				{ label: 'Machine grammar', href: '/grammar' },
				{ label: 'Components', href: '/components' },
				{ label: 'Labs', href: `/simulations/${latest}` },
				{ label: 'Examples', href: '/examples' },
				{ label: 'Compare releases', href: `/diff/${latest}` }
			]
		},
		{
			heading: 'Ecosystem',
			links:
				packages.length > 0
					? [
							...packages.map((pkg) => ({
								label: pkg.name,
								href: packageHref(pkg.slug)
							})),
							{ label: 'Interactive pipeline', href: '/packages/pipeline' },
							{ label: 'Compatibility matrix', href: '/packages/compatibility' }
						]
					: [
							{ label: 'All packages', href: '/packages' },
							{ label: 'Interactive pipeline', href: '/packages/pipeline' },
							{ label: 'Compatibility matrix', href: '/packages/compatibility' }
						]
		},
		{
			heading: 'Evidence',
			links: [
				{ label: 'Changelog', href: '/changelog' },
				{ label: 'Language coverage', href: '/coverage' },
				{ label: 'Conformance', href: '/conformance' },
				{ label: 'Install telemetry', href: '/downloads' },
				{ label: 'llms.txt', href: '/llms.txt' },
				{ label: 'SKILL.md', href: '/SKILL.md' }
			]
		}
	]);

	const elsewhere = [
		{ label: 'GitHub', href: 'https://github.com/schemd' },
		{ label: 'npm', href: 'https://www.npmjs.com/org/schemd' },
		{ label: 'Author', href: 'https://www.johnowolabiidogun.dev' }
	];

	const year = new Date().getFullYear();
</script>

<footer class="end page">
	<div class="columns">
		<div class="about">
			<p class="name"><Mark size={26} />{t('schemd')}</p>
			<p>
				{t(
					'A zero-dependency text-to-schematic compiler and composable package suite. Every drawing on this site is compiled by the release it documents.'
				)}
			</p>
			<ul class="elsewhere">
				{#each elsewhere as link (link.href)}
					<li>
						<a href={href(link.href)} rel="noopener" target="_blank">{t(link.label)}</a>
					</li>
				{/each}
			</ul>
		</div>

		{#each columns as column (column.heading)}
			<nav aria-label={t(column.heading)}>
				<h2>{t(column.heading)}</h2>
				<ul>
					{#each column.links as link (link.href)}
						<li><a href={href(link.href)}>{t(link.label)}</a></li>
					{/each}
				</ul>
			</nav>
		{/each}
	</div>

	<p class="imprint">
		{t('Revision')} <span class="tabular">{t(latest)}</span>{t(', documentation line')}
		<span class="tabular">{t(docLine)}</span>, {t(releases)}
		{t('releases recorded.')}
		{registryLive
			? t('Release figures are read from npm.')
			: t('npm could not be reached, so release figures may be out of date.')}
		{t('MIT licence, ©')}
		{t(year)}
		{t('John Owolabi Idogun.')}
	</p>
</footer>

<style>
	/* The footer is a ruled draftsman's end title block at the foot of the table. */
	.end {
		inline-size: min(100% - 2 * var(--space-4), var(--sheet-max));
		margin: var(--space-6) auto var(--space-12);
		padding: var(--space-6) var(--sheet-pad);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		background: color-mix(in srgb, var(--vellum) 92%, transparent);
		font-size: var(--text-sm);
	}

	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.8fr) repeat(4, minmax(0, 1fr));
		gap: var(--space-6);
	}

	.name {
		display: flex;
		align-items: center;
		gap: 0.45rem;
		margin: 0 0 var(--space-2);
		font-weight: 800;
		font-size: var(--text-md);
		letter-spacing: -0.035em;
	}

	.about p {
		max-inline-size: 40ch;
	}

	h2 {
		font-size: var(--text-sm);
		margin-block-end: var(--space-2);
		color: var(--ink-mute);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;

		& li {
			margin-block: var(--space-1);
		}
	}

	a {
		color: var(--ink);

		&:hover {
			color: var(--accent);
		}
	}

	.elsewhere {
		display: flex;
		gap: var(--space-4);
	}

	.imprint {
		margin: var(--space-8) 0 0;
		padding-block-start: var(--space-3);
		border-block-start: 1px solid var(--edge);
		color: var(--ink-mute);
	}

	@media (max-width: 760px) {
		.columns {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}

		.about {
			grid-column: 1 / -1;
		}
	}
</style>
