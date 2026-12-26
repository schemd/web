<script lang="ts">
	/** One guide to `@schemd/core`. */
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Reader from '../../Reader.svelte';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	const path = $derived(`/docs/${data.version}/${data.meta.slug}`);
	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'TechArticle',
			headline: `${data.meta.title}, schemd v${data.version}`,
			description: data.meta.summary,
			version: data.version,
			inLanguage: data.contentLocale,
			url: `${page.url.origin}${href(path)}`,
			author: { '@type': 'Person', name: 'John Owolabi Idogun' },
			about: { '@type': 'SoftwareApplication', name: '@schemd/core' }
		})
	);
</script>

<Seo
	title={data.meta.slug === 'overview'
		? t('Circuit diagrams with @schemd/core · v{0} documentation', [data.version])
		: t('{0} · schemd v{1} docs', [data.meta.title, data.version])}
	description={t(data.meta.summary)}
	canonicalPath={path}
	noindex={data.line !== data.newest}
	type="article"
	{jsonLd}
/>

<Reader {data}>
	{#snippet foot()}
		{#if data.line === data.newest}
			<p>
				<a href={href('/packages/core')}>@schemd/core</a> ·
				<a href={href('/guides')}>{t('Circuit guides')}</a>
			</p>
		{/if}
	{/snippet}
</Reader>
