<script lang="ts">
	import { page } from '$app/state';
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Lab from '#lib/labs/ui/Lab.svelte';
	import { MAX_WORKSPACE_URL_CHARACTERS, encodeWorkspaceState } from '#lib/state-uri.ts';
	const { t, href } = useLanguage();

	let { data }: PageProps = $props();
	let board = $state<ReturnType<typeof Lab>>();
	let told = $state('');
	/** The source goes into an address only when the reader presses this button. */
	async function copy(): Promise<void> {
		const address = new URL(page.url.pathname, page.url.origin);
		address.searchParams.set('lab', encodeWorkspaceState(board!.currentSource()));
		if (address.href.length > MAX_WORKSPACE_URL_CHARACTERS) {
			told = t('This circuit is too long for a link. Copy the source itself.');
			return;
		}
		try {
			await navigator.clipboard.writeText(address.href);
			told = t('Link copied. It holds the whole source.');
		} catch {
			told = t('The browser did not allow copying.');
		}
	}
</script>

<Seo
	title={t('Run your own circuit, a schemd lab')}
	description={t(
		'Write a circuit as schemd source and run it in the browser, with its traces, its nets and the equation of every part beside the text.'
	)}
	canonicalPath={`/simulations/${data.latest}/new`}
	stateKeys={['lab']}
/>

<header>
	<h1>{data.lab.title}</h1>
	<p role="status">{told}</p>
	<button type="button" class="btn" onclick={copy}>{t('Copy a link to this circuit')}</button>
	{#if data.lab.linked}
		<a href={href(`/simulations/${data.version}/new`)}>{t('Run your own circuit')}</a>
	{/if}
	<a href={href(`/simulations/${data.version}`)}>{t('All labs')}</a>
</header>
{#key data.lab}<Lab bind:this={board} page={data.lab} />{/key}
{#each data.lab.limits as limit, index (index)}<p class="limit">{limit}</p>{/each}

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 18px;
		margin-block-end: 10px;
	}
	h1 {
		font-size: 1.5rem;
		line-height: 1.2;
	}
	header p {
		margin: 0 0 0 auto;
	}
	.limit {
		max-inline-size: 68ch;
		margin-block: 20px 0;
	}
</style>
