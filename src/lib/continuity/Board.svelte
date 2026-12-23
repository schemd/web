<script lang="ts">
	/**
	 * The playground's geometry: source, nets and drawing side by side, with
	 * outputs folded underneath. It knows nothing about schematics; the page
	 * supplies each pane.
	 *
	 * The drawing takes whatever is left, so it is the pane that grows. A phone
	 * shows one pane at a time instead of stacking them.
	 */
	import { onMount, type Snippet } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { CableMode } from './cables.ts';
	const { t } = useLanguage();

	export type PhonePane = 'drawing' | 'source' | 'outputs' | 'inspect';
	const PANES: readonly { id: PhonePane; label: string }[] = [
		{ id: 'drawing', label: 'Drawing' },
		{ id: 'source', label: 'Source' },
		{ id: 'outputs', label: 'Outputs' },
		{ id: 'inspect', label: 'Inspect' }
	];

	let {
		sourcePane,
		strip,
		drawing,
		panel,
		outputs,
		cables,
		status,
		mode,
		pane = $bindable('drawing'),
		outputsOpen = $bindable(false),
		maximized = false,
		root = $bindable()
	}: {
		sourcePane: Snippet;
		strip: Snippet;
		drawing: Snippet;
		panel: Snippet;
		outputs: Snippet;
		cables: Snippet;
		status: Snippet;
		mode: CableMode;
		pane?: PhonePane;
		outputsOpen?: boolean;
		maximized?: boolean;
		root?: HTMLElement;
	} = $props();

	const LAYOUT_KEY = 'schemd:playground-layout';
	const LIMITS = { source: [260, 900], outputs: [140, 700] } as const;
	let sourceWidth = $state<number>();
	let outputsHeight = $state<number>();
	let dragging = $state<'source' | 'outputs'>();
	let ready = false;

	onMount(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as Record<string, unknown>;
			if (typeof saved.source === 'number') sourceWidth = clamp('source', saved.source);
			if (typeof saved.outputs === 'number') outputsHeight = clamp('outputs', saved.outputs);
			if (saved.open === true) outputsOpen = true;
		} catch {
			/* A blocked or damaged preference leaves the default layout. */
		}
		ready = true;
	});
	$effect(() => {
		const value = JSON.stringify({
			source: sourceWidth,
			outputs: outputsHeight,
			open: outputsOpen
		});
		if (!ready) return;
		try {
			localStorage.setItem(LAYOUT_KEY, value);
		} catch {
			/* The layout still applies to this visit. */
		}
	});

	/** Always leave the drawing at least half of the board. */
	function clamp(side: 'source' | 'outputs', value: number): number {
		const [low, high] = LIMITS[side];
		const room = (side === 'source' ? window.innerWidth : window.innerHeight) * 0.5;
		return Math.round(Math.max(low, Math.min(high, room, value)));
	}
	function size(side: 'source' | 'outputs'): number {
		const saved = side === 'source' ? sourceWidth : outputsHeight;
		if (saved) return saved;
		const box = root
			?.querySelector(side === 'source' ? '.source' : '.outputs')
			?.getBoundingClientRect();
		return Math.round((side === 'source' ? box?.width : box?.height) ?? 0);
	}
	function set(side: 'source' | 'outputs', value: number): void {
		if (side === 'source') sourceWidth = clamp(side, value);
		else outputsHeight = clamp(side, value);
	}
	function startDrag(side: 'source' | 'outputs', event: PointerEvent): void {
		const handle = event.currentTarget as HTMLElement;
		handle.setPointerCapture(event.pointerId);
		dragging = side;
		const from = side === 'source' ? event.clientX : event.clientY;
		const start = size(side);
		const move = (next: PointerEvent): void =>
			set(side, start + (side === 'source' ? next.clientX - from : from - next.clientY));
		const stop = (): void => {
			dragging = undefined;
			handle.removeEventListener('pointermove', move);
		};
		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', stop, { once: true });
		handle.addEventListener('pointercancel', stop, { once: true });
	}
	function keyResize(side: 'source' | 'outputs', event: KeyboardEvent): void {
		const [grow, shrink] =
			side === 'source' ? ['ArrowRight', 'ArrowLeft'] : ['ArrowUp', 'ArrowDown'];
		if (event.key !== grow && event.key !== shrink) return;
		event.preventDefault();
		set(side, size(side) + (event.shiftKey ? 48 : 16) * (event.key === grow ? 1 : -1));
	}
