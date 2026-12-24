<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * The curriculum, as a schematic you can walk.
	 *
	 * The drawing is compiled on the server (see curriculum-map.ts). Over each
	 * part sits a real link, so the map is reachable by keyboard and screen
	 * reader, not only by pointer; focusing or hovering one shows the lab's objective
	 * below the map. Finished labs are shaded, and the next one is outlined.
	 */
	import { nodeElements } from '#lib/sim-dom.ts';

	export interface MapLab {
		readonly id: string;
		readonly node: string;
		readonly title: string;
		readonly objective: string;
		readonly href: string;
		readonly done: boolean;
	}

	interface Props {
		svg: string;
		labs: readonly MapLab[];
		/** The lab the curriculum recommends next, if any. */
		next?: string;
	}

	let { svg, labs, next }: Props = $props();

	let host = $state<HTMLDivElement | undefined>();
	let layer = $state<HTMLDivElement | undefined>();
	let boxes = $state<Record<string, { x: number; y: number; w: number; h: number }>>({});
	let active = $state<string | null>(null);
	const activeLab = $derived(labs.find((lab) => lab.id === active));

	function measure(): void {
		if (!host || !layer) return;
		const bounds = layer.getBoundingClientRect();
		const next: Record<string, { x: number; y: number; w: number; h: number }> = {};
		for (const lab of labs) {
			const rects = nodeElements(host, lab.node).map((node) => node.getBoundingClientRect());
			if (!rects.length) continue;
			const left = Math.min(...rects.map((rect) => rect.left));
			const top = Math.min(...rects.map((rect) => rect.top));
			const right = Math.max(...rects.map((rect) => rect.right));
			const bottom = Math.max(...rects.map((rect) => rect.bottom));
			next[lab.id] = {
				x: left - bounds.left - 6,
				y: top - bounds.top - 6,
				w: right - left + 12,
				h: bottom - top + 12
			};
		}
		boxes = next;
	}

	$effect(() => {
		if (!host || !layer) return;
		const observer = new ResizeObserver(() => measure());
		observer.observe(layer);
		measure();
		document.fonts?.ready.then(measure);
		return () => observer.disconnect();
	});
</script>

<div class="map-stage">
	<div class="inner ink-only">
		<div class="map-drawing" bind:this={host} aria-hidden="true">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
			{@html svg}
		</div>
		<div class="map-links" bind:this={layer}>
			{#each labs as lab (lab.id)}
				{@const box = boxes[lab.id]}
				{#if box}
					<a
						class="map-node"
						class:done={lab.done}
						class:next={lab.id === next}
						href={href(lab.href)}
						style={`left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`}
						aria-label={lab.done
							? t('{0}. Finished on this device.', [t(lab.title)])
							: lab.id === next
								? t('{0}. A good one to do next.', [t(lab.title)])
								: t(lab.title)}
						onpointerenter={() => (active = lab.id)}
						onpointerleave={() => (active = active === lab.id ? null : active)}
						onfocus={() => (active = lab.id)}
						onblur={() => (active = active === lab.id ? null : active)}
					></a>
				{/if}
			{/each}
		</div>
	</div>
</div>
<p class="card" role="status">
	{#if activeLab}
		<b>{t(activeLab.title)}</b>
		{t(activeLab.objective)}
	{:else}
		{t('Each part is a lab. Wires lead from what you need to know first.')}
	{/if}
</p>

<style>
	/* On a phone the map keeps a readable size and scrolls sideways; the list below has the same labs. */
	.map-stage {
		padding: 8px;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow-x: auto;
	}
	.inner {
		position: relative;
		min-inline-size: 860px;
		max-inline-size: 1160px;
		margin-inline: auto;
	}
	.map-drawing :global(figure) {
		margin: 0;
		padding: 0;
	}
	.map-drawing :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: auto;
	}
	/* Each label already carries its lab number; the L-designator would repeat it. */
	.map-drawing :global(.schematic-designator) {
		display: none;
	}
	.map-links {
		position: absolute;
		inset: 0;
	}
	.map-node {
		position: absolute;
		border-radius: var(--radius-sm);
	}
	.map-node.done {
		background: color-mix(in srgb, var(--ok) 16%, transparent);
	}
	.map-node.next {
		box-shadow: 0 0 0 2px var(--accent);
	}
	.map-node:is(:hover, :focus-visible) {
		background: var(--wash);
		mix-blend-mode: multiply;
	}
	:global([data-blueprint='negative']) .map-node:is(:hover, :focus-visible) {
		mix-blend-mode: screen;
	}
	.card {
		min-block-size: 3.2em;
		max-inline-size: 90ch;
		margin: 12px 0 0;
		color: var(--ink-mute);
	}
	b {
		margin-inline-end: 6px;
		color: var(--ink);
	}
</style>
