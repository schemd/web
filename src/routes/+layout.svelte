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
	const compactNav = $derived(
		clientReady && viewportWidth > 0 && viewportWidth <= (locale() === 'es' ? 1330 : 1100)
	);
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

	const templates = { href: '/templates', label: 'Templates', match: '/templates' };
	const rustContext = $derived(
		pathname === '/packages/core-rs' || pathname.startsWith('/docs/rust/')
	);
	const nav = $derived([
		{
			href: rustContext ? '/docs/rust/latest/getting-started' : `/docs/${version}/overview`,
			label: 'Docs',
			match: '/docs'
		},
		{
			href:
				`/playground/${pathname.startsWith('/docs/') ? data.latest : version}` +
				(rustContext ? '?engine=rust' : ''),
			label: 'Playground',
			match: '/playground'
		},
		{ href: '/components', label: 'Components', match: '/components' },
		{ href: '/examples', label: 'Examples', match: '/examples' },
		{ href: `/simulations/${version}`, label: 'Labs', match: '/simulations' }
	]);
	const tools = $derived([
		{ href: `/inspector/${version}`, label: 'Inspector', match: '/inspector' },
		{ href: `/diff/${version}`, label: 'Compare releases', match: '/diff' },
		{ href: '/changelog', label: 'Changelog', match: '/changelog' },
		{ href: '/grammar', label: 'Machine grammar', match: '/grammar' },
		{ href: '/coverage', label: 'Language coverage', match: '/coverage' },
		{ href: '/conformance', label: 'Conformance', match: '/conformance' },
		{ href: '/downloads', label: 'Install telemetry', match: '/downloads' }
	]);

	let toolsMenu = $state<HTMLDetailsElement>();
	function closeTools(event: Event) {
		if (toolsMenu?.open && event.target instanceof Node && !toolsMenu.contains(event.target))
			toolsMenu.open = false;
	}
	function escapeTools(event: KeyboardEvent) {
		if (event.key === 'Escape' && toolsMenu?.open) {
			toolsMenu.open = false;
			toolsMenu.querySelector('summary')?.focus();
		}
	}

	function cycleBlueprint(): void {
		const index = BLUEPRINT_MODES.indexOf(ui.blueprint);
		setBlueprint(BLUEPRINT_MODES[(index + 1) % BLUEPRINT_MODES.length]!);
		if (ui.audio) playTick(520);
	}
</script>

<svelte:window
	bind:innerWidth={viewportWidth}
	onclick={closeTools}
	onfocusin={closeTools}
	onkeydown={escapeTools}
/>

