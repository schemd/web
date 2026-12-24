<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import BarSeries from '#lib/components/charts/BarSeries.svelte';

	let { data }: PageProps = $props();

	let query = $state('');
	const groups = $derived(
		data.coverage.groups
			.map((group) => ({
				...group,
				kinds: group.kinds.filter((item) =>
					(item.kind + ' ' + group.label).toLowerCase().includes(query.trim().toLowerCase())
				)
			}))
			.filter((group) => group.kinds.length)
	);
</script>

<Seo
	title={t('Language coverage · schemd')}
	description={t(
		"Which @schemd/core primitives the documentation exercises, derived from the compiler's own exported vocabulary and every schemd fence in the docs corpus."
	)}
/>

<header class="phead">
	<h1>{t('Language coverage')}</h1>
	<p class="lead">
		{t('{0} of {1} parts appear in the {2} documented examples.', [
			data.coverage.covered,
			data.coverage.total,
			data.coverage.examples
		])}
	</p>
</header>
<label class="finder">
	{t('Find a part')}
	<input type="search" class="field" bind:value={query} />
</label>

<div class="report">
	<div>
		{#each groups as group (group.label)}
			<section id={group.anchor} aria-label={t(group.label)}>
				<h2>{t(group.label)}</h2>
				<ul>
					{#each group.kinds as entry (entry.kind)}
						<li>
							<a
								class="kind"
								class:missing={entry.count === 0}
								href={href(
									`/playground/${data.latest}?code=${entry.code}&w=${entry.width}&h=${entry.height}&t=${entry.kind}`
								)}
								title={t('Open the {0} primitive in the playground', [entry.kind])}
							>
								<span class="kind-name">{entry.kind}</span>
								<span class="kind-count">{entry.count || t('none')}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p>{t('No part has that name.')}</p>
			<button class="btn" onclick={() => (query = '')}>{t('Show all')}</button>
		{/each}
	</div>
	{#if !query}
		<aside aria-label={t('Corpus usage by family')}>
			<h2>{t('Examples by family')}</h2>
			<BarSeries
				items={data.usage}
				summary={t(
					'Documented usages of each component family, across the docs corpus and the canonical catalog.'
				)}
				unit={t('usages')}
			/>
		</aside>
	{/if}
</div>

<style>
	h2 {
		margin: 40px 0 12px;
	}
	h2::first-letter {
		text-transform: uppercase;
	}
	.report {
		margin-block-start: -8px;
		display: grid;
		grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr);
		gap: 48px;
		align-items: start;
	}
	aside {
		position: sticky;
		inset-block-start: calc(var(--header-h) + 12px);
	}
	section {
		scroll-margin-block-start: calc(var(--header-h) + 12px);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
		gap: 2px 28px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.kind {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 5px 0;
		color: var(--ink);
		text-decoration: none;
		overflow-wrap: anywhere;

		&:hover .kind-name {
			text-decoration: underline;
		}
		&.missing .kind-count {
			color: var(--danger);
		}
	}
	.kind-count {
		color: var(--ink-mute);
		font-variant-numeric: tabular-nums;
	}
	@media (max-width: 880px) {
		.report {
			grid-template-columns: minmax(0, 1fr);
			gap: 24px;
		}
		aside {
			position: static;
		}
	}
</style>
