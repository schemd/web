<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import DiagramGallery from '#lib/components/DiagramGallery.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let { data }: PageProps = $props();
</script>

<Seo
	title="Circuit diagram templates · schemd"
	description="Editable electrical, digital, quantum and UML diagrams. Choose a template and edit its source in the schemd playground."
	canonicalPath="/templates"
/>
<DiagramGallery
	title={t('Starter templates')}
	lead={t('Editable starting points. Each one opens in the playground.')}
	items={data.templates}
/>