{#snippet navLink(item: { href: string; label: string; match: string })}
	<a
		href={href(item.href)}
		onclick={(event) => {
			if (compactNav) event.currentTarget.closest('nav')?.hidePopover();
			if (toolsMenu) toolsMenu.open = false;
		}}
		aria-current={pathname.startsWith(item.match) ? 'page' : undefined}
	>
		{t(item.label)}
	</a>
{/snippet}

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
				{#each nav as item (item.href)}{@render navLink(item)}{/each}
				{#if compactNav}
					{@render navLink(templates)}
					<strong>{t('Tools')}</strong>
					{#each tools as item (item.href)}{@render navLink(item)}{/each}
				{:else}
					<details class="tools-menu" bind:this={toolsMenu}>
						<summary
							class:current={pathname === templates.href ||
								tools.some((item) => pathname.startsWith(item.match))}
						>
							{t('Tools')}
							<svg
								aria-hidden="true"
								width="12"
								height="12"
								viewBox="0 0 12 12"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
							>
								<path d="m2 4 4 4 4-4" />
							</svg>
						</summary>
						<div>
							{@render navLink(templates)}
							{#each tools as item (item.href)}{@render navLink(item)}{/each}
						</div>
					</details>
				{/if}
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
					{t('GitHub')} <span aria-hidden="true">↗</span>
				</a>
			</div>
		</div>
	</header>

	<main id="main" tabindex="-1" class:has-footer={showFooter} class:on-table={!onSheet}>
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

	.ruler-bar {
		border-bottom: 1px solid var(--line);
		position: sticky;
		inset-block-start: 0;
		z-index: 50;
		background: var(--vellum);
	}
	.ruler-inner {
		display: flex;
		align-items: center;
		gap: clamp(0.55rem, 1vw, 1rem);
		inline-size: min(100% - 2rem, var(--sheet-max));
		min-block-size: var(--header-h);
		margin: auto;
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
		gap: 0.15rem;
		min-inline-size: 0;
	}
	.nav-links a,
	.tools-menu summary {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.55rem clamp(0.4rem, 0.68vw, 0.75rem);
		font-size: var(--text-sm);
		font-weight: 550;
		white-space: nowrap;
		color: var(--ink);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	.nav-links a:hover,
	.tools-menu summary:hover,
	.tools-menu[open] summary {
		background: var(--wash);
		text-decoration: none;
	}
	.nav-links a[aria-current],
	.tools-menu .current {
		color: var(--accent);
		font-weight: 650;
	}
	.nav-links:not([popover]) > a[aria-current],
	.tools-menu .current {
		text-decoration: underline;
		text-underline-offset: 0.45em;
		text-decoration-thickness: 2px;
	}
	.tools-menu {
		position: relative;
	}
	.tools-menu summary {
		list-style: none;
	}
	.tools-menu summary::-webkit-details-marker {
		display: none;
	}
	.tools-menu[open] svg {
		transform: rotate(180deg);
	}
	.tools-menu div {
		position: absolute;
		top: calc(100% + 0.55rem);
		right: 0;
		width: max-content;
		min-width: 14rem;
		max-width: 90vw;
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-overlay);
		padding: 0.45rem;
	}
	.tools-menu div a {
		padding: 0.6rem 0.8rem;
		white-space: normal;
	}
	.tools-menu a[aria-current],
	.nav-links[popover] a[aria-current] {
		background: var(--mark);
		color: var(--mark-ink);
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

	.nav-tools .tool-text {
		display: none;
	}
	.nav-tools :global(select) {
		background-color: transparent;
		border-color: transparent;
		color: var(--ink);
		font-weight: 550;
	}
	.nav-tools :global(select:hover),
	.nav-tools :global(select:focus-visible) {
		background-color: var(--bg);
		border-color: var(--line);
	}
	.nav-tools :global(.language-select) {
		border-inline-start: 1px solid var(--line);
		margin-inline-start: 0.25rem;
		padding-inline-start: 0.25rem;
	}
	.nav-tools .external {
		gap: 0.3rem;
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
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.nav-links[popover] {
		display: none;
		position: fixed;
		inset: calc(var(--header-h) - 0.2rem) 1rem auto auto;
		margin: 0;
		width: min(27rem, calc(100vw - 2rem));
		max-height: calc(100dvh - var(--header-h) - 1rem);
		overflow: auto;
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		padding: 0.75rem;
		box-shadow: var(--shadow-overlay);
	}
	.nav-links:popover-open {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.nav-links[popover] strong {
		grid-column: 1/-1;
		font-size: var(--text-xs);
		color: var(--ink-mute);
		border-top: 1px solid var(--line);
		padding: 0.8rem 0.6rem 0.25rem;
		margin-top: 0.45rem;
	}
	.nav-links[popover] a {
		white-space: normal;
		overflow-wrap: anywhere;
		padding: 0.7rem 0.6rem;
		line-height: 1.3;
		min-height: 44px;
	}
	/* Longer translated navigation labels get room before the tools collapse. */
	:global(html[lang='es']) .nav-tools :is(.external, kbd) {
		display: none;
	}
	:global(html[lang='es']) .nav-links:not([popover]) :is(a, summary) {
		padding-inline: 0.45rem;
	}
	.ruler-inner:has(.menu-toggle) {
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr) auto;
		gap: 0.6rem;
	}
	@media (max-width: 1410px) {
		.nav-tools .external {
			display: none;
		}
	}
	@media (max-width: 1320px) {
		.nav-tools kbd {
			display: none;
		}
		.ruler-inner {
			gap: 0.45rem;
		}
	}
	@media (max-width: 1230px) {
		.nav-tools .search span:first-of-type {
			position: absolute;
			clip-path: inset(50%);
		}
		.nav-tools .tool {
			padding-inline: 6px;
		}
	}
	@media (max-width: 1100px) {
		.ruler-inner {
			display: grid;
			grid-template-columns: auto auto minmax(0, 1fr) auto;
			gap: 0.6rem;
		}
		.nav-links:not([popover]) {
			overflow-x: auto;
			scrollbar-width: none;
		}
		.nav-links:not([popover]) .tools-menu div {
			position: fixed;
			top: var(--header-h);
			right: 1rem;
		}
		.nav-tools {
			gap: 2px;
		}
		.nav-tools :global(select) {
			font-size: 0.8rem;
		}
		.nav-tools .tool {
			flex: none;
			min-height: 40px;
		}
	}
	@media (max-width: 760px) {
		.ruler-inner,
		.ruler-inner:has(.menu-toggle) {
			grid-template-columns: auto auto minmax(0, 1fr);
			grid-template-rows: 46px 46px;
			row-gap: 0;
		}
		.nav-tools {
			grid-column: 1/-1;
			margin-inline-start: 0;
			overflow-x: auto;
			scrollbar-width: none;
			border-block-start: 1px solid var(--line);
		}
		.nav-tools .search {
			margin-inline-end: auto;
			border-color: transparent;
			background: none;
		}
		.nav-tools .search span:first-of-type {
			position: static;
			clip-path: none;
		}
		.nav-tools :global(.language-select) {
			padding: 0;
			margin: 0;
			border: 0;
		}
		.nav-links[popover] {
			inset-block-start: 46px;
		}
	}
	@media (max-width: 420px) {
		.nav-links[popover] {
			width: calc(100vw - 1rem);
			inset-inline-end: 0.5rem;
			padding: 0.45rem;
		}
		.nav-links[popover] a {
			padding-inline: 0.4rem;
			hyphens: auto;
		}
		.nav-links[popover] a:last-child {
			grid-column: 1/-1;
		}
		.nav-tools :global(select) {
			max-width: 38vw;
		}
		.nav-tools :global(.language-select select) {
			max-width: 25vw;
		}

		.ruler-inner {
			inline-size: calc(100% - 2 * var(--space-2));
		}
		.nav-tools .tool {
			padding-inline: var(--space-1);
			min-inline-size: 24px;
			justify-content: center;
		}
		.nav-tools .search span:first-of-type {
			position: absolute;
			clip-path: inset(50%);
		}
		.menu-toggle span {
			display: none;
		}
	}
</style>
