<script lang="ts">
	/** A curve with its axes. The page describes the same points in words beside it. */
	let {
		points,
		xs,
		ys,
		ratio = false,
		mark,
		dots = false,
		label
	}: {
		points: readonly (readonly [number, number])[];
		/** Turn a number on each axis into text. */
		xs: (value: number) => string;
		ys: (value: number) => string;
		/** Equal ratios on the x axis take equal room. */
		ratio?: boolean;
		/** Where the present value stands. */
		mark?: number;
		dots?: boolean;
		label: string;
	} = $props();
	let width = $state(600);
	let height = $state(200);
	const [left, bottom, top, right] = [66, 26, 10, 14];
	const put = (value: number) => (ratio ? Math.log10(value) : value);
	const x0 = $derived(put(points[0]?.[0] ?? 0));
	const x1 = $derived(put(points.at(-1)?.[0] ?? 1));
	const low = $derived(Math.min(...points.map(([, y]) => y)));
	const high = $derived(Math.max(...points.map(([, y]) => y)));
	const span = $derived(high - low || Math.abs(high) || 1);
	const x = (value: number) => left + ((put(value) - x0) / (x1 - x0 || 1)) * (width - left - right);
	const y = (value: number) => height - bottom - ((value - low) / span) * (height - bottom - top);
	const count = $derived(Math.min(5, Math.max(2, Math.floor((width - left - right) / 76) + 1)));
	const ticks = $derived(
		Array.from({ length: count }, (_, i) => {
			const at = x0 + ((x1 - x0) * i) / (count - 1);
			return ratio ? 10 ** at : at;
		})
	);
</script>

<div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
	<svg viewBox="0 0 {width} {height}" role="img" aria-label={label}>
		{#each [low, low + span / 2, low + span] as level, index (index)}
			<path class="rule" d="M{left} {y(level)}H{width - right}" />
			<text x={left - 7} y={y(level) + 4} text-anchor="end">{ys(level)}</text>
		{/each}
		{#each ticks as tick, index (index)}
			<text
				x={x(tick)}
				y={height - 8}
				text-anchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
			>
				{xs(tick)}
			</text>
		{/each}
		{#if mark !== undefined}<path class="mark" d="M{x(mark)} {top}V{height - bottom}" />{/if}
		<path
			class="curve"
			d={points
				.map(([a, b], i) => (i ? 'L' : 'M') + x(a).toFixed(1) + ' ' + y(b).toFixed(1))
				.join('')}
		/>
		{#if dots}
			{#each points as [a, b] (a)}<circle cx={x(a)} cy={y(b)} r="3" />{/each}
		{/if}
	</svg>
</div>

<style>
	.plot {
		position: relative;
		block-size: 100%;
		min-block-size: 130px;
		min-inline-size: 0;
	}
	svg {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		max-inline-size: none;
	}
	path {
		fill: none;
	}
	.rule {
		stroke: var(--line);
	}
	.curve {
		stroke: var(--accent);
		stroke-width: 2.2;
		stroke-linejoin: round;
	}
	circle {
		fill: var(--accent);
	}
	.mark {
		stroke: var(--mark);
		stroke-width: 2;
	}
	text {
		fill: var(--ink-mute);
		font: 0.6875rem var(--font-mono);
	}
</style>
