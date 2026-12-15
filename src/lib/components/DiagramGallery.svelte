<script lang="ts">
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
		search: string;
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
					[t(item.title), t(item.group), item.search].join(' ').toLowerCase().includes(needle))
		)
	);
</script>

<article class="desk">
	<header class="desk-title">
		<div class="heading">
			<h1>{title}</h1>
			<span class="desk-count" aria-live="polite">{visible.length}</span>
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
		{#each visible as item (item.id)}
			<article class="sample" class:example={!!item.doc}>
				<div class="drawing dot-paper">
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output from repository examples -->
					{@html item.svg}
				</div>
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
		{:else}<button
				class="btn"
				onclick={() => {
					query = '';
					group = '';
				}}
			>
				{t('Reset filters')}
			</button>{/each}
	</div>
</article>

<style>
	.catalogue {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 18px;
	}
	.filters,
	.caption > span,
	p {
		font-size: 0.84rem;
		color: var(--ink-mute);
	}
	.heading {
		display: flex;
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
		border: 1px solid var(--line);
		border-radius: 10px;
		overflow: hidden;
		content-visibility: auto;
		contain-intrinsic-size: auto 330px;
	}
	.sample:is(:hover, :focus-within) {
		border-color: var(--accent);
	}
	.drawing {
		height: 188px;
		display: grid;
		place-items: center;
		border-bottom: 1px solid var(--line);
		padding: 10px;
	}
	.drawing :global(svg) {
		stroke-width: 1.8;
		width: 100%;
		height: 164px;
		max-width: 100%;
	}
	.caption {
		display: flex;
		flex: 1;
		flex-direction: column;
		align-items: flex-start;
		padding: 16px;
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
			padding: 12px;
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
</style>
