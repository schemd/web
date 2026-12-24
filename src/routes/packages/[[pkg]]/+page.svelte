<script lang="ts">
	import type { PageProps } from './$types';
	import Chooser from './Chooser.svelte';
	import Package from './Package.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageEntry } from '#lib/packages/catalog.ts';
	import Command from '../Command.svelte';
	import { installCommand } from '../install.ts';
	import { page } from '$app/state';
	import { packageHref } from '#lib/package-href.ts';
	const { t, href, locale } = useLanguage();
	let { data }: PageProps = $props();
	const entry = $derived(packageEntry(data.slug));
</script>

{#if data.call}
	<Seo
		title={t('Circuit diagram packages for TypeScript and Rust · schemd')}
		description={t(
			'Eight packages for TypeScript, Rust, LaTeX, SPICE, KiCad, JSON and AI agents. Pick a task to see which one you need.'
		)}
		canonicalPath="/packages"
	/>
	<Chooser {data} />
{:else if entry && data.demo}
	<Seo
		title={entry.name + ' · ' + t(entry.subject) + ' | schemd'}
		description={entry.slug === 'core'
			? t(
					'Compile electrical, digital and quantum circuit diagrams to SVG with @schemd/core. Install the TypeScript package, try the API and inspect the netlist.'
				)
			: t(entry.lead)}
		canonicalPath={packageHref(entry.slug)}
		jsonLd={JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'SoftwareSourceCode',
			name: entry.name,
			description: t(entry.lead),
			url: page.url.origin + href(packageHref(entry.slug)),
			inLanguage: locale(),
			programmingLanguage: entry.registry === 'npm' ? 'TypeScript' : 'Rust',
			codeRepository: data.links.repo,
			sameAs: data.links.registry,
			version: data.ecosystemPackages.find((item) => item.slug === entry.slug && item.published)
				?.latest,
			license: 'https://spdx.org/licenses/MIT.html',
			isPartOf: { '@type': 'WebSite', name: 'schemd', url: page.url.origin + href('/') }
		})}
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
