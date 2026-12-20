<script lang="ts">
	import Guide from '#lib/compilers/Guide.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
</script>

<Guide {data} />
