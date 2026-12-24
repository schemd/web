<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let { text, disabled = false }: { text: string; disabled?: boolean } = $props();
	let copied = $state('');
	let timer: ReturnType<typeof setTimeout>;
	async function copy(value: string) {
		try {
			await navigator.clipboard.writeText(value);
			copied = value;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = ''), 1800);
		} catch {
			window.prompt(t('Copy this text'), value);
		}
	}
</script>

<button
	class="copy"
	type="button"
	{disabled}
	onclick={() => copy(text)}
	aria-label={copied === text
		? t('Copied')
		: t('Copy {0}', [text.length > 90 ? t('example') : text])}
	title={t('Copy')}
>
	<svg
		width="17"
		height="17"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		aria-hidden="true"
	>
		{#if copied === text}<path d="m4 12 5 5L21 5" />{:else}<rect
				x="8"
				y="8"
				width="13"
				height="13"
				rx="2"
			/><path d="M5 16H3V3h13v2" />{/if}
	</svg>
</button>

<style>
	.copy {
		display: grid;
		place-items: center;
		min-width: 38px;
		min-height: 38px;
		color: inherit;
		border-radius: 6px;
	}
	.copy:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.copy:hover:not(:disabled) {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
</style>
