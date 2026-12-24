<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { tick } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	type Entry = {
		id: string;
		title: string;
		svg: string;
		href: string;
		group: string;
		description?: string;
		doc?: string;
		source: string;
	};
	let { title, lead, items }: { title: string; lead: string; items: readonly Entry[] } = $props();
	let query = $state('');
	let group = $state('');
	const needle = $derived(query.trim().toLowerCase());
	const visible = $derived(
		items.filter(
			(item) =>
				(!group || item.group === group) &&
				(!needle ||
					[t(item.title), t(item.group), item.source, item.description]
						.join(' ')
						.toLowerCase()
						.includes(needle))
		)
	);
	let viewer: HTMLDialogElement;
	let current = $state<number>();
	const selected = $derived(current === undefined ? undefined : visible[current]);
	let sourceVisible = $state(false);
	async function preview(index: number) {
		current = index;
		sourceVisible = false;
		await tick();
		viewer.showModal();
	}
	function step(direction: number) {
		if (current !== undefined && visible.length)
			current = (current + direction + visible.length) % visible.length;
	}
	function navigate(event: KeyboardEvent) {
		if (
			!viewer?.open ||
			event.target instanceof HTMLTextAreaElement ||
			event.altKey ||
			event.metaKey ||
			event.ctrlKey
		)
			return;
		if (event.key === 'ArrowLeft') step(-1);
		if (event.key === 'ArrowRight') step(1);
	}
</script>

<svelte:window onkeydown={navigate} />
<header class="phead">
	<h1>{title}</h1>
	<p class="lead">{lead}</p>
