<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { setContext, type Component } from 'svelte';
	import SimulationPedagogy from '#lib/components/SimulationPedagogy.svelte';
	import SimulationTimeline from '#lib/components/sims/SimulationTimeline.svelte';
	import DeclarativeLab from '#lib/components/sims/DeclarativeLab.svelte';
	import { provideSimulationTimelineModel } from '#lib/components/sims/simulation-timeline.svelte.ts';
	import 'katex/dist/katex.min.css';
	import { SIMULATION_MATH_CONTEXT, type SimulationMathContext } from '#lib/simulation-math.ts';

	let { data }: PageProps = $props();
	setContext<SimulationMathContext>(SIMULATION_MATH_CONTEXT, () => data.math);
	const timelineModel = provideSimulationTimelineModel();

	// Each lab has one lazy entry, either a component or a manifest.
	type SimulationComponent = Component<{ svg: string }>;
	type SimulationModule = { default: SimulationComponent };
	const COMPONENT_LOADERS: Readonly<Record<string, () => Promise<SimulationModule>>> = {
		adder: () => import('#lib/components/sims/AdderSim.svelte'),
		rc: () => import('#lib/components/sims/RcSim.svelte'),
		bell: () => import('#lib/components/sims/BellSim.svelte'),
		timer: () => import('#lib/components/sims/TimerSim.svelte'),
		teleport: () => import('#lib/components/sims/TeleportSim.svelte'),
		buck: () => import('#lib/components/sims/BuckSim.svelte'),
		statechart: () => import('#lib/components/sims/StatechartSim.svelte'),
		qec: () => import('#lib/components/sims/QecSim.svelte'),
		wien: () => import('#lib/components/sims/WienSim.svelte'),
		grover: () => import('#lib/components/sims/GroverSim.svelte'),
		tdr: () => import('#lib/components/sims/TdrSim.svelte'),
		pll: () => import('#lib/components/sims/PllSim.svelte'),
		classd: () => import('#lib/components/sims/ClassDSim.svelte'),
		pid: () => import('#lib/components/sims/PidSim.svelte'),
		sigmadelta: () => import('#lib/components/sims/SigmaDeltaSim.svelte'),
		uart: () => import('#lib/components/sims/UartSim.svelte'),
		kickback: () => import('#lib/components/sims/KickbackSim.svelte')
	};
	const loadedComponents = Object.create(null) as Record<
		string,
		Promise<SimulationComponent> | undefined
	>;

	function loadComponent(id: string): Promise<SimulationComponent> {
		const cached = loadedComponents[id];
		if (cached) return cached;
		const loader = COMPONENT_LOADERS[id];
		const pending = loader
			? loader().then((module) => module.default)
			: Promise.reject(new Error(`No simulation component registered for ${id}.`));
		loadedComponents[id] = pending;
		return pending;
	}

	const sim = $derived(data.simulation);
	const timeline = $derived(data.timeline);
	let simulationHost = $state<HTMLElement | undefined>();
	let interactionHost = $state<HTMLElement | undefined>();

	/* Cyclic prev/next across the environment registry. */
	const here = $derived(data.environments.findIndex((environment) => environment.id === sim.id));
	const count = $derived(data.environments.length);
	const previous = $derived(data.environments[(here - 1 + count) % count]!);
	const next = $derived(data.environments[(here + 1) % count]!);
	const prerequisites = $derived(
		sim.curriculum.prerequisites.flatMap((id) => {
			const prerequisite = data.environments.find((environment) => environment.id === id);
			return prerequisite ? [{ id: prerequisite.id, title: prerequisite.title }] : [];
		})
	);
	const curriculumNext = $derived(
		data.environments.find(
			(environment) => environment.curriculum.order === sim.curriculum.order + 1
		)
	);

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'TechArticle',
			headline: t('{0} · schemd simulation lab', [t(sim.title)]),
			inLanguage: locale(),
			about: t(sim.domain),
			description: t(sim.summary)
		})
	);
</script>

<Seo
	title={t('{0} · schemd simulation lab', [t(sim.title)])}
	description={t(sim.summary)}
	canonicalPath={`/simulations/${data.latest}/${sim.id}`}
	type="article"
	{jsonLd}
/>

