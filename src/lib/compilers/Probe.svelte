<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	import type { Snippet } from 'svelte';
	let {
		svg,
		caption,
		foot,
		active,
		trace,
		empty = 'No drawing'
	}: {
		svg: string;
		caption: string;
		foot?: Snippet;
		active?: readonly string[] | undefined;
		trace?: (line: number | undefined) => void;
		empty?: string;
	} = $props();
	let stage: HTMLDivElement;
	let zoom = $state(false);
	function point(event: PointerEvent | FocusEvent) {
		const item =
			event.target instanceof Element ? event.target.closest('[data-source-line]') : null;
		trace?.(item ? Number(item.getAttribute('data-source-line')) - 1 : undefined);
	}
	$effect(() => {
		void svg;
		const pins = active;
		if (!stage) return;
		for (const node of stage.querySelectorAll<SVGElement>('[data-node-id],[data-wire-source]')) {
			const on = pins?.some(
				(pin) =>
					pin.split('.')[0] === node.dataset.nodeId ||
					pin === node.dataset.wireSource ||
					pin === node.dataset.wireTarget
			);
			node.classList.toggle('dim', !!pins?.length && !on);
			node.classList.toggle('traced', !!on);
		}
	});
</script>

<section class="scope" aria-label="Circuit drawing">
	<div class="info">
		<span>{caption}</span><button aria-pressed={zoom} onclick={() => (zoom = !zoom)}>
			{zoom ? t('Fit') : t('Zoom +')}
		</button>
	</div>
	<div
		class="screen"
		role="group"
		aria-label={caption}
		bind:this={stage}
		onpointerover={point}
		onpointerleave={() => trace?.(undefined)}
		onfocusin={point}
		onfocusout={() => trace?.(undefined)}
		class:zoom
	>
		{#if svg}{@html svg}{:else}<span>{empty}</span>{/if}
	</div>
	{#if foot}<div class="foot">{@render foot()}</div>{/if}
</section>

<style>
	.scope {
		display: flex;
		flex-direction: column;
		min-width: 0;
		background: #152c2b;
		color: #f6f4df;
		--schematic-color-amber: #ffd072;
		--schematic-color-cyan: #62ded5;
		--schematic-color-blue: #9dbdff;
		--schematic-color-emerald: #92e0ac;
		--schematic-color-slate: #ccd9d1;
		--schematic-color-purple: #d3bbfa;
		--schematic-color-rose: #ff9b99;
		--schematic-surface: transparent;
		--schematic-grid: transparent;
		--schematic-vector-fallback: #f6f4df;
		--ink: #f6f4df;
		--ink-mute: #c6d7d1;
		--bg: #152c2b;
	}
	.info,
	.foot {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.5rem;
		flex-wrap: wrap;
		padding: 0.75rem 1rem;
		font: var(--text-xs) var(--font-mono);
	}
	.info {
		color: #d6e2dd;
		border-bottom: 1px solid #ffffff21;
	}
	button,
	.foot :global(button) {
		padding: 0.35rem 0.6rem;
		color: #f7faf5;
		border: 1px solid #ffffff55;
		border-radius: 4px;
		font: 550 0.81rem var(--font-sans);
	}
	button:hover,
	.foot :global(button:hover),
	.foot :global(button[aria-pressed='true']) {
		background: #ffda87;
		color: #172c29;
		border-color: transparent;
	}
	.foot {
		border-top: 1px solid #ffffff21;
	}
	.screen {
		min-height: 16rem;
		display: grid;
		place-items: center;
		position: relative;
		flex: 1;
		overflow: auto;
		min-width: 0;
		padding: 1.2rem;
		background: radial-gradient(#d2ecdb28 0.75px, transparent 1px) center/18px 18px;
	}
	.screen :global(figure.schematic-frame) {
		width: 100%;
		margin: 0;
		padding: 0;
		background: none;
	}
	.screen :global(svg.schematic-svg) {
		display: block;
		color: #f5f1d9;
		width: 100%;
		height: auto;
		max-height: clamp(16rem, 36vh, 26rem);
		background: transparent;
		--schematic-stroke-width: 2;
	}
	.screen :global(figcaption) {
		display: none;
	}
	.screen :global(.dim) {
		opacity: 0.32;
	}
	.screen :global(.traced .schematic-token) {
		--schematic-vector: #ffe192 !important;
		stroke-width: 2.6px;
	}
	.screen :global([data-source-line]:hover .schematic-token) {
		--schematic-vector: white !important;
	}
	.screen.zoom {
		place-items: start;
		max-height: 26rem;
	}
	.screen.zoom :global(figure.schematic-frame) {
		width: 170%;
	}
	.screen.zoom :global(svg.schematic-svg) {
		max-height: none;
	}
</style>