</header>
<div class="filters">
	<label class="finder">
		{t('Find an example')}
		<input class="field" type="search" bind:value={query} />
	</label>
	<label>
		{t('Group')}
		<select class="field" bind:value={group}>
			<option value="">{t('All')}</option>
			{#each [...new Set(items.map((item) => item.group))] as name (name)}
				<option value={name}>{t(name)}</option>
			{/each}
		</select>
	</label>
	<span role="status">{t('{0} shown', [visible.length])}</span>
</div>
<div class="catalogue">
	{#each visible as item, index (item.id)}
		<article class="sample">
			<div class="drawing ink-only">
				{#if selected !== item}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output from repository examples -->
					{@html item.svg}
				{/if}
			</div>
			<h2>
				<a class="open" href={href(item.href)}>{t(item.title)}</a>
			</h2>
			<p>
				{#if item.doc}<a href={href('/docs/latest/' + item.doc)}>{t(item.group)}</a>
				{:else}{t(item.group)}{/if}
			</p>
			<button
				class="btn expand"
				type="button"
				aria-label={t('Look closer at {0}', [t(item.title)])}
				aria-haspopup="dialog"
				onclick={() => preview(index)}
			>
				{t('Look closer')}
			</button>
		</article>
	{:else}
		<div class="empty">
			<p>{t('No example matches.')}</p>
			<button
				class="btn"
				onclick={() => {
					query = '';
					group = '';
				}}
			>
				{t('Show all examples')}
			</button>
		</div>
	{/each}
</div>
<dialog bind:this={viewer} aria-labelledby="sample-title" onclose={() => (current = undefined)}>
	{#if selected && current !== undefined}
		<header class="viewer-heading">
			<div aria-live="polite">
				<h2 id="sample-title">{t(selected.title)}</h2>
				<p>
					{selected.description
						? t(selected.description)
						: t('{0} of {1}', [current + 1, visible.length])}
				</p>
			</div>
			<button type="button" class="btn" onclick={() => viewer.close()}>{t('Close')}</button>
		</header>
		{#key selected.id}
			<div class="large quiet-ink" class:listing={sourceVisible}>
				{#if sourceVisible}
					<CodeEditor readonly fit compact value={selected.source} ariaLabel={t(selected.title)} />
				{:else}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- same compiler output moved out of the grid to preserve unique SVG IDs -->
					{@html selected.svg}
				{/if}
			</div>
		{/key}
		<div class="viewer-tools">
			<button type="button" class="btn" disabled={visible.length < 2} onclick={() => step(-1)}>
				{t('Previous')}
			</button>
			<button type="button" class="btn" disabled={visible.length < 2} onclick={() => step(1)}>
				{t('Next')}
			</button>
			<button type="button" class="btn" onclick={() => (sourceVisible = !sourceVisible)}>
				{sourceVisible ? t('Show the drawing') : t('Show the source')}
			</button>
			<a class="btn primary" href={href(selected.href)}>{t('Open in the playground')}</a>
		</div>
	{/if}
</dialog>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 18px;
		margin-block-end: 22px;
	}
	.filters label:not(.finder) {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 600;
	}
	.filters [role='status'] {
		color: var(--ink-mute);
	}
	.catalogue {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 210px), 1fr));
		gap: 22px 12px;
	}
	.sample {
		position: relative;
		min-inline-size: 0;
		content-visibility: auto;
		contain-intrinsic-size: auto 210px;
	}
	.drawing {
		display: grid;
		place-items: center;
		block-size: 140px;
		padding: 10px;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow: hidden;
	}
	.drawing :global(figure) {
		display: grid;
		inline-size: 100%;
		margin: 0;
		padding: 0;
	}
	.drawing :global(svg) {
		stroke-width: 2.4;
		inline-size: 100%;
		block-size: 120px;
		max-inline-size: 100%;
	}
	.sample:has(.open:hover, .open:focus-visible) .drawing {
		box-shadow: 0 0 0 2px var(--accent);
	}
	.sample h2 {
		margin: 8px 0 0;
		font-size: 1rem;
		line-height: 1.3;
	}
	.sample :is(h2, p) a {
		display: inline-block;
		min-block-size: 24px;
	}
	.sample p {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.open {
		color: var(--ink);
	}
	/* The drawing opens it too. */
	.open::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.sample p a {
		position: relative;
		z-index: 1;
		color: inherit;
	}
	.expand {
		position: absolute;
		inset-block-start: 6px;
		inset-inline-end: 6px;
		z-index: 1;
		min-block-size: 30px;
		padding: 0 10px;
		font-size: var(--text-sm);
	}
	@media (hover: hover) {
		.expand:not(:focus-visible) {
			opacity: 0;
		}
		.sample:hover .expand {
			opacity: 1;
		}
	}
	.empty {
		grid-column: 1 / -1;
	}
	dialog {
		inline-size: min(68rem, 94vw);
		max-block-size: 94dvh;
		padding: 0;
		border: 0;
		border-radius: var(--radius-md);
		background: var(--bg-panel);
		color: var(--ink);
		box-shadow: var(--shadow-overlay);
	}
	dialog::backdrop {
		background: rgb(12 18 20 / 55%);
	}
	:global(html:has(.catalogue + dialog[open])) {
		overflow: hidden;
	}
	.viewer-heading,
	.viewer-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 12px 16px;
	}
	.viewer-heading {
		flex-wrap: nowrap;
		align-items: start;
		justify-content: space-between;
	}
	.viewer-heading :is(h2, p) {
		margin: 0;
	}
	.viewer-heading p {
		color: var(--ink-mute);
	}
	.large {
		--schematic-surface: transparent;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		align-items: center;
		block-size: min(62dvh, 40rem);
		padding: 18px;
		background: var(--bg);
	}
	.large :global(figure) {
		block-size: 100%;
		min-block-size: 0;
		margin: 0;
		grid-template-rows: minmax(0, 1fr);
	}
	.large :global(figcaption),
	.large :global(.schematic-grid) {
		display: none;
	}
	.large :global(svg) {
		inline-size: 100%;
		block-size: 100%;
		min-block-size: 0;
	}
	.large.listing {
		--editor-max: 100%;
		align-items: start;
		padding: 0;
	}
	.listing :global(.editor.editor) {
		border: 0;
		border-radius: 0;
	}
	.viewer-tools .primary {
		margin-inline-start: auto;
	}
	@media (max-width: 540px) {
		.filters > label {
			inline-size: 100%;
		}
		.catalogue {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.drawing {
			block-size: 108px;
			padding: 6px;
		}
		.drawing :global(svg) {
			block-size: 96px;
		}
		.large {
			block-size: 46dvh;
			padding: 6px;
		}
	}
</style>
