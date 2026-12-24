<script lang="ts">
	/** Two panes with the nets between them, and a path from the followed net into each. */
	import type { Snippet } from 'svelte';
	import Cables from './Cables.svelte';
	import type { Follow } from './follow.svelte.ts';
	import NetStrip from './NetStrip.svelte';
	import type { TracedNet } from './nets.ts';

	let {
		nets,
		follow,
		lines,
		left,
		right,
		rightSide = 'drawing'
	}: {
		nets: readonly TracedNet[];
		follow: Follow;
		/** Lines per net for each text pane: `left` and `right`. */
		lines: Readonly<Record<string, ReadonlyMap<string, readonly number[]>>>;
		left: Snippet;
		right: Snippet;
		/** What the right pane shows: a text whose lines the paths reach, or only a drawing. */
		rightSide?: 'right' | 'drawing';
	} = $props();
	let root = $state<HTMLElement>();
</script>

<div class="harness" bind:this={root}>
	<section class="pane" data-cable-side="left" data-cable-text="left">{@render left()}</section>
	<div class="nets">
		<NetStrip
			{nets}
			followed={follow.followed}
			bind:hovered={() => follow.hovered, (key) => (follow.hovered = key)}
			onfollow={(key) => (follow.picked = key)}
		/>
	</div>
	<section class="pane" data-cable-side={rightSide} data-cable-text="right">
		{@render right()}
	</section>
	<Cables {root} {nets} shown={follow.active} active={follow.active} {lines} />
</div>

<style>
	.harness {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 170px minmax(0, 1.25fr);
	}
	.pane {
		block-size: var(--harness-height, 420px);
	}
	.nets {
		position: relative;
		z-index: 4;
		display: flex;
		align-items: center;
		justify-content: center;
		min-block-size: 0;
		max-block-size: var(--harness-height, 420px);
	}
	.nets :global([data-strip]) {
		inline-size: 104px;
	}
	@media (max-width: 1100px) {
		.harness {
			grid-template-columns: minmax(0, 1fr) 150px minmax(0, 1.1fr);
		}
	}
	@media (max-width: 819px) {
		.harness {
			--cables: none;
			grid-template-columns: minmax(0, 1fr);
			gap: 10px;
		}
		.harness > .pane:first-child {
			block-size: auto;
			max-block-size: 320px;
		}
		.nets {
			justify-content: start;
			overflow: auto hidden;
			scrollbar-width: none;
		}
		.nets :global([data-strip]) {
			flex-direction: row;
			inline-size: auto;
			overflow: visible;
		}
		.nets :global([data-strip] button) {
			min-block-size: 40px;
			padding-inline: 12px;
		}
		.nets :global([data-strip] span) {
			display: none;
		}
	}
</style>
