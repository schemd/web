<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let { text, label = 'Copy' }: { text: string | (() => Promise<string>); label?: string } =
		$props();
	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout>;
	async function copy() {
		const value = typeof text === 'string' ? text : await text();
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			clearTimeout(timer);
			timer = setTimeout(() => (copied = false), 1_800);
		} catch {
			window.prompt(t('Copy this text'), value);
		}
	}
</script>

<!-- Both labels hold the space, so nothing beside the button moves. -->
<button type="button" class="btn" onclick={copy}>
	<span class:off={copied}>{t(label)}</span>
	<span class:off={!copied} role="status">{copied ? t('Copied') : ''}</span>
</button>

<style>
	button {
		display: inline-grid;
		min-block-size: 32px;
		padding: 0.2rem 0.7rem;
		font-size: var(--text-sm);
	}
	span {
		grid-area: 1 / 1;
	}
	.off {
		visibility: hidden;
	}
</style>
