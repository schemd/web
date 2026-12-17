<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { playTick } from '#lib/audio.ts';
	import { ui } from '#lib/ui.svelte.ts';
	import {
		SIMULATION_PROGRESS_EVENT,
		browserSimulationProgressStorage,
		completedLabCount,
		emptySimulationProgress,
		isLabComplete,
		readSimulationProgress,
		type SimulationProgress
	} from '#lib/simulation-progress.ts';
	import 'katex/dist/katex.min.css';
	import CurriculumMap, { type MapLab } from '#lib/components/sims/CurriculumMap.svelte';

	let { data }: PageProps = $props();

	const environments = $derived(data.environments);
	type TierFilter = 'All' | 'Core' | 'Advanced' | 'Frontier';
	const tiers: readonly TierFilter[] = ['All', 'Core', 'Advanced', 'Frontier'];
	let tier = $state<TierFilter>('All');
	const visibleEnvironments = $derived(
		tier === 'All' ? environments : environments.filter((environment) => environment.tier === tier)
	);
	const environmentIds = $derived(environments.map((environment) => environment.id));
	let progress = $state<SimulationProgress>(emptySimulationProgress());
	const completionCount = $derived(completedLabCount(progress, environmentIds));

	function titleFor(id: string): string {
		return environments.find((environment) => environment.id === id)?.title ?? id;
	}

	onMount(() => {
		const storage = browserSimulationProgressStorage();
		progress = readSimulationProgress(storage, data.version);
		const refresh = (event: Event): void => {
			if (event instanceof StorageEvent && event.key && !event.key.endsWith(`:${data.version}`)) {
				return;
			}
			progress = readSimulationProgress(storage, data.version);
		};
		window.addEventListener('storage', refresh);
		window.addEventListener(SIMULATION_PROGRESS_EVENT, refresh);
		return () => {
			window.removeEventListener('storage', refresh);
			window.removeEventListener(SIMULATION_PROGRESS_EVENT, refresh);
		};
	});

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			name: 'schemd simulation laboratory',
			itemListElement: environments.map((environment, index) => ({
				'@type': 'ListItem',
				position: index + 1,
				name: environment.title,
				url: `/simulations/${data.version}/${environment.id}`
			}))
		})
	);

	/* ---------- The map ---------- */
	const mapLabs = $derived<MapLab[]>(
		data.map
			? environments.flatMap((environment) => {
					const node = data.map!.nodes[environment.id];
					return node
						? [
								{
									id: environment.id,
									node,
									index: environment.index,
									title: environment.title,
									tagline: environment.tagline,
									objective: environment.curriculum.objective,
									tier: environment.tier,
									domain: environment.domain,
									href: `/simulations/${data.version}/${environment.id}`,
									done: isLabComplete(progress, environment.id)
								}
							]
						: [];
				})
			: []
	);
	/* Next: the first lab, in curriculum order, not done but whose prerequisites are. */
	const nextLab = $derived(
		[...environments]
			.sort((a, b) => a.curriculum.order - b.curriculum.order)
			.find(
				(environment) =>
					!isLabComplete(progress, environment.id) &&
					environment.curriculum.prerequisites.every((id) => isLabComplete(progress, id))
			)?.id
	);
</script>

<Seo
	title={t('Simulation laboratory · schemd v{0}', [data.version])}
	description={t(
		'{0} interactive circuit laboratories spanning digital logic, analog filters, quantum protocols, power electronics, error correction, and power electronics — each compiled from schemd source and instrumented with fault injection.',
		[environments.length]
	)}
	canonicalPath={`/simulations/${data.latest}`}
	{jsonLd}
/>

