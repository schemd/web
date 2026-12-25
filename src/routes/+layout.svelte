<script lang="ts">
	import '#lib/assets/fonts/fonts.css';
	import '../app.css';
	import type { LayoutProps } from './$types';
	import { provideLanguage, unlocalized } from '#lib/i18n/index.ts';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import CommandPalette from '#lib/components/CommandPalette.svelte';
	import VersionSelect from '#lib/components/VersionSelect.svelte';
	import LanguageSelect from '#lib/components/LanguageSelect.svelte';
	import Telemetry from '#lib/components/Telemetry.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Mark from '#lib/components/Mark.svelte';
	import { BLUEPRINT_LABELS, hydrateUiPreferences, setBlueprint, ui } from '#lib/ui.svelte.ts';

	let { data, children }: LayoutProps = $props();
	const { t, href, locale } = provideLanguage(() => data);
	const pathname = $derived(unlocalized(page.url.pathname));
	$effect(() => {
		document.documentElement.lang = locale();
	});
	let clientReady = $state(false);
	onMount(() => {
		hydrateUiPreferences();
		clientReady = true;
	});

	const version = $derived(page.params['version'] ?? data.latest);

	/*
	 * The instrument routes are exactly one viewport tall by construction, and
	 * the embed route is someone else's iframe; a footer would add a scrollbar
	 * to surfaces designed without one. Every document-shaped route gets it.
	 */
	const CHROME_FREE = ['/playground', '/embed'];
	const chromeFree = $derived(CHROME_FREE.some((prefix) => pathname.startsWith(prefix)));

	const rustContext = $derived(
		pathname === '/packages/core-rs' || pathname.startsWith('/docs/rust/')
	);
	const TOOLS = [
		'/tools',
		'/inspector',
		'/diff',
		'/changelog',
		'/grammar',
		'/coverage',
		'/conformance',
		'/downloads',
		'/templates'
	];
	const nav = $derived([
		{
			href:
				`/playground/${pathname.startsWith('/docs/') ? data.latest : version}` +
				(rustContext ? '?engine=rust' : ''),
			label: 'Playground',
			match: ['/playground']
		},
		{
			href: rustContext ? '/docs/rust/latest/getting-started' : `/docs/${version}/overview`,
			label: 'Docs',
			match: ['/docs']
		},
		{ href: '/packages', label: 'Packages', match: ['/packages'] },
		{ href: '/components', label: 'Parts', match: ['/components'] },
		{ href: `/simulations/${version}`, label: 'Labs', match: ['/simulations'] },
		{ href: '/examples', label: 'Examples', match: ['/examples'] },
		{ href: '/showcase', label: 'Showcase', match: ['/showcase'] },
		{ href: '/tools', label: 'Tools', match: TOOLS }
	]);
	/* A release or documentation line only means something on a page that is pinned to one. */
	const versioned = $derived(
		page.params['version'] !== undefined && !pathname.startsWith('/docs/rust/')
	);

	let menu = $state<HTMLElement>();
	function closeMenu(): void {
		if (menu?.matches(':popover-open')) menu.hidePopover();
	}
	const nextMode = $derived(ui.blueprint === 'paper' ? 'negative' : 'paper');
</script>