<div class="lab-page">
	<header class="phead">
		<h1>{t(sim.title)}</h1>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- maths rendered on the server -->
		<p class="lead">{@html sim.summaryHtml}</p>
		<p class="actions">
			<a class="btn" href="#notebook">{t('Predict first')}</a>
			<a class="btn" href={href(`/simulations/${data.version}`)}>{t('All labs')}</a>
		</p>
	</header>

	<div id="live-laboratory" class="laboratory-interaction" bind:this={interactionHost}>
		<div class="simulation-host" bind:this={simulationHost}>
			{#key sim.id}
				{#if sim.id === 'lfsr'}
					{@const { lfsrLab } = await import('#lib/labs/lfsr.ts')}
					<DeclarativeLab manifest={lfsrLab} svg={sim.svg} />
				{:else}
					{@const SimComponent = await loadComponent(sim.id)}
					<SimComponent svg={sim.svg} />
				{/if}
			{/key}
		</div>
		<SimulationTimeline
			simulationId={sim.id}
			stages={timeline}
			host={simulationHost}
			model={timelineModel}
		/>
	</div>

	<section class="notebook" id="notebook" aria-labelledby="notebook-title">
		<h2 id="notebook-title">{t('Notebook')}</h2>
		<p>
			{t(sim.components)}
			{t('parts and')}
			{t(sim.connections)}
			{t('wires, modelled as')}
			{@html sim.modelHtml}
		</p>
		<div class="notebook-grid">
			<SimulationPedagogy
				id={sim.id}
				title={t(sim.title)}
				version={data.version}
				fault={sim.fault}
				pedagogy={sim.pedagogy}
				curriculum={sim.curriculum}
				{prerequisites}
				next={curriculumNext}
				host={interactionHost}
				total={count}
			/>
			<div class="lab-model">
				<div class="model-card">
					<h3>{t('Governing model')}</h3>
					<!-- Keyboard focus exposes horizontally overflowing equations to Safari users. -->
					<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
					<div class="lab-formula" role="region" aria-label={t('Governing model')} tabindex="0">
						{@html sim.formulaHtml}
					</div>
				</div>
				<div class="spec-group">
					<h3>{t('Parts')}</h3>
					<ul class="chips">
						{#each sim.inventoryHtml as item, index (sim.inventory[index])}
							<li>{@html item}</li>
						{/each}
					</ul>
				</div>
				<div class="spec-group">
					<h3>{t('Limits of the model')}</h3>
					<ul class="bounds">
						{#each sim.boundariesHtml as bound, index (sim.boundaries[index])}
							<li>{@html bound}</li>
						{/each}
					</ul>
				</div>
				<div class="spec-group">
					<h3>{t('Diagnosis challenge')}</h3>
					<span class="fault-note">
						{t('The fault is hidden. Work it out from the changed outputs first.')}
					</span>
				</div>
			</div>
		</div>
	</section>

	<nav class="pager" aria-label={t('Neighbouring labs')}>
		<a class="btn" rel="prev" href={href(`/simulations/${data.version}/${previous.id}`)}>
			{t(previous.title)}
		</a>
		<a class="btn" rel="next" href={href(`/simulations/${data.version}/${next.id}`)}>
			{t(next.title)}
		</a>
	</nav>
</div>

<style>
	.lab-page {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
	}
	.actions {
		display: flex;
		gap: 8px;
		margin-block-start: 14px;
	}
	.phead {
		margin-block-end: 8px;
	}
	.lead {
		max-inline-size: 90ch;
	}
	.simulation-host {
		min-inline-size: 0;
	}
	.laboratory-interaction {
		display: grid;
		gap: 8px;
		min-inline-size: 0;
		scroll-margin-block-start: calc(var(--header-h) + 12px);
	}
	.notebook {
		margin-block-start: 36px;
		scroll-margin-block-start: calc(var(--header-h) + 12px);

		& > p {
			margin: 4px 0 18px;
			color: var(--ink-mute);
		}
	}
	.notebook-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 32px;
	}
	@media (min-width: 1100px) {
		.notebook-grid {
			grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
			align-items: start;
		}
	}
	.lab-model {
		display: grid;
		gap: 20px;
		min-inline-size: 0;
	}
	h3 {
		margin: 0;
		font-size: 1rem;
	}
	.model-card {
		padding: 14px;
		border-radius: var(--radius-md);
		background: var(--bg-panel);
	}
	.lab-formula {
		overflow-x: auto;
		padding-block: 8px;
	}
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 18px;
		margin: 6px 0 0;
		padding: 0;
		list-style: none;
	}
	.bounds {
		display: grid;
	}
	.fault-note {
		color: var(--ink-mute);
	}
</style>
