<script lang="ts">
	/** One guide to a package other than `@schemd/core`. */
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Project from '../../../Project.svelte';
	import Reader from '../../../Reader.svelte';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	const path = $derived(`/docs/${data.line}/${data.meta.slug}`);
	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'TechArticle',
			headline: `${data.meta.title}, ${data.name} ${data.version}`,
			description: data.meta.summary,
			version: data.version,
			inLanguage: data.contentLocale,
			url: `${page.url.origin}${href(path)}`,
			author: { '@type': 'Person', name: 'John Owolabi Idogun' },
			about: { '@type': 'SoftwareApplication', name: data.name }
		})
	);
</script>

{#snippet project()}
	{#key path}
		<Project
			data={data.project!}
			{path}
			first={data.slug !== 'core-rs'
				? Object.keys(data.project!.files)[0]!
				: data.meta.slug === 'builder'
					? 'examples/builder.rs'
					: 'diagram.schemd'}
		/>
	{/key}
{/snippet}

<Seo
	title={`${data.meta.title} · ${data.name} ${data.version}`}
	description={data.meta.summary}
	canonicalPath={path}
	noindex={data.line !== data.newest}
	type="article"
	{jsonLd}
/>

<Reader {data} after={data.project && project}>
	{#snippet foot()}
		<p>
			<a href={href(packageHref(data.slug))}>{data.name}</a> ·
			<a href={href(packageHref(data.slug) + '#pkg-api')}>{t('API reference')}</a>
		</p>
	{/snippet}
</Reader>