{#if pathname.startsWith('/viewer/')}
	{@render children()}
{:else}
	<a class="skip-link" href="#main">{t('Skip to content')}</a>

	<header class="top">
		<a class="brand" href={href('/')} aria-label={t('schemd home')}>
			<Mark size={26} /><span>schemd</span>
		</a>
		<!-- A popover on narrow screens and an ordinary row on wide ones, so it works without scripts. -->
		<div id="site-menu" class="menu" popover="auto" bind:this={menu}>
			<nav aria-label={t('Primary')}>
				{#each nav as item (item.label)}
					<a
						href={href(item.href)}
						onclick={closeMenu}
						aria-current={item.match.some((prefix) => pathname.startsWith(prefix))
							? 'page'
							: undefined}
					>
						{t(item.label)}
					</a>
				{/each}
			</nav>
			<div class="prefs">
				{#if versioned}
					<VersionSelect
						versions={data.versions}
						latest={data.latest}
						docLines={data.docLines}
						docSlugs={data.docSlugs}
					/>
				{/if}
				<LanguageSelect />
				<button
					type="button"
					class="btn"
					disabled={!clientReady}
					onclick={() => setBlueprint(nextMode)}
				>
					{t(BLUEPRINT_LABELS[nextMode])}
				</button>
			</div>
		</div>
		<button
			type="button"
			class="btn search"
			disabled={!clientReady}
			onclick={() => (ui.paletteOpen = true)}
			aria-keyshortcuts="Meta+K Control+K"
		>
			{t('Search')}
		</button>
		<button type="button" class="btn menu-toggle" popovertarget="site-menu">{t('Menu')}</button>
	</header>

	<main id="main" tabindex="-1" class:on-table={chromeFree}>
		{#if chromeFree}
			{@render children()}
		{:else}
			<div
				class="sheet-stack"
				class:wide={/^\/(docs|packages|simulations\/[^/]+\/[^/]+)(\/|$)/.test(pathname)}
			>
				<div class="vellum page-sheet">
					{@render children()}
				</div>
			</div>
		{/if}
	</main>

	{#if !chromeFree}
		<Footer
			latest={data.latest}
			docLine={data.docLines[0] ?? data.latest}
			registryLive={data.registryLive}
			releases={data.versions.length}
			packages={data.ecosystemPackages}
		/>
	{/if}

	<CommandPalette entries={data.paletteEntries} />
	<Telemetry />
{/if}

<style>
	.skip-link {
		position: absolute;
		inset-block-start: -100%;
		inset-inline-start: 12px;
		z-index: 100;
		padding: 8px 14px;
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--accent-ink);

		&:focus {
			inset-block-start: 8px;
		}
	}
	main {
		outline: 0;
	}
	.top {
		position: sticky;
		inset-block-start: 0;
		z-index: 50;
		display: flex;
		align-items: center;
		gap: 8px;
		block-size: var(--header-h);
		padding-inline: 20px;
		background: var(--table);
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 9px;
		margin-inline-end: 14px;
		font: 800 1.375rem/1 var(--font-cond);
		color: var(--ink);

		&:hover {
			text-decoration: none;
		}
	}
	.brand :global(.mark) {
		--accent: var(--ink);
		--accent-ink: var(--table);
	}
	/* The user agent hides and floats a closed popover; on wide screens this is an ordinary row. */
	.menu {
		position: static;
		display: flex;
		flex: 1;
		align-items: center;
		gap: 8px;
		inline-size: auto;
		block-size: auto;
		min-inline-size: 0;
		margin: 0;
		padding: 0;
		border: 0;
		overflow: visible;
		background: none;
		color: inherit;
	}
	/* Longer languages may not fit, and then the links scroll. They never run under the settings. */
	nav {
		display: flex;
		gap: 2px;
		min-inline-size: 0;
		margin-inline-end: auto;
		overflow-x: auto;
		scrollbar-width: none;
	}
	nav a {
		padding: 6px 10px;
		border-radius: var(--radius-sm);
		font-weight: 600;
		white-space: nowrap;
		color: var(--ink-mute);

		&:hover {
			background: var(--control);
			color: var(--ink);
			text-decoration: none;
		}
		&[aria-current] {
			border-radius: 0;
			color: var(--ink);
			box-shadow: inset 0 -3px var(--accent);
		}
	}
	.prefs {
		display: flex;
		flex: none;
		align-items: center;
		gap: 8px;
	}
	.top :global(select) {
		min-block-size: 36px;
		padding: 0.35rem 0.6rem;
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--control);
		color: var(--ink);
		font-weight: 600;
	}
	.top :global(select:hover) {
		background: var(--control-hover);
	}
	.menu-toggle {
		display: none;
	}
	.on-table {
		padding: 0;
	}
	.wide {
		inline-size: calc(100% - 2.5rem);
		max-inline-size: none;
	}
	@media (max-width: 1480px) {
		nav a {
			padding: 6px 7px;
			font-size: 0.9375rem;
		}
		.prefs :global(select) {
			max-inline-size: 7.5rem;
			text-overflow: ellipsis;
		}
	}
	@media (max-width: 1240px) {
		.brand {
			margin-inline-end: 4px;
		}
	}
	@media (max-width: 1080px) {
		.top {
			padding-inline: 16px;
		}
		.search {
			margin-inline-start: auto;
		}
		.menu-toggle {
			display: inline-flex;
		}
		.menu:not(:popover-open) {
			display: none;
		}
		.menu:popover-open {
			position: fixed;
			inset: var(--header-h) 0 auto;
			display: flex;
			flex-direction: column;
			align-items: stretch;
			max-block-size: calc(100dvh - var(--header-h));
			padding: 8px 16px 16px;
			overflow: auto;
			background: var(--bg-panel);
			border-block-end: 1px solid var(--line);
			box-shadow: 0 14px 30px rgb(0 0 0 / 0.2);
		}
		nav {
			display: grid;
			flex: none;
			margin: 0;
			overflow: visible;
		}
		.prefs :global(select) {
			max-inline-size: none;
		}
		nav a {
			padding: 11px 8px;
			font-size: 1.0625rem;

			&[aria-current] {
				padding-inline-start: 14px;
				box-shadow: inset 4px 0 var(--accent);
			}
		}
		.prefs {
			flex-wrap: wrap;
			padding-block-start: 12px;
			border-block-start: 1px solid var(--line);
		}
		.top :global(select) {
			min-block-size: 40px;
		}
	}
	@media (max-width: 680px) {
		.wide {
			inline-size: calc(100% - 2rem);
		}
	}
</style>
