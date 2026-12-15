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
	import PackageSwitcher from '#lib/components/PackageSwitcher.svelte';
	import {
		BLUEPRINT_MODES,
		BLUEPRINT_LABELS,
		BLUEPRINT_SHORT,
		hydrateUiPreferences,
		setAudio,
		setBlueprint,
		ui
	} from '#lib/ui.svelte.ts';
	import { playTick } from '#lib/audio.ts';

	let { data, children }: LayoutProps = $props();
	const { t, href, locale } = provideLanguage(() => data);
	const pathname = $derived(unlocalized(page.url.pathname));
	$effect(() => {
		document.documentElement.lang = locale();
	});
	let clientReady = $state(false);
	let viewportWidth = $state(0);
	const compactNav = $derived(clientReady && viewportWidth > 0 && viewportWidth <= 760);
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
	const CHROME_FREE = ['/playground', '/simulations', '/inspector', '/embed'];
	const showFooter = $derived(!CHROME_FREE.some((prefix) => pathname.startsWith(prefix)));
	/* The playground's panes are sheets of their own, and an embed is someone
	   else's page; every other route lies on one page sheet. */
	const TABLE_ONLY = ['/playground', '/embed'];
	const onSheet = $derived(!TABLE_ONLY.some((prefix) => pathname.startsWith(prefix)));

	const nav = $derived([
		{ href: `/docs/${version}/overview`, label: 'Docs', match: '/docs' },
		{
			href: `/playground/${pathname.startsWith('/docs/') ? data.latest : version}`,
			label: 'Playground',
			match: '/playground'
		},
		{ href: '/components', label: 'Components', match: '/components' },
		{ href: `/simulations/${version}`, label: 'Labs', match: '/simulations' },
		{ href: `/inspector/${version}`, label: 'Inspector', match: '/inspector' },
		{ href: `/diff/${version}`, label: 'Diff', match: '/diff' },
		{ href: '/changelog', label: 'Changelog', match: '/changelog' }
	]);

	function cycleBlueprint(): void {
		const index = BLUEPRINT_MODES.indexOf(ui.blueprint);
		setBlueprint(BLUEPRINT_MODES[(index + 1) % BLUEPRINT_MODES.length]!);
		if (ui.audio) playTick(520);
	}
</script>

<svelte:window bind:innerWidth={viewportWidth} />

