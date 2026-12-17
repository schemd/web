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
				{ label: 'Templates', href: '/templates' },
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
			links: [
				{ label: 'All packages', href: '/packages' },
				...packages.map((pkg) => ({ label: pkg.name, href: packageHref(pkg.slug) })),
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

<footer class="end">
	<div class="page">
		<div class="columns">
			<div class="about">
				<a class="name" href={href('/')} aria-label={t('schemd home')}>
					<Mark size={38} />{t('schemd')}
				</a>
				<p>
					{t('Write a circuit in plain text. Compile it to SVG in a browser, a script or a build.')}
				</p>
				<ul class="elsewhere">
					{#each elsewhere as link (link.href)}
						<li>
							<a href={link.href} rel="noopener" target="_blank">
								{t(link.label)} <span aria-hidden="true">↗</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
			{#each columns as column (column.heading)}
				<nav aria-label={t(column.heading)}>
					<h2>{t(column.heading)}</h2>
					<ul>
						{#each column.links as link (link.href)}<li>
								<a href={href(link.href)}>{t(link.label)}</a>
							</li>{/each}
					</ul>
				</nav>
			{/each}
		</div>
		<div class="trace">
			<svg
				width="196"
				height="36"
				viewBox="0 0 196 36"
				fill="none"
				stroke="currentColor"
				stroke-width="1.6"
				aria-hidden="true"
			>
				<circle cx="4" cy="18" r="3" />
				<path d="M7 18H30l4-7 8 14 8-14 8 14 4-7H196M100 18v5m-10 0h20m-20 4h20m-10 0v4h57" />
				<circle cx="100" cy="18" r="2.5" fill="currentColor" />
				<circle cx="160" cy="31" r="3" />
			</svg>
			<a href="#main">{t('Back to top')} <span aria-hidden="true">↑</span></a>
		</div>
		<div class="imprint">
			<span>{t('MIT licence, ©')} {year} {t('John Owolabi Idogun.')}</span>
			<div class="registry">
				<a href={href('/changelog')}>v{latest}</a> <span>{t('Docs')} {docLine}</span>
				<span>{releases} {t('releases recorded.')}</span>
				<span>
					{registryLive
						? t('Release figures are read from npm.')
						: t('npm could not be reached, so release figures may be out of date.')}
				</span>
			</div>
		</div>
	</div>
</footer>

<style>
	.end {
		--muted: color-mix(in srgb, var(--terminal-ink) 76%, var(--terminal));
		--rule: color-mix(in srgb, var(--terminal-ink) 23%, var(--terminal));
		background: var(--terminal);
		color: var(--terminal-ink);
		border-top: 1px solid var(--line);
		padding: clamp(2.5rem, 5vw, 4.75rem) var(--space-4) 1.75rem;
		font-size: var(--text-sm);
	}
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.65fr) repeat(4, minmax(0, 1fr));
		gap: clamp(1.25rem, 3vw, 3rem);
	}
	.name {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		letter-spacing: -0.045em;
		font-size: 1.9rem;
		font-weight: 780;
		line-height: 1;
	}
	.name :global(.mark) {
		--accent: var(--terminal-accent);
		--accent-ink: var(--terminal);
	}
	.about p {
		margin: 1rem 0;
		max-width: 30ch;
		color: var(--muted);
		font-size: 1rem;
		line-height: 1.5;
	}
	.elsewhere {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem 1.1rem;
	}
	.elsewhere span,
	.trace span {
		color: var(--terminal-accent);
	}
	ul {
		padding: 0;
		margin: 0;
		list-style: none;
	}
	h2 {
		font-size: var(--text-sm);
		color: var(--terminal-accent);
		margin: 0 0 0.65rem;
	}
	a {
		color: var(--terminal-ink);
		display: inline-block;
		padding-block: 0.23rem;
		overflow-wrap: anywhere;
	}
	a:is(:hover, :focus-visible) {
		color: var(--terminal-accent);
		outline-color: var(--terminal-accent);
	}
	.trace {
		display: flex;
		align-items: center;
		margin: 2.2rem 0 1rem;
		color: var(--terminal-accent);
	}
	.trace svg {
		width: clamp(110px, 25vw, 196px);
		height: auto;
		flex: none;
	}
	.trace:before {
		content: '';
		order: 1;
		flex: 1;
		height: 1px;
		background: var(--rule);
		margin-inline-end: 1.25rem;
	}
	.trace a {
		order: 2;
		font-weight: 550;
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.trace span {
		font-size: 1.25rem;
	}
	.imprint,
	.registry {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.25rem;
		align-items: center;
		color: var(--muted);
		font-size: var(--text-xs);
	}
	.imprint {
		justify-content: space-between;
	}
	.registry a {
		font-family: var(--font-mono);
	}
	@media (max-width: 1020px) {
		.columns {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
		.about {
			grid-column: 1/-1;
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.7rem 1.5rem;
			border-bottom: 1px solid var(--rule);
			padding-bottom: 1.5rem;
		}
		.about p {
			margin: 0;
			max-width: 38ch;
		}
		.trace {
			margin-top: 1rem;
		}
	}
	@media (max-width: 740px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			row-gap: 1.75rem;
		}
		.registry {
			gap: 0.45rem 1rem;
		}
		nav a {
			padding-block: 0.35rem;
		}
	}
</style>
