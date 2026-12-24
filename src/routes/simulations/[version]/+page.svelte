<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { onMount } from 'svelte';
	import { playSuccess } from '#lib/audio.ts';
	import { setAudio, ui } from '#lib/ui.svelte.ts';
	import {
		SIMULATION_PROGRESS_EVENT,
		browserSimulationProgressStorage,
		completedLabCount,
		emptySimulationProgress,
		isLabComplete,
		readSimulationProgress,
		type SimulationProgress
	} from '#lib/simulation-progress.ts';
	import CurriculumMap, { type MapLab } from '#lib/components/sims/CurriculumMap.svelte';

	let { data }: PageProps = $props();

	const environments = $derived(data.environments);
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
									title: environment.title,
									objective: environment.curriculum.objective,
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

	/* ---------- The list ---------- */
	const TRACKS = [
		['Digital', /digital/i],
		['Quantum', /quantum/i],
		['Analog', /./]
	] as const;
	/** A lab belongs to the track its first prerequisite is on. */
	function trackOf(id: string): string {
		const lab = environments.find((environment) => environment.id === id)!;
		const parent = lab.curriculum.prerequisites[0];
		return parent ? trackOf(parent) : TRACKS.find(([, domain]) => domain.test(lab.domain))![0];
	}
	const inOrder = $derived(
		[...environments].sort((a, b) => a.curriculum.order - b.curriculum.order)
	);
	function toggleSound(event: Event & { currentTarget: HTMLInputElement }): void {
		setAudio(event.currentTarget.checked);
		if (event.currentTarget.checked) playSuccess();
	}
</script>

<Seo
	title={t('Labs · schemd {0}', [data.version])}
	description={t(
		'{0} interactive circuit laboratories spanning digital logic, analog filters, quantum protocols, error correction and power electronics. Each one is compiled from schemd source and instrumented with fault injection.',
		[environments.length]
	)}
	canonicalPath={`/simulations/${data.latest}`}
	{jsonLd}
/>

<header class="phead">
	<h1>{t('Labs')}</h1>
	<p class="lead">
		{t('{0} working experiments. Predict, change the circuit, then find the fault.', [
			environments.length
		])}
	</p>
</header>
<div class="bar">
	{#if nextLab}
		<a class="btn primary" href={href(`/simulations/${data.version}/${nextLab}`)}>
			{completionCount
				? t('Continue with {0}', [t(titleFor(nextLab))])
				: t('Start with {0}', [t(titleFor(nextLab))])}
		</a>
	{/if}
	<a class="btn" href={href(`/simulations/${data.version}/new`)}>{t('Build your own lab')}</a>
	<a class="btn" href="#list">{t('See them as a list')}</a>
	<p role="status">
		{completionCount
			? t('{0} of {1} finished on this device.', [completionCount, environments.length])
			: t('None finished on this device yet.')}
	</p>
	<label class="sound">
		<input type="checkbox" checked={ui.audio} onchange={toggleSound} />
		{t('Sounds')}
	</label>
</div>
{#if data.map}<CurriculumMap svg={data.map.svg} labs={mapLabs} next={nextLab} />{/if}

<div id="list" tabindex="-1">
	{#each ['Digital', 'Analog', 'Quantum'] as track (track)}
		<section aria-labelledby={'track-' + track}>
			<h2 id={'track-' + track}>{t(track)}</h2>
			<ul>
				{#each inOrder.filter((lab) => trackOf(lab.id) === track) as lab (lab.id)}
					{@const done = isLabComplete(progress, lab.id)}
					<li>
						<a href={href(`/simulations/${data.version}/${lab.id}`)}>
							<b>{t(lab.title)}</b>
							<span>{t(lab.tagline)}</span>
							<small class:done>
								{#if done}{t('Finished')}
								{:else if lab.curriculum.prerequisites.length}
									{t('After {0}', [
										lab.curriculum.prerequisites.map((id) => t(titleFor(id))).join(', ')
									])}
								{/if}
							</small>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>

<style>
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-block-end: 18px;
	}
	.bar p {
		margin: 0 8px;
	}
	.sound {
		display: flex;
		align-items: center;
		gap: 8px;
		min-block-size: 36px;
		margin-inline-start: auto;
	}
	section {
		display: grid;
		grid-template-columns: minmax(0, 200px) minmax(0, 1fr);
		gap: 8px 32px;
		margin-block-start: 40px;
	}
	#list {
		outline: none;
		scroll-margin-block-start: calc(var(--header-h) + 8px);
	}
	ul {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li a {
		display: grid;
		grid-template-columns: minmax(0, 250px) minmax(0, 1fr) minmax(0, 210px);
		align-items: baseline;
		gap: 2px 24px;
		padding: 12px 16px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);

		&:hover {
			background: var(--control-hover);
			text-decoration: none;
		}
	}
	b {
		font-weight: 600;
	}
	li span,
	small {
		color: var(--ink-mute);
	}
	li a:hover :is(span, small) {
		color: var(--ink);
	}
	small {
		font-size: var(--text-sm);
	}
	small.done {
		color: var(--ok);
		font-weight: 600;
	}
	@media (max-width: 819px) {
		section,
		li a {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
