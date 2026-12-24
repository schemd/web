<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import LabMap from '#lib/labs/ui/LabMap.svelte';
	import { LabMemory } from '#lib/labs/memory.svelte.ts';
	const { t, href } = useLanguage();

	let { data }: PageProps = $props();
	const { labs, version } = $derived(data);
	let memory = $state.raw<LabMemory>();
	let mapped = $state(false);
	onMount(() => {
		memory = new LabMemory();
		return memory.listen();
	});
	/** Finished means that every step was read and at least one fault was found. */
	const finished = (id: string): boolean => {
		const saved = memory?.of(id);
		const lab = labs.find((item) => item.id === id)!;
		return Boolean(saved && saved.steps.length >= lab.steps && saved.found.length);
	};
	const done = $derived(labs.filter((lab) => finished(lab.id)).length);
	const next = $derived(
		labs.find((lab) => !finished(lab.id) && lab.after.every((id) => finished(id)))
	);
	const titleOf = (id: string) => labs.find((lab) => lab.id === id)!.title;
	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			name: t('Labs'),
			itemListElement: labs.map((lab, index) => ({
				'@type': 'ListItem',
				position: index + 1,
				name: lab.title,
				url: `/simulations/${version}/${lab.id}`
			}))
		})
	);
</script>

<Seo
	title={t('Labs · schemd {0}', [version])}
	description={t(
		'{0} circuits to run, change and repair, from an RC filter to quantum error correction. The source, the nets and the equations of each one are always in view.',
		[labs.length]
	)}
	canonicalPath={`/simulations/${data.latest}`}
	{jsonLd}
/>

<header class="phead">
	<h1>{t('Labs')}</h1>
	<p class="lead">
		{t(
			'{0} circuits that run from their own source. Change a line and the voltages, bits or states change with it.',
			[labs.length]
		)}
	</p>
</header>
<div class="bar">
	{#if next}
		<a class="btn primary" href={href(`/simulations/${version}/${next.id}`)}>
			{done ? t('Continue with {0}', [next.title]) : t('Start with {0}', [next.title])}
		</a>
	{/if}
	<a class="btn" href={href(`/simulations/${version}/new`)}>{t('Run your own circuit')}</a>
	{#if done}
		<p role="status">{t('{0} of {1} finished in this browser.', [done, labs.length])}</p>
	{/if}
</div>
{#if data.map}
	<!-- A phone has no room for the map beside the list, so the list comes first there. -->
	<button
		type="button"
		class="btn show-map"
		aria-expanded={mapped}
		aria-controls="map"
		onclick={() => (mapped = !mapped)}
	>
		{mapped ? t('Hide the map') : t('Show the map of all labs')}
	</button>
	<div id="map" class:mapped>
		<LabMap
			svg={data.map.svg}
			next={next?.id}
			labs={labs.map((lab) => ({
				id: lab.id,
				node: data.map!.nodes[lab.id]!,
				title: lab.title,
				question: lab.question,
				href: `/simulations/${version}/${lab.id}`,
				done: finished(lab.id)
			}))}
		/>
	</div>
{/if}

<div id="list" tabindex="-1">
	{#each ['Digital', 'Analogue', 'Quantum'] as const as track (track)}
		<section aria-labelledby={'track-' + track}>
			<h2 id={'track-' + track}>{t(track)}</h2>
			<ul>
				{#each labs.filter((lab) => lab.track === track) as lab (lab.id)}
					<li>
						<a href={href(`/simulations/${version}/${lab.id}`)}>
							<b>{lab.title}</b>
							<span>{lab.question}</span>
							<small class:done={finished(lab.id)}>
								{#if finished(lab.id)}{t('Finished')}
								{:else}
									{lab.track === 'Quantum'
										? t('{0} parts, {1} qubits', [lab.parts, lab.nets])
										: t('{0} parts, {1} nets', [lab.parts, lab.nets])}{#if lab.after.length}<br
										/>{t('After {0}', [lab.after.map(titleOf).join(', ')])}{/if}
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
	small {
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	li a:hover small {
		color: var(--ink);
	}
	small.done {
		color: var(--ok);
		font-weight: 600;
	}
	.show-map {
		display: none;
	}
	@media (max-width: 819px) {
		.show-map {
			display: inline-flex;
		}
		#map:not(.mapped) {
			display: none;
		}
		#map {
			margin-block-start: 12px;
		}
		section,
		li a {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
