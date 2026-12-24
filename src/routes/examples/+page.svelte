<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import DiagramGallery from '#lib/components/DiagramGallery.svelte';
	let { data }: PageProps = $props();
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	const jsonLd = JSON.stringify({
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		name: 'schemd example gallery',
		description: 'Compiled schematic and UML examples, each openable in the playground.'
	});
</script>

<Seo
	title={t('Circuit diagram examples · schemd')}
	description={t(
		'Every schemd documentation example compiled to accessible SVG and ready to open in the playground: circuits, logic, quantum and UML.'
	)}
	{jsonLd}
/>
<DiagramGallery
	title={t('Examples')}
	lead={t('{0} circuits. Open any of them in the playground.', [data.items.length])}
	items={data.items}
/>
