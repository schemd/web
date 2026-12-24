<script lang="ts">
	/**
	 * Code to read or copy, coloured and numbered. A shell command has no numbers, since it is
	 * copied whole. `CodeEditor` is for text that is edited or whose lines answer to a pointer.
	 */
	import { listingHtml, type SourceLanguage } from '#lib/source-tokens.ts';
	let { text, language, label }: { text: string; language: SourceLanguage; label: string } =
		$props();
</script>

<!-- Long lines scroll, so the listing must be reachable without a pointer. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<!-- eslint-disable svelte/no-at-html-tags -- the text is escaped and the class names are fixed -->
<pre
	class:numbered={language !== 'shell'}
	tabindex="0"
	role="region"
	aria-label={label}
	data-lang={language}><code>{@html listingHtml(text, language)}</code></pre>

<style>
	pre {
		margin: 0;
		padding: var(--listing-pad, 10px 14px);
		background: var(--listing-paper, var(--bg));
		font: 400 0.875rem/1.55 var(--font-mono);
		overflow-x: auto;
		tab-size: 2;
	}
	code {
		padding: 0;
		background: none;
		font: inherit;
		color: inherit;
	}
</style>
