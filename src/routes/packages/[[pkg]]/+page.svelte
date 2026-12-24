<script lang="ts">
	import type { PageProps } from './$types';
	import Chooser from './Chooser.svelte';
	import Package from './Package.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageEntry } from '#lib/packages/catalog.ts';
	import Command from '../Command.svelte';
	import { installCommand } from '../install.ts';
	const { t } = useLanguage();
	let { data }: PageProps = $props();
	const entry = $derived(packageEntry(data.slug));
</script>

{#if data.call}
	<Seo
		title={t('Packages · schemd')}
		description={t(
			'Eight packages for TypeScript, Rust, LaTeX, SPICE, KiCad, JSON and AI agents. Pick a task to see which one you need.'
		)}
		canonicalPath="/packages"
	/>
	<Chooser {data} />
{:else if entry && data.demo}
	<Seo
		title={entry.name + ' · schemd'}
		description={t(entry.lead)}
		canonicalPath={'/packages/' + entry.slug}
	/>
	{#key entry.slug}<Package {data} {entry} demo={data.demo} />{/key}
{:else if data.found}
	<!-- A package published after this site was built. It has no page of its own yet. -->
	<Seo title={data.found.name + ' · schemd'} description={data.found.description} />
	<header class="phead">
		<h1>{data.found.name}</h1>
		<p class="lead">{data.found.description}</p>
	</header>
	<Command text={installCommand(data.found.slug, data.found.name, undefined, 'npm')} />
	<p><a href={data.found.repoUrl}>{t('Read the package README')}</a></p>
{/if}