</script>

{#snippet handle(side: 'source' | 'outputs', label: string)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="handle {side}-handle"
		role="separator"
		tabindex="0"
		aria-label={label}
		aria-orientation={side === 'source' ? 'vertical' : 'horizontal'}
		aria-valuemin={LIMITS[side][0]}
		aria-valuemax={LIMITS[side][1]}
		aria-valuenow={(side === 'source' ? sourceWidth : outputsHeight) ??
			(side === 'source' ? 400 : 240)}
		onpointerdown={(event) => startDrag(side, event)}
		onkeydown={(event) => keyResize(side, event)}
		ondblclick={() => {
			if (side === 'source') sourceWidth = undefined;
			else outputsHeight = undefined;
		}}
	></div>
{/snippet}

<nav class="pane-tabs" aria-label={t('Workspace panes')}>
	{#each PANES as item (item.id)}
		<button type="button" aria-pressed={pane === item.id} onclick={() => (pane = item.id)}>
			{t(item.label)}
		</button>
	{/each}
</nav>

<div
	class="board"
	class:maximized
	class:open={outputsOpen}
	class:dragging
	data-mode={mode}
	data-pane={pane}
	style:--source={sourceWidth ? sourceWidth + 'px' : undefined}
	style:--outputs={outputsHeight ? outputsHeight + 'px' : undefined}
	bind:this={root}
>
	<section
		class="pane source"
		aria-label={t('Source')}
		data-cable-side="left"
		data-cable-text="source"
	>
		{@render sourcePane()}
	</section>
	{@render handle('source', t('Resize source'))}
	<div class="nets">{@render strip()}</div>
	<section class="pane drawing" aria-label={t('Drawing')} data-cable-side="drawing">
		{@render drawing()}
	</section>
	<div class="floating">{@render panel()}</div>
	{@render handle('outputs', t('Resize outputs'))}
	<section class="outputs" aria-label={t('Outputs')}>{@render outputs()}</section>
	{@render cables()}
</div>

<footer class="statusbar" aria-label={t('Status')}>{@render status()}</footer>

<style>
	.board {
		--rail: 132px;
		--gutter: 34px;
		position: relative;
		display: grid;
		grid-template-columns: var(--source, clamp(300px, 31vw, 500px)) 12px var(--rail) minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr) 4px auto;
		block-size: calc(100dvh - var(--header-h) - var(--statusbar-h) - 26px);
		min-block-size: 420px;
		padding: var(--space-3) var(--space-3) 0;
	}
	.board[data-mode='continuity'] {
		--rail: 188px;
		--gutter: 84px;
	}
	.board.open {
		grid-template-rows: minmax(0, 1fr) 24px auto;
	}
	.board.open[data-mode='continuity'] {
		grid-template-rows: minmax(0, 1fr) 56px auto;
	}
	.board.dragging {
		user-select: none;
	}
	.pane {
		position: relative;
		display: flex;
		flex-direction: column;
		min-inline-size: 0;
		min-block-size: 0;
		overflow: hidden;
		border-radius: 6px;
		background: var(--bg-panel);
	}
	.source {
		grid-area: 1 / 1;
	}
	.source-handle {
		grid-area: 1 / 2;
	}
	.nets {
		grid-area: 1 / 3;
		position: relative;
		z-index: 4;
		display: flex;
		flex-direction: column;
		justify-content: center;
		inline-size: 104px;
		margin-inline: auto;
		min-block-size: 0;
	}
	.drawing {
		grid-area: 1 / 4;
	}
	.floating {
		grid-area: 1 / 4;
		position: relative;
		z-index: 6;
		pointer-events: none;
	}
	.floating > :global(*) {
		pointer-events: auto;
	}
	.outputs-handle {
		grid-area: 2 / 1 / auto / -1;
		visibility: hidden;
	}
	.open .outputs-handle {
		visibility: visible;
	}
	.outputs {
		grid-area: 3 / 1 / auto / -1;
		min-block-size: 0;
		min-inline-size: 0;
	}
	.open .outputs {
		block-size: var(--outputs, clamp(170px, 31dvh, 320px));
	}
	.maximized {
		grid-template-columns: 0 0 0 minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		--cables: none;
	}
	.maximized > :is(.source, .nets, .outputs, .handle) {
		display: none;
	}
	.handle {
		position: relative;
		border-radius: 3px;
		cursor: col-resize;
		touch-action: none;
	}
	.outputs-handle {
		cursor: row-resize;
	}
	.handle::after {
		content: '';
		position: absolute;
		inset-block-start: calc(50% - 17px);
		inset-inline-start: 4px;
		inline-size: 3px;
		block-size: 34px;
		border-radius: 2px;
		background: var(--line-strong);
	}
	.outputs-handle::after {
		inset-block-start: calc(50% - 1px);
		inset-inline-start: calc(50% - 17px);
		inline-size: 34px;
		block-size: 3px;
	}
	.handle:hover::after,
	.handle:focus-visible::after {
		background: var(--accent);
	}
	.pane-tabs {
		display: none;
	}
	.statusbar {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		min-block-size: var(--statusbar-h);
		padding-inline: var(--space-4);
		font-size: var(--text-sm);
	}
	@media (max-width: 1100px) and (min-width: 861px) {
		.board {
			--rail: 116px;
		}
		.board[data-mode='continuity'] {
			--rail: 164px;
			--gutter: 60px;
		}
	}
	@media (max-width: 860px) {
		.pane-tabs {
			display: grid;
			grid-template-columns: repeat(4, 1fr);
			padding: var(--space-2) var(--space-2) 0;
		}
		.pane-tabs button {
			min-block-size: 44px;
			font-size: var(--text-sm);
			font-weight: 600;
			color: var(--ink-mute);
			border-block-end: 3px solid var(--line);
		}
		.pane-tabs button[aria-pressed='true'] {
			color: var(--ink);
			border-block-end-color: var(--accent);
		}
		.board,
		.board.open {
			--cables: none;
			display: flex;
			flex-direction: column;
			block-size: calc(100dvh - 275px);
			min-block-size: 440px;
			padding: 0;
		}
		.board > :global(.cables),
		.board > .handle,
		.board > :is(.source, .drawing, .outputs, .nets, .floating) {
			display: none;
		}
		.board[data-pane='source'] > .source,
		.board[data-pane='drawing'] > .drawing {
			display: flex;
			flex: 1;
			border-radius: 0;
		}
		.board[data-pane='outputs'] > .outputs {
			display: block;
			flex: 1;
			block-size: auto;
		}
		.board[data-pane='inspect'] {
			overflow: auto;
		}
		.board[data-pane='inspect'] > .nets {
			display: block;
			flex: none;
			inline-size: auto;
			margin: 0;
			padding: var(--space-3);
		}
		.board[data-pane='inspect'] > .nets :global([data-strip]) {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
			max-block-size: none;
		}
		.board[data-pane='inspect'] > .nets :global([data-strip] button) {
			min-block-size: 44px;
		}
		.board[data-pane='inspect'] > .floating {
			display: block;
			flex: none;
		}
		.statusbar {
			flex-wrap: wrap;
			gap: var(--space-2) var(--space-3);
			padding: var(--space-2) var(--space-3);
		}
	}
</style>
