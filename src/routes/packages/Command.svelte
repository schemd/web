<script lang="ts">
	/** One command or short listing with a Copy button that keeps its place. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { SourceLanguage } from '#lib/source-tokens.ts';
	import Listing from '#lib/components/Listing.svelte';
	import CopyButton from './CopyButton.svelte';
	import { MANAGERS, type Manager } from './install.ts';
	const { t } = useLanguage();
	let {
		text,
		language = 'shell',
		label,
		manager = $bindable()
	}: {
		text: string;
		language?: SourceLanguage;
		label?: string;
		/** Bind it to let the reader choose a package manager. */
		manager?: Manager;
	} = $props();
</script>

<div class="command">
	<div class="listing">
		<Listing
			{text}
			{language}
			label={label ?? (language === 'shell' ? t('Command') : t('Example'))}
		/>
	</div>
	<div class="tools">
		{#if manager}
			<select class="field" aria-label={t('Package manager')} bind:value={manager}>
				{#each Object.keys(MANAGERS) as key (key)}<option>{key}</option>{/each}
			</select>
		{/if}
		<CopyButton {text} />
	</div>
</div>

<style>
	.command {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 6px 6px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
	}
	.listing {
		flex: 1;
		min-inline-size: 0;
		--listing-pad: 7px 0;
		--listing-paper: none;
	}
	.tools {
		display: flex;
		gap: 4px;
	}
	select {
		min-block-size: 32px;
		padding-block: 0;
		font-size: var(--text-sm);
	}
</style>
