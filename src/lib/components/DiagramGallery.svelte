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
	let { title, items }: { title: string; items: readonly Entry[] } = $props();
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
<article class="desk">
	<header class="desk-title">
		<div class="heading">
			<h1>{title}</h1>
			<span class="desk-count" aria-live="polite">{visible.length}</span>
			{#if items[0]?.doc}<a class="peer" href={href('/templates')}>
					{t('Templates')} <span aria-hidden="true">→</span>
				</a>
			{:else}<a class="peer" href={href('/examples')}>
					{t('Examples')} <span aria-hidden="true">→</span>
				</a>{/if}
		</div>
		<div class="filters">
			<label>
				{t('Filter')}
				<select bind:value={group}>
					<option value="">{t('All')}</option>
					{#each [...new Set(items.map((item) => item.group))] as name}<option value={name}>
							{t(name)}
						</option>{/each}
				</select>
			</label>
			<input
				class="desk-search"
				type="search"
				aria-label={t('Search diagrams')}
				placeholder={t('Search titles and source code')}
				bind:value={query}
			/>
		</div>
	</header>
	<div class="catalogue">
		{#each visible as item, index (item.id)}
			<article class="sample" class:example={!!item.doc}>
				<div class="drawing dot-paper">
					{#if selected !== item}
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output from repository examples -->
						{@html item.svg}
					{/if}
				</div>
				<button
					class="expand"
					type="button"
					aria-label={t('Preview {0}', [t(item.title)])}
					aria-haspopup="dialog"
					onclick={() => preview(index)}
				>
					<svg
						width="16"
						height="16"
						viewBox="0 0 18 18"
						fill="none"
						stroke="currentColor"
						stroke-width="1.6"
						aria-hidden="true"
					>
						<path d="M2 7V2H7M11 2H16V7M16 11V16H11M7 16H2V11" />
					</svg>
				</button>
				<div class="caption">
					<span>{t(item.group)}</span>
					<h2>{t(item.title)}</h2>
					{#if item.description}<p>{t(item.description)}</p>{/if}
					<div class="actions">
						{#if item.doc}<a href={href('/docs/latest/' + item.doc)}>{t('Docs')}</a>{/if}
						<a
							class="open"
							href={href(item.href)}
							aria-label={item.doc ? t('Open {0}', [t(item.title)]) : undefined}
						>
							{item.doc ? t('Open') : t('Open template')} <span aria-hidden="true">↗</span>
						</a>
					</div>
				</div>
			</article>
		{:else}
			<div class="empty">
				<p>{t('No matches')}</p>
				<button
					class="btn"
					onclick={() => {
						query = '';
						group = '';
					}}
				>
					{t('Reset filters')}
				</button>
			</div>{/each}
	</div>
	<dialog bind:this={viewer} aria-labelledby="sample-title" onclose={() => (current = undefined)}>
		{#if selected && current !== undefined}
			<header class="viewer-heading">
				<div aria-live="polite">
					<span class="counter">{current + 1} / {visible.length} · {t(selected.group)}</span>
					<h2 id="sample-title">{t(selected.title)}</h2>
				</div>
				<button type="button" onclick={() => viewer.close()}>
					{t('Close')} <span aria-hidden="true">×</span>
				</button>
			</header>
			{#key selected.id}
				<div class="large dot-paper" class:listing={sourceVisible}>
					{#if sourceVisible}
						<CodeEditor
							readonly
							fit
							compact
							value={selected.source}
							ariaLabel={t(selected.title)}
						/>
					{:else}
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- same compiler output moved out of the grid to preserve unique SVG IDs -->
						{@html selected.svg}
					{/if}
				</div>
			{/key}
			<div class="viewer-tools">
				<div class="move">
					<button
						type="button"
						disabled={visible.length < 2}
						aria-label={t('Previous')}
						onclick={() => step(-1)}
					>
						←
					</button>
					<button
						type="button"
						disabled={visible.length < 2}
						aria-label={t('Next')}
						onclick={() => step(1)}
					>
						→
					</button>
				</div>
				<button type="button" onclick={() => (sourceVisible = !sourceVisible)}>
					{sourceVisible ? t('Drawing') : t('View source')}
				</button>
				<a class="btn btn-solid" href={href(selected.href)}>
					{t('Open in playground')} <span aria-hidden="true">↗</span>
				</a>
			</div>
		{/if}
	</dialog>
</article>

<style>
	.catalogue {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 2rem clamp(1rem, 2vw, 1.75rem);
	}
	.filters,
	.caption > span,
	p {
		font-size: 0.84rem;
		color: var(--ink-mute);
	}
	.peer {
		font-size: var(--text-sm);
		font-weight: 600;
		margin-left: 0.5rem;
	}
	.heading {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	.filters label {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.filters select {
		font: inherit;
		background: var(--bg);
		color: var(--ink);
		border: 1px solid var(--line);
		border-radius: 6px;
		padding: 7px;
		min-height: 42px;
		max-width: 15em;
	}
	.sample {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		border-top: 1px solid var(--line-strong);
		overflow: hidden;
		content-visibility: auto;
		contain-intrinsic-size: auto 330px;
	}
	.sample:is(:hover, :focus-within) {
		border-color: var(--accent);
	}
	.drawing {
		height: clamp(11rem, 15vw, 14rem);
		background: var(--canvas-dots), var(--bg);
		--schematic-surface: transparent;
		display: grid;
		place-items: center;
		border-bottom: 1px solid var(--line);
		padding: 10px;
	}
	.drawing :global(svg) {
		stroke-width: 1.8;
		width: 100%;
		height: clamp(9rem, 13vw, 12rem);
		max-width: 100%;
	}
	.caption {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: flex-start;
		padding: 0.8rem 0.1rem 0.25rem;
		overflow-wrap: anywhere;
	}
	.caption > span {
		font: 0.76rem var(--font-mono);
	}
	.caption h2 {
		margin: 4px 0 8px;
	}
	p {
		margin: 0 0 12px;
	}
	.actions {
		display: flex;
		gap: 18px;
		font-size: 0.87rem;
		font-weight: 640;
		margin-top: auto;
	}

	@media (max-width: 680px) {
		.example {
			display: grid;
			grid-template-columns: 36% minmax(0, 1fr);
			contain-intrinsic-size: auto 140px;
		}
		.example .drawing {
			height: auto;
			min-width: 0;
			border-bottom: 0;
			border-right: 1px solid var(--line);
			padding: 5px;
		}
		.example .drawing :global(svg) {
			height: 112px;
		}
		.example .caption {
			padding: 12px 0.25rem 0.75rem 0.75rem;
		}
		.example .caption > span {
			padding-right: 1.9rem;
		}
		.example .expand {
			top: 0.25rem;
			right: 0;
		}
		.example h2 {
			font-size: 1rem;
		}
		.catalogue {
			gap: 12px;
		}
	}

	.filters {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		max-width: 100%;
	}
	.filters input {
		width: 295px;
		max-width: 100%;
	}

	.open::after {
		content: '';
		position: absolute;
		inset: 0;
	}
	.actions a:not(.open) {
		position: relative;
		z-index: 1;
	}
	@media (max-width: 680px) {
		.filters {
			width: 100%;
			flex-direction: column-reverse;
			align-items: stretch;
		}
		.filters input {
			width: 100%;
		}
		.filters label {
			min-width: 0;
		}
		.filters select {
			flex: 1;
			min-width: 0;
			max-width: none;
		}
	}

	.expand {
		position: absolute;
		top: 0.5rem;
		right: 0.5rem;
		z-index: 1;
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--ink-mute);
	}
	.expand:hover,
	.expand:focus-visible {
		background: var(--ink);
		color: var(--bg);
	}
	.empty {
		grid-column: 1/-1;
		padding-block: 3rem;
		text-align: center;
		border-block: 1px solid var(--line);
	}
	.empty p {
		font-size: var(--text-base);
	}
	dialog {
		width: min(68rem, 94vw);
		max-height: 94dvh;
		padding: 0;
		background: var(--bg);
		color: var(--ink);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-overlay);
	}
	dialog::backdrop {
		background: rgb(12 14 10 / 55%);
	}
	:global(html:has(.catalogue + dialog[open])) {
		overflow: hidden;
	}
	.viewer-heading,
	.viewer-tools {
		display: flex;
		gap: 0.6rem 1rem;
		align-items: center;
		justify-content: space-between;
		padding: 1rem 1.25rem;
	}
	.viewer-heading h2 {
		margin: 0;
		line-height: 1.25;
	}
	.counter {
		font: var(--text-xs) var(--font-mono);
		color: var(--ink-mute);
	}
	.large {
		background: var(--canvas-dots), var(--bg);
		--schematic-surface: transparent;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		height: min(59dvh, 38rem);
		grid-template-rows: minmax(0, 1fr);
		align-items: center;
		padding: 1.5rem;
		border-block: 1px solid var(--line);
	}
	.large :global(figure.schematic-frame) {
		height: 100%;
		min-height: 0;
		grid-template-rows: minmax(0, 1fr);
	}
	.large :global(svg) {
		width: 100%;
		height: 100%;
		min-height: 0;
	}
	.large.listing {
		padding: 0;
		align-items: start;
		--editor-max: 100%;
		background: var(--wash);
		grid-template-rows: minmax(0, 1fr);
	}
	.listing :global(.editor) {
		border: 0;
		border-radius: 0;
	}
	.viewer-tools {
		flex-wrap: wrap;
	}
	.move {
		display: flex;
		gap: 0.25rem;
	}
	.viewer-heading button,
	.viewer-tools button {
		font-size: var(--text-sm);
		font-weight: 600;
		padding: 0.45rem;
		min-height: 40px;
		white-space: nowrap;
	}
	.viewer-heading span[aria-hidden] {
		margin-left: 0.25rem;
		font-size: 1.25rem;
	}
	.viewer-tools .move button {
		min-width: 42px;
		font-size: 1.1rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
	}
	.viewer-tools button:hover,
	.viewer-heading button:hover {
		background: var(--wash);
		color: var(--accent);
	}
	.viewer-tools .btn {
		margin-left: auto;
		font-size: var(--text-sm);
	}
	@media (max-width: 540px) {
		.viewer-heading,
		.viewer-tools {
			padding: 0.75rem;
		}
		.large {
			height: 42dvh;
			padding: 0.4rem;
		}
		.viewer-tools .btn {
			width: 100%;
			justify-content: center;
		}
	}
</style>
