<script lang="ts">
	/** What was compared to say an output matches the drawing, and what was not. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PinCheck } from './check.ts';
	const { t } = useLanguage();
	let { check }: { check: PinCheck | undefined } = $props();
</script>

{#if check}
	<span class="check" class:bad={!check.same}>
		{#if !check.same}{t('Connections differ')}
		{:else if check.missing.length}{t('{0} of {1} pins checked, same groups', [
				check.compared,
				check.total
			])}
		{:else}{t('{0} pins checked, same groups', [check.compared])}{/if}
		{#if check.missing.length}
			<span class="missing">
				{t('Not in this file: {0}', [check.missing.slice(0, 4).join(', ')])}{check.missing.length >
				4
					? ' +' + (check.missing.length - 4)
					: ''}
			</span>
		{/if}
	</span>
{/if}

<style>
	.check {
		font-size: var(--text-2xs);
		line-height: 1.3;
		color: var(--ink-mute);
	}
	.missing {
		display: block;
	}
	.bad {
		font-weight: 600;
		color: var(--danger);
	}
</style>
