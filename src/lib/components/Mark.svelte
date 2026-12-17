<script lang="ts">
	/* A single net with a terminal at each end. */
	interface Props {
		size?: number;
	}

	let { size = 24 }: Props = $props();
</script>

<svg
	class="mark"
	viewBox="0 0 128 128"
	width={size}
	height={size}
	aria-hidden="true"
	focusable="false"
>
	<rect class="tile" x="5" y="5" width="118" height="118" rx="18" />
	<path class="net" d="M89.5 36H39V64H89V92H38.5" />
	<circle class="terminal" cx="97" cy="36" r="7.5" />
	<circle class="terminal" cx="31" cy="92" r="7.5" />
</svg>

<style>
	.mark {
		flex: none;
		display: block;
	}

	.tile {
		fill: var(--accent);
	}

	.net {
		fill: none;
		stroke: var(--accent-ink);
		stroke-width: 12;
	}

	.terminal {
		fill: var(--accent);
		stroke: var(--accent-ink);
		stroke-width: 6;
	}
</style>