{#if pathname.startsWith('/viewer/')}
	{@render children()}
{:else}
	<a class="skip-link" href="#main">{t('Skip to content')}</a>

	<header class="ruler-bar">
		<div class="ruler-inner">
			<a class="wordmark" href={href('/')} aria-label={t('schemd home')}>
				<Mark size={32} />{t('schemd')}
			</a>
			<PackageSwitcher packages={data.ecosystemPackages} />
			{#if compactNav}
				<button
					type="button"
					class="menu-toggle"
					popovertarget="primary-nav"
					aria-label={t('Menu')}
				>
					<svg
						width="18"
						height="18"
						viewBox="0 0 18 18"
						fill="none"
						stroke="currentColor"
						stroke-width="1.6"
						aria-hidden="true"
					>
						<path d="M1 3h16M1 9h16M1 15h16" />
					</svg>
					<span>{t('Menu')}</span>
				</button>
			{/if}
			<nav
				id="primary-nav"
				class="nav-links"
				popover={compactNav ? 'auto' : undefined}
				aria-label={t('Primary')}
			>
				{#each nav as item (item.href)}
					<a
						href={href(item.href)}
						onclick={(event) => {
							if (compactNav) event.currentTarget.closest('nav')?.hidePopover();
						}}
						aria-current={pathname.startsWith(item.match) ? 'page' : undefined}
					>
						{t(item.label)}
					</a>
				{/each}
			</nav>

			<div class="nav-tools">
				<button
					type="button"
					class="tool search"
					disabled={!clientReady}
					onclick={() => (ui.paletteOpen = true)}
					aria-keyshortcuts="Meta+K Control+K"
				>
					<!-- Named by what it shows, so a voice command of "search" finds it. -->
					<svg
						aria-hidden="true"
						width="16"
						height="16"
						viewBox="0 0 24 24"
						stroke="currentColor"
						stroke-width="2"
						fill="none"
					>
						<circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
					</svg><span>{t('Search')}</span>
					<kbd>{t('⌘K')}</kbd>
					<span class="visually-hidden">{t(', opens the command palette')}</span>
				</button>
				<button
					type="button"
					class="tool"
					onclick={cycleBlueprint}
					aria-label={t('Print mode: {0}. Activate to switch.', [
						t(BLUEPRINT_LABELS[ui.blueprint])
					])}
				>
					<span class="mode-swatch" data-mode={ui.blueprint} aria-hidden="true"></span>
					<span class="tool-text">{t(BLUEPRINT_SHORT[ui.blueprint])}</span>
				</button>
				<button
					type="button"
					class="tool"
					role="switch"
					aria-checked={ui.audio}
					onclick={() => {
						setAudio(!ui.audio);
						if (!ui.audio) return;
						playTick(660);
					}}
					aria-label={t('Sound')}
					title={ui.audio ? t('Sound on') : t('Sound off')}
				>
					<span class="visually-hidden">{ui.audio ? t('Sound on') : t('Sound off')}</span>
					<svg
						aria-hidden="true"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.8"
						stroke-linejoin="round"
						stroke-linecap="round"
					>
						<path d="M11 4 5 9H2v6h3l6 5Z" /><path
							d={ui.audio ? 'M15 8q3 4 0 8M18 5q6 7 0 14' : 'M16 9l6 6m0-6-6 6'}
						/>
					</svg>
				</button>
				<LanguageSelect />
				{#if !pathname.startsWith('/packages')}<VersionSelect
						versions={data.versions}
						latest={data.latest}
						docLines={data.docLines}
						docSlugs={data.docSlugs}
					/>{/if}
				<a
					class="tool external"
					href={pathname.startsWith('/packages')
						? 'https://github.com/schemd'
						: 'https://github.com/schemd/core'}
					rel="noopener"
					target="_blank"
					aria-label={t('schemd on GitHub (opens in a new tab)')}
				>
					{t('GitHub')}
				</a>
			</div>
		</div>
	</header>

	<main id="main" class:has-footer={showFooter} class:on-table={!onSheet}>
		{#if onSheet}
			<div class="sheet-stack">
				<div class="vellum page-sheet">
					{#if data.sectionLinks}
						<nav class="section-links" aria-label={t('Related pages')}>
							{#each data.sectionLinks as link}
								<a
									href={href(link.href)}
									aria-current={pathname === link.href ? 'page' : undefined}
								>
									{t(link.title)}
								</a>
							{/each}
						</nav>
					{/if}
					{@render children()}
				</div>
			</div>
		{:else}
			{@render children()}
		{/if}
	</main>

	{#if showFooter}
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
		inset-inline-start: var(--space-4);
		z-index: 100;
		padding: var(--space-2) var(--space-4);
		border-radius: var(--radius-sm);
		background: var(--ink);
		color: var(--bg);

		&:focus {
			inset-block-start: var(--space-2);
		}
	}

	/* A single high contrast navigation strip across both themes. */
	.ruler-bar {
		--bg: #19373c;
		--vellum: #19373c;
		--ink: #f3fffc;
		--ink-mute: #d2e2e1;
		--ink-faint: #b9cdcc;
		--wash: #294950;
		--line: #38555b;
		--line-strong: #80a5a7;
		--accent: #b3f577;
		--mark: #c1f279;
		--mark-ink: #102b2d;
		color-scheme: dark;
		position: sticky;
		inset-block-start: 0;
		z-index: 50;
		background: #102b30;
	}
	.ruler-inner {
		display: flex;
		align-items: center;
		gap: 1rem;
		inline-size: min(100% - 2rem, 1480px);
		min-block-size: var(--header-h);
		margin: auto;
	}
	.wordmark :global(.mark) {
		--bg: var(--mark);
		--ink: var(--mark-ink);
		--mark: #c1f279;
	}
	.wordmark {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		font-weight: 800;
		font-size: 1.375rem;
		letter-spacing: -0.035em;
		line-height: 1;
		color: var(--ink);

		&:hover {
			text-decoration: none;
		}
	}

	.nav-links {
		display: flex;
		align-items: center;
		gap: 0.12rem;
		min-inline-size: 0;
		overflow-x: auto;
		scrollbar-width: none;

		& a {
			padding: 0.36rem 0.6rem;
			border-radius: var(--radius-sm);
			font-size: 0.875rem;
			font-weight: 500;
			color: var(--ink);
			white-space: nowrap;

			&:hover {
				text-decoration: none;
				background: var(--wash);
			}

			/* The current page is marked with the checker's highlighter. */
			&[aria-current='page'] {
				background: var(--mark);
				color: var(--mark-ink);
				font-weight: 600;
			}
		}
	}

	.nav-tools {
		display: flex;
		align-items: center;
		flex-shrink: 0;
		gap: var(--space-1);
		margin-inline-start: auto;
		font-size: var(--text-sm);
	}

	.tool {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-block-size: 36px;
		padding-inline: var(--space-2);
		border-radius: var(--radius-sm);
		color: var(--ink-mute);
		font-weight: 500;
		white-space: nowrap;

		&:hover {
			color: var(--ink);
			background: var(--wash);
			text-decoration: none;
		}

		&:disabled {
			color: var(--ink-faint);
			cursor: default;
		}
	}

	.search {
		padding-inline: var(--space-3) var(--space-2);
		border: 1px solid var(--line);
		background: var(--bg);
	}

	/* The mode switch: a half-lit disc, the usual sign for light and dark. */
	.mode-swatch {
		inline-size: 14px;
		block-size: 14px;
		border: 1.5px solid var(--ink);
		border-radius: 50%;
		background: linear-gradient(90deg, var(--ink) 50%, transparent 50%);
	}

	.on-table {
		padding-block-start: var(--space-3);
	}

	.page-sheet {
		padding-block: var(--space-2);
	}

	/* The mode button keeps its disc and its spoken name when the visible
	   word goes. */
	@media (max-width: 1520px) {
		.nav-tools .tool-text {
			display: none;
		}
	}

	@media (max-width: 1360px) {
		.nav-tools .external {
			display: none;
		}
	}

	@media (max-width: 1390px) {
		.nav-tools kbd {
			display: none;
		}
	}

	/* Before hydration the links remain available as a scrollable row. */
	@media (max-width: 1020px) {
		.ruler-inner {
			display: grid;
			grid-template-columns: auto auto minmax(0, 1fr);
			grid-template-rows: 46px 46px;
			column-gap: var(--space-2);
			row-gap: 0;
			min-block-size: 0;
		}

		.nav-tools {
			grid-column: 1 / -1;
			margin-inline-start: 0;
			overflow-x: auto;
			scrollbar-width: none;
			border-block-start: 1px solid var(--line);
		}

		/* Both rows scroll sideways with no scrollbar; a faded trailing edge
		   says so, where a hard cut would read as a clipped word. */
		.nav-links,
		.nav-tools {
			mask-image: linear-gradient(to right, #000 calc(100% - 2rem), transparent);
			padding-inline-end: 2rem;
		}

		.nav-tools kbd {
			display: none;
		}

		.tool {
			min-block-size: 40px;
		}
	}

	.ruler-bar .nav-tools :global(select) {
		background-color: var(--bg);
		color: var(--ink);
		border-color: var(--line);
	}
	@media (max-width: 1020px) {
		.nav-tools {
			gap: 2px;
			padding-inline-end: 0;
			mask-image: none;
		}
		.nav-tools .tool {
			padding-inline: 6px;
			gap: 4px;
		}
		.nav-tools .search span:first-of-type {
			position: absolute;
			clip-path: inset(50%);
		}
		.nav-tools :global(select) {
			font-size: 0.8rem;
		}
		.nav-links {
			padding-inline-end: 1.5rem;
		}
	}

	.menu-toggle {
		display: inline-flex;
		align-items: center;
		justify-self: end;
		gap: 0.45rem;
		min-block-size: 40px;
		min-inline-size: 40px;
		justify-content: center;
		color: var(--ink);
		font-size: 0.875rem;
		font-weight: 600;
	}
	@media (max-width: 380px) {
		.menu-toggle span {
			display: none;
		}
	}
	.nav-links[popover] {
		display: none;
		position: fixed;
		inset: 46px 1rem auto auto;
		margin: 0;
		inline-size: min(19rem, calc(100vw - 2rem));
		max-block-size: calc(100dvh - 60px);
		background: #102b30;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		padding: 0.5rem;
		box-shadow: var(--shadow-overlay);
		mask-image: none;
	}
	.nav-links:popover-open {
		display: grid;
	}
	.nav-links[popover] a {
		padding: 0.65rem 0.9rem;
	}
</style>
