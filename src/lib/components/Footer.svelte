<script lang="ts">
	import { packageHref } from '#lib/package-href.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * Where else to go, and what the page's figures are based on.
	 *
	 * It reports and never asserts: the registry line reads `registryLive`, so a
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
		packages?: readonly { readonly name: string; readonly slug: string }[];
	}

	let { latest, docLine, registryLive, releases, packages = [] }: Props = $props();

	const columns = $derived([
		{
			heading: 'Learn',
			links: [
				{ label: 'Quickstart', href: `/docs/${docLine}/overview` },
				{ label: 'Circuit guides', href: '/guides' },
				{ label: 'Grammar', href: `/docs/${docLine}/grammar` },
				{ label: 'Component API', href: `/docs/${docLine}/component-reference` },
				{ label: 'Rust guides', href: '/docs/rust/latest/getting-started' },
				{ label: 'Limits', href: `/docs/${docLine}/limits` },
				{ label: 'Roadmap', href: `/docs/${docLine}/roadmap` }
			]
		},
		{
			heading: 'Packages',
			links: packages.map((pkg) => ({ label: pkg.name, href: packageHref(pkg.slug) }))
		},
		{
			heading: 'Check it',
			links: [
				{ label: 'Conformance', href: '/conformance' },
				{ label: 'Language coverage', href: '/coverage' },
				{ label: 'Compatibility', href: '/packages/compatibility' },
				{ label: 'Changelog', href: '/changelog' },
				{ label: 'Downloads', href: '/downloads' }
			]
		},
		{
			heading: 'For machines',
			links: [
				{ label: 'Machine grammar', href: '/grammar' },
				{ label: 'Machine interfaces', href: `/docs/${docLine}/machine-interfaces` },
				{ label: 'llms.txt', href: '/llms.txt' },
				{ label: 'SKILL.md', href: '/SKILL.md' }
			]
		},
		{
			heading: 'Elsewhere',
			links: [
				{ label: 'GitHub', href: 'https://github.com/schemd' },
				{ label: 'npm', href: 'https://www.npmjs.com/org/schemd' },
				{ label: 'crates.io', href: 'https://crates.io/crates/schemd-core' },
				{ label: 'Author', href: 'https://www.johnowolabiidogun.dev' }
			]
		}
	]);

	const year = new Date().getFullYear();
</script>

<footer>
	<div class="columns">
		{#each columns as column (column.heading)}
			<nav aria-label={t(column.heading)}>
				<h2>{t(column.heading)}</h2>
				<ul>
					{#each column.links as link (link.href)}
						<li>
							<a
								href={link.href.startsWith('/') ? href(link.href) : link.href}
								rel={link.href.startsWith('/') ? undefined : 'noopener'}
							>
								{t(link.label)}
							</a>
						</li>
					{/each}
				</ul>
			</nav>
		{/each}
	</div>
	<p>
		<span>{t('MIT licence, © {0} John Owolabi Idogun.', [year])}</span>
		<span>
			{registryLive
				? t('Version {0}. {1} releases, read from npm.', [latest, releases])
				: t('npm could not be reached, so release figures may be out of date.')}
		</span>
	</p>
</footer>

<style>
	footer {
		padding: 2.5rem 20px 1.75rem;
		background: var(--bg-panel);
		font-size: var(--text-sm);
	}
	.columns,
	p {
		max-inline-size: var(--sheet-max);
		margin-inline: auto;
	}
	.columns {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 1.75rem;
	}
	h2 {
		margin-block-end: 0.4rem;
		font-size: 1.0625rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	a {
		display: inline-block;
		padding-block: 0.2rem;
		color: var(--ink-mute);

		&:hover {
			color: var(--ink);
		}
	}
	p {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.25rem 1.5rem;
		margin-block: 2rem 0;
		color: var(--ink-mute);
	}
	@media (max-width: 740px) {
		.columns {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		a {
			padding-block: 0.4rem;
		}
	}
</style>
