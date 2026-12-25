<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	import { netStyle, type TracedNet } from './nets.ts';
	const { t } = useLanguage();

	/** One terminal per net. Every path starts here, and choosing one follows that net. */
	let {
		nets,
		followed = '',
		values,
		hovered = $bindable(''),
		onfollow
	}: {
		nets: readonly TracedNet[];
		followed?: string;
		/** What each net carries now, by key. It takes the place of the pin count. */
		values?: ReadonlyMap<string, string>;
		hovered?: string;
		onfollow: (key: string) => void;
	} = $props();
</script>

<div
	class="strip"
	class:many={nets.length > 9 && !values}
	class:live={values}
	role="group"
	aria-label={t('Nets')}
	data-strip
>
	{#each nets as net (net.key)}
		<button
			type="button"
			class="terminal"
			data-net={net.key}
			data-stripe={net.stripe % 4}
			style={netStyle(net)}
			title={net.pins.join(', ')}
			aria-pressed={net.key === followed}
			class:on={net.key === hovered}
			onpointerenter={() => (hovered = net.key)}
			onpointerleave={() => (hovered = '')}
			onclick={() => onfollow(net.key === followed ? '' : net.key)}
		>
			<b>{net.name}</b>
			<span>{values ? values.get(net.key) : t('{0} pins', [net.pins.length])}</span>
		</button>
	{/each}
</div>

<style>
	.strip {
		display: flex;
		flex-direction: column;
		gap: 3px;
		max-block-size: 100%;
		overflow-y: auto;
		scrollbar-width: none;
		border-radius: 5px;
	}
	.terminal {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		column-gap: 7px;
		align-items: center;
		flex: none;
		min-block-size: 36px;
		padding: 4px 7px;
		border-radius: 4px;
		background: var(--bg-panel);
		text-align: start;
		line-height: 1.15;
	}
	.terminal::before {
		content: '';
		inline-size: 9px;
		block-size: 9px;
		border-radius: 50%;
		background: var(--net);
	}
	.terminal[data-stripe='1']::before {
		border-radius: 0;
	}
	.terminal[data-stripe='2']::before {
		border-radius: 0;
		rotate: 45deg;
	}
	.terminal[data-stripe='3']::before {
		block-size: 4px;
		border-radius: 0;
	}
	b {
		font: 600 0.8125rem/1.15 var(--font-mono);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	span {
		grid-column: 2;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.terminal:hover,
	.terminal.on {
		background: var(--line);
	}
	.terminal:hover span,
	.terminal.on span {
		color: var(--ink);
	}
	.terminal[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.terminal[aria-pressed='true']::before {
		outline: 2px solid var(--accent-ink);
	}
	.terminal[aria-pressed='true'] span {
		color: inherit;
	}
	.live .terminal {
		min-block-size: 30px;
		padding-block: 2px;
	}
	.live span {
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.many .terminal {
		min-block-size: 26px;
	}
	.many span {
		display: none;
	}
</style>
