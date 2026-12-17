<script lang="ts">
	import Copy from '#lib/components/Copy.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';

	let { data }: PageProps = $props();

	let familyFilter = $state<string>('all');
	let query = $state('');
	let mode = $state<'atlas' | 'table'>('atlas');
	let selectedKind = $state<string | undefined>();

	const visibleFamilies = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		return data.families
			.filter((group) => familyFilter === 'all' || group.family === familyFilter)
			.map((group) => ({
				...group,
				kinds:
					needle === ''
						? group.kinds
						: group.kinds.filter(
								(entry) =>
									entry.kind.includes(needle) ||
									entry.pinNames.some((pin) => pin.toLowerCase().includes(needle))
							)
			}))
			.filter((group) => group.kinds.length > 0);
	});

	const selected = $derived(
		selectedKind === undefined
			? undefined
			: visibleFamilies.flatMap((group) => group.kinds).find((entry) => entry.kind === selectedKind)
	);
</script>

<Seo
	title={t('Components · schemd')}
	description={t(
		'Datasheets for all {0} schemd component kinds: their options, the values and ranges each accepts, their defaults and their pins, generated from the compiler.',
		[data.total]
	)}
	canonicalPath="/components"
/>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape') selectedKind = undefined;
	}}
/>
<article class="desk index">
	<header class="desk-title">
		<h1>
			{t('Components')}
			<span class="desk-count" aria-live="polite">
				{visibleFamilies.reduce((count, group) => count + group.kinds.length, 0)}
			</span>
		</h1>
		<input
			type="search"
			class="desk-search"
			bind:value={query}
			placeholder={t('Filter kind or pin…')}
			aria-label={t('Filter component kinds')}
		/>
	</header>
	<div class="desk-bar">
		<div class="selector-tabs" role="tablist" aria-label={t('Component families')}>
			<button
				type="button"
				role="tab"
				aria-selected={familyFilter === 'all'}
				onclick={() => (familyFilter = 'all')}
			>
				{t('All')}
			</button>
			{#each data.families as group (group.family)}
				<button
					type="button"
					role="tab"
					aria-selected={familyFilter === group.family}
					onclick={() => (familyFilter = group.family)}
				>
					{t(group.label)}
				</button>
			{/each}
		</div>
		<div class="seg" role="group" aria-label={t('Display mode')}>
			<button type="button" aria-pressed={mode === 'atlas'} onclick={() => (mode = 'atlas')}>
				<svg
					width="14"
					height="14"
					viewBox="0 0 14 14"
					fill="none"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path d="M1 1h5v5H1zM8 1h5v5H8zM1 8h5v5H1zM8 8h5v5H8z" />
				</svg>{t('Atlas')}
			</button>
			<button type="button" aria-pressed={mode === 'table'} onclick={() => (mode = 'table')}>
				<svg
					width="14"
					height="14"
					viewBox="0 0 14 14"
					fill="none"
					stroke="currentColor"
					aria-hidden="true"
				>
					<path d="M1 1h12v12H1zM1 5h12M1 9h12M5 1v12" />
				</svg>{t('Table')}
			</button>
		</div>
	</div>
	{#each visibleFamilies as group (group.family)}
		<section aria-labelledby={`family-${group.family}`}>
			<h2 id={`family-${group.family}`}>
				{t(group.label)} <span class="desk-count">{group.kinds.length}</span>
			</h2>
			{#if mode === 'atlas'}
				<div class="stencil-grid">
					{#each group.kinds as entry (entry.kind)}
						<div class="stencil-cell" class:selected={selectedKind === entry.kind}>
							<button
								type="button"
								class="stencil-glyph dot-paper"
								aria-pressed={selectedKind === entry.kind}
								aria-label={t('Preview {0}', [entry.kind])}
								onclick={() =>
									(selectedKind = selectedKind === entry.kind ? undefined : entry.kind)}
							>
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
								{@html entry.svg}
							</button>
							<div class="stencil-foot">
								<a href={href(`/components/${entry.kind}`)}><code>{entry.kind}</code></a>
								<span class="stencil-meta tabular">
									{t(entry.pins)}
									{entry.pins === 1 ? t('pin') : t('pins')}
								</span>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<table class="spec">
					<thead>
						<tr>
							<th scope="col">{t('Kind')}</th>
							<th scope="col" class="n">{t('Options')}</th>
							<th scope="col" class="n">{t('Variants')}</th>
							<th scope="col" class="n">{t('Pins')}</th>
						</tr>
					</thead>
					<tbody>
						{#each group.kinds as entry (entry.kind)}
							<tr>
								<td><a href={href(`/components/${entry.kind}`)}><code>{entry.kind}</code></a></td>
								<td class="n tabular">{t(entry.options)}</td>
								<td class="n tabular">{entry.variants === 0 ? t('') : t(entry.variants)}</td>
								<td class="n tabular">{t(entry.pins)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</section>
	{:else}
		<div class="empty">
			<p>{t('No matches')}</p>
			<button
				class="btn"
				onclick={() => {
					query = '';
					familyFilter = 'all';
				}}
			>
				{t('Reset filters')}
			</button>
		</div>
	{/each}

	{#if mode === 'atlas' && selected}
		<aside class="drawer" aria-label={t('Component preview')}>
			<div class="drawer-head">
				<h3><code>{selected.kind}</code></h3>
				<button type="button" class="drawer-close" onclick={() => (selectedKind = undefined)}>
					{t('Close')}
				</button>
			</div>
			<div class="drawer-glyph">
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
				{@html selected.svg}
			</div>
			<div class="drawer-pins">
				{#each selected.pinNames as pin (pin)}
					<code>{pin}</code>
				{/each}
			</div>
			<div class="drawer-snippet">
				<CodeEditor readonly fit compact value={selected.snippet} ariaLabel="Source code" />
				<Copy text={selected.snippet} />
			</div>
			<a class="btn btn-solid" href={href(`/components/${selected.kind}`)}>{t('Open datasheet')}</a>
		</aside>
	{/if}
</article>

<style>
	.desk-bar {
		position: sticky;
		top: var(--header-h);
		z-index: 4;
		background: var(--vellum);
		border-color: var(--line-strong);
		padding-block: 0.45rem;
	}
	.selector-tabs button {
		border-radius: 0;
	}
	.selector-tabs button[aria-selected='true'] {
		background: transparent;
		color: var(--accent);
		box-shadow: inset 0 -2px var(--accent);
	}
	.selector-tabs button:hover {
		background: var(--wash);
		box-shadow: inset 0 -2px var(--accent);
	}
	.seg button {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}
	.empty {
		text-align: center;
		padding: 2rem 0;
	}
	.stencil-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
		border-top: 1px solid var(--line);
		border-inline-start: 1px solid var(--line);
		background: var(--vellum);
	}
	.stencil-cell {
		border-inline-end: 1px solid var(--line);
		border-bottom: 1px solid var(--line);
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: var(--bg);
	}
	.stencil-cell:is(:hover, :focus-within, .selected) {
		outline: 1px solid var(--accent);
		z-index: 1;
	}
	.stencil-glyph {
		display: grid;
		place-items: center;
		width: 100%;
		height: 108px;
		padding: 8px;
		background-color: transparent;
		background-image: none;
		--schematic-surface: transparent;
	}
	.stencil-cell:is(:hover, :focus-within, .selected) .stencil-glyph {
		background: var(--canvas-dots), var(--bg-inset);
	}
	.stencil-cell.selected .stencil-foot {
		background: var(--mark);
	}
	.stencil-cell.selected .stencil-foot a,
	.stencil-cell.selected .stencil-meta {
		color: var(--mark-ink);
	}
	.stencil-foot a {
		font-weight: 600;
		color: var(--ink);
	}
	.stencil-foot a:hover {
		color: var(--accent);
	}
	.stencil-glyph :global(svg) {
		stroke-width: 1.85;
		width: 100%;
		height: 84px;
	}
	.stencil-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px;
		gap: 6px;
		margin-top: auto;
		font-size: 0.9rem;
		overflow-wrap: anywhere;
	}
	.stencil-meta {
		color: var(--ink-mute);
		font-size: 0.74rem;
		white-space: nowrap;
	}
	@media (max-width: 680px) {
		.desk-title input {
			width: 100%;
		}
		.desk-bar {
			gap: 2px;
			position: static;
		}
		.stencil-grid {
			border: 0;
			grid-template-columns: 1fr;
			gap: 0;
		}
		.stencil-cell {
			display: grid;
			grid-template-columns: 76px 1fr;
			align-items: center;
			border: 0;
			border-bottom: 1px solid var(--line);
			border-radius: 0;
		}
		.stencil-glyph {
			height: 58px;
			padding: 0;
			background: none;
		}
		.stencil-glyph :global(svg) {
			height: 54px;
		}
		.stencil-foot {
			margin-top: 0;
		}
		.stencil-foot a {
			padding-block: 10px;
		}
		table.spec :is(td, th) {
			padding: 6px 3px;
			overflow-wrap: anywhere;
			font-size: 0.76rem;
		}
	}
	.drawer {
		position: fixed;
		max-block-size: calc(100dvh - 2 * var(--space-4));
		grid-template-columns: minmax(0, 1fr);
		overflow: auto;
		inset-block-end: var(--space-4);
		inset-inline-end: var(--space-4);
		z-index: 30;
		inline-size: min(360px, calc(100vw - 2 * var(--space-4)));
		display: grid;
		gap: var(--space-3);
		padding: var(--space-4);
		background: var(--bg);
		border: 1px solid var(--edge);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-overlay);
	}

	.drawer-head {
		display: flex;
		align-items: center;
		justify-content: space-between;

		& h3 {
			margin: 0;
			font-size: var(--text-md);
		}
	}

	.drawer-close {
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--ink-mute);
	}

	.drawer-glyph {
		display: grid;
		place-items: center;
		min-block-size: 120px;
		padding: var(--space-3);
		border: 1px solid var(--edge);
		border-radius: var(--radius-md);
		background: var(--wash);

		& :global(svg) {
			max-inline-size: 100%;
			max-block-size: 140px;
			block-size: auto;
		}
	}

	.drawer-pins {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);

		& code {
			padding: 0.1rem 0.4rem;
			border-radius: 4px;
			background: var(--wash);
			border: 1px solid var(--edge);
			font-size: 0.75rem;
		}
	}

	.drawer-snippet {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: var(--space-2);
		min-inline-size: 0;
	}

	table {
		max-inline-size: 640px;
	}

	.n {
		text-align: end;
		inline-size: 6rem;
	}

	td code {
		font-size: 0.95em;
		color: inherit;
	}
</style>
