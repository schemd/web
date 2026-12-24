<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	let {
		title,
		lead,
		open,
		children
	}: { title: string; lead: string; open?: string; children: Snippet } = $props();
</script>

<article>
	<header>
		<h2>{t(title)}</h2>
		{#if open}<a class="btn" href={href(open)}>{t('Open in the playground')}</a>{/if}
		<p>{t(lead)}</p>
	</header>
	{@render children()}
</article>

<style>
	article {
		margin-block-start: 76px;
	}
	header {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 6px 24px;
		align-items: end;
		margin-block-end: 16px;
	}
	h2 {
		font-size: clamp(1.5625rem, 2.8vw, 2.125rem);
	}
	p {
		grid-column: 1;
		max-inline-size: 68ch;
		margin: 0;
		color: var(--ink-mute);
	}
	@media (max-width: 819px) {
		article {
			margin-block-start: 56px;
		}
		header {
			grid-template-columns: minmax(0, 1fr);
		}
		.btn {
			order: 3;
			justify-self: start;
		}
	}
</style>
