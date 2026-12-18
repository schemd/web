<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { CompileRequest } from '#lib/compile-client.ts';
	const { t } = useLanguage();
	let {
		request,
		tex,
		disabled = false
	}: { request: CompileRequest; tex?: string; disabled?: boolean } = $props();
	let Proof = $state<typeof import('./DrawingProof.svelte').default>();
	let error = $state(false);
	async function open() {
		error = false;
		try {
			Proof = (await import('./DrawingProof.svelte')).default;
		} catch {
			error = true;
		}
	}
</script>

<button class="launch" type="button" {disabled} onclick={open}>
	<svg
		width="16"
		height="16"
		viewBox="0 0 20 20"
		stroke="currentColor"
		fill="none"
		stroke-width="1.5"
		aria-hidden="true"
	>
		<rect x="2" y="3" width="16" height="14" rx="1.5" /><path d="M10 3v14M4 10h4m4 0h4" />
	</svg>
	{tex ? t('Compare drawings') : t('Publication preview')}
</button>
{#if Proof}
	<Proof {request} {tex} close={() => (Proof = undefined)} />
{:else if error}<span role="alert">{t('Preview unavailable')}</span>{/if}

<style>
	.launch {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.38rem;
		padding: 0.36rem 0.6rem;
		font: 600 0.79rem/1.25 var(--font-sans, sans-serif);
		border: 1px solid var(--line-strong);
		color: var(--ink);
		background: var(--bg);
		border-radius: var(--radius-sm);
		cursor: pointer;
	}
	.launch:hover {
		border-color: var(--accent);
		color: var(--accent);
	}
	.launch:disabled {
		opacity: 0.5;
		cursor: default;
	}
</style>
