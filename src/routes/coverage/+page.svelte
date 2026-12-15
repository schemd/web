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
	const ratio = $derived(
		data.coverage.total === 0 ? 0 : data.coverage.covered / data.coverage.total
	);
	const percent = $derived(Math.round(ratio * 100));
</script>

<Seo
	title={t('Language coverage · schemd')}
	description={t(
		"Which @schemd/core primitives the documentation exercises, derived from the compiler's own exported vocabulary and every schemd fence in the docs corpus."
	)}
/>

<article class="desk">
	<header class="desk-title">
		<h1>{t('Language coverage')}</h1>
		<input
			type="search"
			class="desk-search"
			placeholder={t('Search primitives')}
			aria-label={t('Search primitives')}
			bind:value={query}
		/>
	</header>
	<div class="summary plate">
		<div class="summary-figures">
			<span class="readout big">{t(data.coverage.covered)} / {t(data.coverage.total)}</span>
			<span class="microlabel">
				{t('Primitives exercised across')}
				{t(data.coverage.examples)}
				{t('examples')}
			</span>
		</div>
		<div class="meter" role="img" aria-label={t('{0}% of primitives covered', [percent])}>
			<span class="meter-fill" style={`transform: scaleX(${ratio})`}></span>
		</div>
		<span class="meter-value readout">{t(percent)}%</span>
	</div>
	<div class="report">
		{#if !query}<section class="usage" aria-label={t('Corpus usage by family')}>
				<h2>{t('Examples by family')}</h2>
				<BarSeries
					items={data.usage}
					summary={t(
						'Documented usages of each component family, across the docs corpus and the canonical catalog.'
					)}
					unit="usages"
				/>
			</section>{/if}
		<div class="groups" class:filtered={query}>
			{#each groups as group (group.label)}
				<section class="group plate" id={group.anchor} aria-label={t(group.label)}>
					<h2>{t(group.label)}</h2>
					<ul class="kinds">
						{#each group.kinds as entry (entry.kind)}
							<li>
								<a
									class="kind"
									class:covered={entry.count > 0}
									href={href(
										`/playground/${data.latest}?code=${entry.code}&w=${entry.width}&h=${entry.height}&t=${entry.kind}`
									)}
									title={t('Open the {0} primitive in the playground', [entry.kind])}
								>
									<code class="kind-name">{entry.kind}</code>
									<span class="kind-count microlabel">
										{entry.count > 0 ? t(`${entry.count}×`) : t('uncovered')}
									</span>
								</a>
							</li>
						{/each}
					</ul>
				</section>
			{:else}<button class="btn" onclick={() => (query = '')}>{t('Reset filters')}</button>{/each}
		</div>
	</div>
</article>

<style>
	.summary,
	.summary-figures,
	.kind {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}
	.summary {
		background: var(--wash);
		padding: 16px;
	}
	.meter {
		height: 7px;
		flex: 1;
		min-width: 65px;
		background: var(--line);
	}
	.meter-fill {
		display: block;
		transform-origin: left;
		width: 100%;
		height: 100%;
		background: var(--accent);
	}
	.report {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
		gap: 24px;
		align-items: start;
	}
	.usage {
		position: sticky;
		top: calc(var(--header-h) + 12px);
		max-height: 75dvh;
		overflow: auto;
	}
	.groups {
		display: grid;
		gap: 14px;
	}
	.filtered {
		grid-column: 1/-1;
	}
	.group {
		padding: 16px;
		scroll-margin-top: calc(var(--header-h) + 12px);
	}
	.group:target {
		border-color: var(--accent);
	}
	.kinds {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(174px, 100%), 1fr));
		list-style: none;
		margin: 0;
		padding: 0;
		gap: 3px 12px;
	}
	.kind {
		padding: 8px;
		justify-content: space-between;
		border-radius: 5px;
		font-size: 0.84rem;
		overflow-wrap: anywhere;
	}
	.kind:hover {
		background: var(--wash);
	}
	@media (max-width: 880px) {
		.report {
			grid-template-columns: minmax(0, 1fr);
		}
		.usage {
			position: static;
			max-height: none;
		}
	}
</style>