<div class="desk">
	<header class="desk-title">
		<h1>{t('Simulation labs')}</h1>
		<a class="btn" href={href(`/simulations/${data.version}/new`)}>
			{t('Describe one of your own')}
		</a>
	</header>
	<section class="progress-panel">
		<div>
			<p class="completion-summary" role="status">
				{completionCount}
				{t('of')}
				{environments.length}
				{t('experiments completed on this device')}
			</p>
			<progress value={completionCount} max={environments.length} aria-label={t('Progress')}
			></progress>
		</div>
		{#if nextLab}<a href={href(`/simulations/${data.version}/${nextLab}`)}>
				{t('Next')} · {t(titleFor(nextLab))} →
			</a>{/if}
	</section>
	{#if data.map}<details class="map">
			<summary>{t('Curriculum map')}</summary><CurriculumMap
				svg={data.map.svg}
				labs={mapLabs}
				next={nextLab}
			/>
		</details>{/if}
	<div class="desk-bar">
		<div class="selector-tabs" role="group" aria-label={t('Filter simulations by complexity tier')}>
			{#each tiers as option}<button
					type="button"
					aria-pressed={tier === option}
					onclick={() => (tier = option)}
				>
					{t(option)}
				</button>{/each}
		</div>
		<span class="desk-count">{visibleEnvironments.length} {t('labs')}</span>
	</div>

	<ul class="lab-list" aria-label={t('Simulation environments')}>
		{#each visibleEnvironments as environment, index (environment.id)}
			<li class="lab-row plate" style={`--i: ${index}`}>
				<span class="lab-index">{environment.index} · {t(environment.domain)}</span>
				<div class="lab-info">
					<a class="lab-titlelink" href={href(`/simulations/${data.version}/${environment.id}`)}>
						<h2>{t(environment.title)}</h2>
					</a>
					<p class="tagline">{t(environment.tagline)}</p>
					<details>
						<summary>{t('Model and prerequisites')}</summary>
						<p class="curriculum-objective">
							<span>{t('Lab')} {t(environment.curriculum.order)} {t('objective:')}</span>
							{t(environment.curriculum.objective)}
						</p>
						<p class="curriculum-prerequisites">
							{#if environment.curriculum.prerequisites.length === 0}
								{t('No prerequisite')}
							{:else}
								{t('Builds on')}
								{environment.curriculum.prerequisites.map((id) => t(titleFor(id))).join(', ')}
							{/if}
						</p>
						<div class="model-line">
							<span class:frontier={environment.tier === 'Frontier'}>{t(environment.tier)}</span>
							<code>{t(environment.model)}</code>
						</div>
						<div class="lab-formula">{@html environment.formulaHtml}</div>
						<div class="lab-meta">
							<ul class="chips">
								{#each environment.inventory as item (item)}
									<li>{t(item)}</li>
								{/each}
							</ul>
							<p class="bounds-inline microlabel">
								{environment.boundaries.map((item) => t(item)).join('; ')}
							</p>
						</div>
					</details>
				</div>
				<div class="lab-action">
					{#if isLabComplete(progress, environment.id)}<span class="completion-state is-complete">
							{t('Completed on this device')}
						</span>{/if}
					<a
						class="btn init"
						href={href(`/simulations/${data.version}/${environment.id}`)}
						onmouseenter={() => ui.audio && playTick(520 + index * 30)}
					>
						<span class="init-label">
							{isLabComplete(progress, environment.id) ? t('Revisit the lab') : t('Open the lab')}
						</span>
					</a>
				</div>
			</li>
		{/each}
	</ul>
</div>

<style>
	.progress-panel,
	.lab-row {
		display: grid;
		align-items: center;
		gap: 20px;
	}
	.progress-panel {
		grid-template-columns: 1fr auto;
		background: var(--terminal);
		color: var(--terminal-ink);
		border: 1px solid var(--line);
		padding: 20px;
		border-radius: var(--radius-md);
	}
	.progress-panel a {
		color: var(--terminal-accent);

		font-weight: 650;
	}
	progress {
		display: block;
		width: 100%;
		accent-color: var(--terminal-accent);
		appearance: none;
		border: none;
		border-radius: 8px;
		overflow: hidden;
		background: color-mix(in srgb, var(--terminal-ink) 30%, transparent);
		height: 10px;
	}
	.completion-summary {
		margin: 0 0 7px;
		font-size: 0.9rem;
	}
	summary {
		color: var(--accent);
		font-weight: 600;
		cursor: pointer;
		min-height: 32px;
	}
	.lab-list,
	.chips {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lab-row {
		grid-template-columns: 15% minmax(0, 1fr) auto;
		padding: 18px 4px;
		border: 0;
		border-bottom: 1px solid var(--line);
		border-radius: 0;
	}
	.lab-index {
		font: 0.8rem var(--font-mono);
		color: var(--ink-mute);
		align-self: start;
		padding-top: 5px;
	}
	.lab-info h2 {
		margin: 0;
	}
	.lab-info p,
	.lab-info summary,
	.lab-action {
		font-size: 0.87rem;
	}
	.lab-info p {
		margin: 5px 0;
		color: var(--ink-mute);
	}
	.lab-info summary {
		padding-block: 4px;
	}
	.lab-formula {
		overflow: auto;
		padding: 12px 0;
	}
	.lab-action {
		display: grid;
		gap: 8px;
		justify-items: end;
	}
	.completion-state {
		color: var(--ok);
	}
	.chips,
	.model-line {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		font-size: 0.83rem;
	}
	@media (max-width: 740px) {
		.lab-row,
		.progress-panel {
			grid-template-columns: minmax(0, 1fr);
			gap: 6px;
		}
		.lab-action {
			display: flex;
			align-items: center;
			flex-wrap: wrap;
		}
	}
	progress::-webkit-progress-bar {
		background: transparent;
	}
	progress::-webkit-progress-value {
		background: var(--terminal-accent);
	}
	progress::-moz-progress-bar {
		background: var(--terminal-accent);
	}
</style>
