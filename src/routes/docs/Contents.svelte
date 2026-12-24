<script lang="ts">
	/** The same contents beside every guide. The open page also lists its sections. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import { PACKAGES } from '#lib/packages/catalog.ts';
	const { t, href } = useLanguage();
	let {
		version,
		pages,
		rust,
		current,
		sections = [],
		reading = ''
	}: {
		version: string;
		pages: readonly { readonly slug: string; readonly label: string; readonly group: string }[];
		rust: readonly { readonly slug: string; readonly title: string; readonly path: string }[];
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
	const groups = $derived([...new Set(pages.map((page) => page.group))]);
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
{#snippet list()}
	{#each groups as group (group)}
		<h2>{t(group)}</h2>
		{#each pages.filter((page) => page.group === group) as page (page.slug)}
			{@const path = `/docs/${version}/${page.slug}`}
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
	<h2>Rust</h2>
	{#each rust as topic (topic.slug)}
		<a href={href(topic.path)} aria-current={mark(topic.path)} onclick={() => (open = false)}>
			{t(topic.title)}
		</a>
	{/each}
	<h2>{t('Packages')}</h2>
	{#each PACKAGES as entry (entry.slug)}
		<a href={href('/packages/' + entry.slug)}>{entry.name}</a>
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
