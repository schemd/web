<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Lab from '#lib/labs/ui/Lab.svelte';
	import { MAX_WORKSPACE_URL_CHARACTERS, encodeWorkspaceState } from '#lib/state-uri.ts';
	import 'katex/dist/katex.min.css';
	const { t, href, locale } = useLanguage();

	let { data }: PageProps = $props();
	const { lab, labs, version } = $derived(data);
	let bench = $state<ReturnType<typeof Lab>>();
	/** The playground gets what the editor holds now, unless it is too long for an address. */
	const playground = $derived.by(() => {
		const raw = bench?.currentSource() ?? lab.source;
		if ((raw.length * 4) / 3 > MAX_WORKSPACE_URL_CHARACTERS - 200) return undefined;
		const code = encodeWorkspaceState(raw);
		return code.length < MAX_WORKSPACE_URL_CHARACTERS - 200
			? href(`/playground/${version}?code=${code}`)
			: undefined;
	});
	const here = $derived(labs.findIndex((item) => item.id === lab.id));
	const previous = $derived(labs[here - 1]);
	const next = $derived(labs[here + 1]);
	const before = $derived(labs.filter((item) => labs[here]!.after.includes(item.id)));
	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'LearningResource',
			name: lab.title,
			learningResourceType: 'Laboratory',
			inLanguage: locale(),
			description: labs[here]!.summary
		})
	);
</script>

<Seo
	title={t('{0}, a schemd lab', [lab.title])}
	description={lab.question + ' ' + labs[here]!.summary}
	canonicalPath={`/simulations/${data.latest}/${lab.id}`}
	type="article"
	{jsonLd}
/>

<header>
	<h1>{lab.title}</h1>
	<p>{lab.question}</p>
	<nav aria-label={t('This lab')}>
		<!-- Nothing is fetched before the click, because the address holds the reader's source. -->
		{#if playground}
			<a href={playground} data-sveltekit-preload-data="off">
				{t('Open the source in the playground')}
			</a>
		{:else}
			<span>{t('This source is too long for a link to the playground.')}</span>
		{/if}
		<a href={href(`/simulations/${version}`)}>{t('All labs')}</a>
	</nav>
</header>
{#key lab}<Lab bind:this={bench} page={lab} />{/key}
<div class="after">
	<section>
		<h2>{t('What this model leaves out')}</h2>
		{#each lab.limits as limit, index (index)}<p>{limit}</p>{/each}
	</section>
	<nav aria-label={t('Other labs')}>
		{#each [[t('Before this lab'), before], [t('Previous lab'), previous ? [previous] : []], [t('Next lab'), next ? [next] : []]] as const as [name, list] (name)}
			{#if list.length}
				<p>
					<span>{name}</span>
					{#each list as item (item.id)}
						<a href={href(`/simulations/${version}/${item.id}`)}>{item.title}</a>
					{/each}
				</p>
			{/if}
		{/each}
	</nav>
</div>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px 18px;
		margin-block-end: 10px;
	}
	h1 {
		font-size: 1.5rem;
		line-height: 1.2;
	}
	header p {
		margin: 0;
		font-size: 1.0625rem;
		color: var(--ink-mute);
	}
	header nav {
		display: flex;
		gap: 18px;
		margin-inline-start: auto;
	}
	.after {
		display: grid;
		grid-template-columns: minmax(0, 68ch) minmax(0, 24rem);
		justify-content: space-between;
		gap: 24px 48px;
		margin-block-start: 28px;
	}
	h2 {
		margin-block-end: 6px;
		font-size: 1.125rem;
	}
	section p {
		margin: 0 0 8px;
	}
	.after nav p {
		display: grid;
		grid-template-columns: 9rem minmax(0, 1fr);
		margin: 0 0 6px;
	}
	.after nav a {
		grid-column: 2;
	}
	.after nav span {
		color: var(--ink-mute);
	}
	@media (max-width: 860px) {
		.after {
			grid-template-columns: minmax(0, 1fr);
		}
		header nav {
			margin: 0;
		}
	}
</style>
