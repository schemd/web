<script lang="ts">
	/** A compiled drawing whose wires can be pointed at and followed. */
	import type { Follow } from './follow.svelte.ts';
	import type { TracedNet } from './nets.ts';
	import { paintNets } from './paint.ts';

	let {
		svg,
		wires,
		nets,
		follow
	}: {
		svg: string;
		wires: readonly { readonly line: number; readonly d: string }[];
		nets: readonly TracedNet[];
		follow: Follow;
	} = $props();

	/** How far a small circuit may be enlarged. */
	const LARGEST = 1.7;
	let paper = $state<HTMLElement>();
	$effect(() => {
		void svg;
		const drawn = paper?.querySelector('svg');
		if (drawn) return paintNets(drawn, nets, follow.active, follow.active, wires);
	});
	/* A sheet has room for a title block and grid. A figure needs only the circuit, so it is
	   framed closely and its labels stay readable. */
	$effect(() => {
		void svg;
		const drawn = paper?.querySelector('svg');
		const parts = drawn?.querySelectorAll<SVGGraphicsElement>(
			'[data-node-id], [data-wire-source], text'
		);
		if (!drawn || !parts?.length) return;
		let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
		const toSheet = drawn.getScreenCTM()?.inverse();
		for (const part of parts) {
			const box = part.getBBox();
			const matrix = part.getScreenCTM();
			if (!matrix || !toSheet || (!box.width && !box.height)) continue;
			for (const [x, y] of [
				[box.x, box.y],
				[box.x + box.width, box.y + box.height]
			]) {
				const at = new DOMPoint(x, y).matrixTransform(matrix).matrixTransform(toSheet);
				left = Math.min(left, at.x);
				right = Math.max(right, at.x);
				top = Math.min(top, at.y);
				bottom = Math.max(bottom, at.y);
			}
		}
		if (!(right > left && bottom > top)) return;
		const edge = 10;
		const width = right - left + 2 * edge;
		const height = bottom - top + 2 * edge;
		drawn.setAttribute('viewBox', [left - edge, top - edge, width, height].join(' '));
		drawn.style.maxInlineSize = width * LARGEST + 'px';
		drawn.style.maxBlockSize = height * LARGEST + 'px';
	});
	function netAt(event: Event): string {
		const line = Number(
			(event.target as Element).closest('[data-wire-source]')?.getAttribute('data-source-line')
		);
		return nets.find((net) => net.lines.includes(line))?.key ?? '';
	}
</script>

<!-- The same choices are buttons in the strip and marked lines in the text, for keyboards. -->
<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div
	class="paper quiet-ink"
	bind:this={paper}
	onpointerover={(event) => (follow.hovered = netAt(event))}
	onpointerleave={() => (follow.hovered = '')}
	onclick={(event) => follow.toggle(netAt(event))}
>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG written by the compiler, which escapes labels -->
	{@html svg}
</div>

<style>
	.paper {
		--schematic-surface: transparent;
		display: grid;
		place-items: center;
		flex: 1;
		min-block-size: 0;
		min-inline-size: 0;
		block-size: 100%;
		padding: var(--paper-pad, 14px);
		background: var(--bg);
		overflow: hidden;
	}
	/* The page names the drawing; the compiler's caption is still read aloud. */
	.paper :global(figcaption) {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.paper :global(.schematic-grid) {
		display: none;
	}
	.paper :global(.schematic-surface) {
		fill: transparent;
	}
	.paper :global(figure) {
		position: relative;
		display: grid;
		place-items: center;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		inline-size: 100%;
		block-size: 100%;
		min-block-size: 0;
		margin: 0;
	}
	.paper :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		max-inline-size: var(--paper-max, 760px);
	}
	.paper :global([data-wire-source]) {
		cursor: pointer;
	}
</style>
