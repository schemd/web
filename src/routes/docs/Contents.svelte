<script lang="ts">
	/** The same contents beside every guide. The open page also lists its sections. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import type { ReaderPage } from '#lib/server/reader.ts';
	const { t, href } = useLanguage();
	let {
		volumes,
		line,
		current,
		sections = [],
		reading = ''
	}: {
		/** Every package that has guides. */
		volumes: ReaderPage['volumes'];
		/** The line being read, such as `1.12` or `json/0.2`. */
		line: string;
		/** Path of the open page. */
		current: string;
		sections?: readonly {
			readonly id: string;
			readonly title: string;
			readonly release?: boolean;
		}[];
		/** Id of the section being read. */
		reading?: string;
	} = $props();
	type Volume = (typeof volumes)[number];
	/** The package being read is first and open. The others are one fold each. */
	const shown = $derived(volumes.find((volume) => volume.line === line)!);
	const others = $derived(volumes.filter((volume) => volume !== shown));
	const groupsOf = (volume: Volume) => [...new Set(volume.pages.map((page) => page.group))];
	const notes = $derived(sections.filter((section) => section.release));
	const parts = $derived(sections.filter((section) => !section.release));
	const mark = (path: string) => (path === current ? 'page' : undefined);
	let open = $state(false);
</script>

{#snippet links(items: typeof sections)}
	<ol>
		{#each items as section (section.id)}
			<li>
				<a
					href={'#' + section.id}
					class:reading={section.id === reading}
					aria-current={section.id === reading ? 'location' : undefined}
					onclick={() => (open = false)}
				>
					{section.title}
				</a>
			</li>
		{/each}
	</ol>
{/snippet}
{#snippet chapters(volume: Volume)}
	{#each groupsOf(volume) as group (group)}
		{#if volume.slug === 'core'}<h2>{t(group)}</h2>{/if}
		{#each volume.pages.filter((page) => page.group === group) as page (page.slug)}
			{@const path = `/docs/${volume.line}/${page.slug}`}
			<a href={href(path)} aria-current={mark(path)} onclick={() => (open = false)}>{page.label}</a>
			{#if path === current && sections.length}
				{@render links(parts)}
				{#if notes.length}
					<details open={notes.some((note) => note.id === reading)}>
						<summary>{t('Release notes')}</summary>
						{@render links(notes)}
					</details>
				{/if}
			{/if}
		{/each}
	{/each}
{/snippet}
{#snippet list()}
	{#if shown.slug !== 'core'}<h2>{shown.name}</h2>{/if}
	{@render chapters(shown)}
	{#if shown.slug !== 'core'}
		<a href={href(packageHref(shown.slug))} onclick={() => (open = false)}>
			{t('Package and API reference')}
		</a>
	{/if}
	<h2>{t('Packages')}</h2>
	{#each others as volume (volume.slug)}
		<details class="volume">
			<summary>{volume.name}</summary>
			{@render chapters(volume)}
		</details>
	{/each}
	<a href={href('/packages')}>{t('Which one do I need?')}</a>
{/snippet}

<nav class="toc aside" aria-label={t('Documentation')}>{@render list()}</nav>
<details class="menu" bind:open>
	<summary>{t('Contents')}</summary>
	<nav class="toc" aria-label={t('Documentation')}>{@render list()}</nav>
</details>

<style>
	.aside {
		position: sticky;
		inset-block-start: calc(var(--header-h) + 14px);
		max-block-size: calc(100dvh - var(--header-h) - 28px);
		overflow-y: auto;
		scrollbar-width: thin;
	}
	.aside :global(h2:first-child) {
		margin-block-start: 0;
	}
	ol {
		margin: 2px 0 6px;
		padding: 0 0 0 12px;
		list-style: none;
	}
	ol a,
	details summary {
		display: block;
		padding: 3px 10px;
		font-size: var(--text-sm);
		font-weight: 400;
		line-height: 1.35;
		color: var(--ink-mute);
		cursor: pointer;
	}
	.toc ol a.reading {
		background: none;
		box-shadow: none;
		font-weight: 600;
		color: var(--ink);
	}
	.volume > summary {
		padding: 6px 10px;
		font-size: inherit;
		color: var(--ink);
	}
	.volume[open] {
		padding-block-end: 8px;
	}
	.volume :global(a) {
		margin-inline-start: 12px;
	}
	.volume :global(h2) {
		margin-inline-start: 12px;
	}
	.menu {
		display: none;
	}
	@media (max-width: 1100px) {
		.aside {
			display: none;
		}
		.menu {
			display: block;
			padding: 0 14px;
			border-radius: var(--radius-sm);
			background: var(--bg-panel);
		}
		.menu > summary {
			padding: 10px 0;
			font-size: inherit;
			font-weight: 600;
			color: var(--ink);
		}
		.menu[open] {
			padding-block-end: 12px;
		}
	}
</style>
