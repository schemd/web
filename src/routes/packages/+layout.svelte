<script lang="ts">
	/** Every package page keeps the same list beside it. */
	import type { LayoutProps } from './$types';
	import { page } from '$app/state';
	import { unlocalized, useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import './suite.css';
	let { data, children }: LayoutProps = $props();
	const { href, t } = useLanguage();
	const here = $derived(unlocalized(page.url.pathname));
	const crates = $derived(data.ecosystemPackages.filter((item) => item.capability === 'rust'));
	const npm = $derived(data.ecosystemPackages.filter((item) => item.capability !== 'rust'));
	const together = [
		['/packages/compatibility', 'Compatibility'],
		['/packages/pipeline', 'Pipeline'],
		['/packages/releases', 'Releases']
	] as const;
	const current = $derived(
		data.ecosystemPackages.find((item) => packageHref(item.slug) === here)?.name ??
			together.find(([path]) => path === here)?.[1]
	);
	/** The tools open on the package a reader came from. */
	const context = $derived(page.params.pkg ?? page.url.searchParams.get('pkg'));
	const mark = (path: string) => (path === here ? 'page' : undefined);
</script>

{#snippet list()}
	<a href={href('/packages')} aria-current={mark('/packages')}>{t('Which one do I need?')}</a>
	{#each [['npm', npm], ['crates.io', crates]] as const as [registry, items] (registry)}
		<h2>{registry}</h2>
		{#each items as item (item.slug)}
			<a href={href(packageHref(item.slug))} aria-current={mark(packageHref(item.slug))}>
				{item.name}
			</a>
		{/each}
	{/each}
	<h2>{t('Together')}</h2>
	{#each together as [path, label] (path)}
		<a href={href(path + (context ? '?pkg=' + context : ''))} aria-current={mark(path)}>
			{t(label)}
		</a>
	{/each}
{/snippet}

<div class="suite">
	<nav class="toc aside" aria-label={t('Packages')}>{@render list()}</nav>
	<details class="menu">
		<summary>{current ? t(current) : t('Choose a package')}</summary>
		<nav class="toc" aria-label={t('Packages')}>{@render list()}</nav>
	</details>
	<div class="body">{@render children()}</div>
</div>

<style>
	.suite {
		display: grid;
		grid-template-columns: 200px minmax(0, 1fr);
		gap: 0 32px;
		align-items: start;
	}
	.aside {
		position: sticky;
		inset-block-start: calc(var(--header-height, 52px) + 18px);
	}
	.menu {
		display: none;
	}
	@media (max-width: 1100px) {
		.suite {
			grid-template-columns: minmax(0, 1fr);
		}
		.aside {
			display: none;
		}
		.menu {
			display: block;
			margin-block-end: 18px;
			padding: 0 14px;
			border-radius: var(--radius-sm);
			background: var(--bg-panel);
		}
		.menu[open] {
			padding-block-end: 12px;
		}
		summary {
			padding-block: 10px;
			font-weight: 600;
			cursor: pointer;
		}
		.menu .toc {
			grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		}
		.menu .toc :global(h2) {
			grid-column: 1 / -1;
			margin-block-start: 10px;
		}
	}
</style>
