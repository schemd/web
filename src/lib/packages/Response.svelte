<script lang="ts">
	/** Level of each net against frequency. Curves take their net's colour, so the strip is the key. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { Follow } from '#lib/continuity/follow.svelte.ts';
	import { netStyle, type TracedNet } from '#lib/continuity/nets.ts';
	import { cutoff, formatHertz, type Measurement } from './measure.ts';
	const { t } = useLanguage();

	let {
		result,
		nets,
		nodes,
		follow
	}: {
		result: Extract<Measurement, { kind: 'ac' }>;
		nets: readonly TracedNet[];
		/** SPICE node to net key. */
		nodes: ReadonlyMap<string, string>;
		follow: Pick<Follow, 'active'>;
	} = $props();

	const W = 560;
	const H = 300;
	const PAD = { left: 44, right: 58, top: 12, bottom: 34 };
	const FLOOR = -80;
	const curves = $derived(
		result.curves.flatMap((curve) => {
			const net = nets.find((item) => item.key === nodes.get(curve.node));
			return net ? [{ net, level: curve.level }] : [];
		})
	);
	const top = $derived(Math.max(0, ...curves.flatMap((curve) => curve.level)) > 3 ? 20 : 0);
	const x = (i: number) =>
		PAD.left + (i / (result.frequencies.length - 1)) * (W - PAD.left - PAD.right);
	const y = (level: number) =>
		PAD.top + ((top - Math.max(FLOOR, level)) / (top - FLOOR)) * (H - PAD.top - PAD.bottom);
	const path = (level: readonly number[]) =>
		'M' + level.map((value, i) => x(i).toFixed(1) + ' ' + y(value).toFixed(1)).join('L');
	/* End labels are moved apart when two curves finish at the same level. */
	const ends = $derived.by(() => {
		const placed = curves
			.map((curve) => ({ net: curve.net, y: y(curve.level.at(-1)!) }))
			.sort((a, b) => a.y - b.y);
		placed.forEach((item, i) => {
			if (i) item.y = Math.max(item.y, placed[i - 1]!.y + 13);
		});
		const over = Math.max(0, (placed.at(-1)?.y ?? 0) - (H - PAD.bottom));
		return placed.map((item) => ({ ...item, y: item.y - over }));
	});
	/* An unnamed net is called after a pin, such as R1.out, so a net someone named goes first. */
	const outputs = $derived(curves.filter((curve) => /out/i.test(curve.net.name)));
	const output = $derived(
		outputs.find((curve) => !curve.net.name.includes('.')) ?? outputs[0] ?? curves.at(-1)
	);
	const drop = $derived(output && cutoff(result.frequencies, output.level));
</script>

<figure>
	<svg viewBox="0 0 {W} {H}" role="img" aria-label={t('Level of each net against frequency')}>
		{#each [0, -20, -40, -60, -80] as level (level)}
			<path class="grid" d="M{PAD.left} {y(level)}H{W - PAD.right}" />
			<text x={PAD.left - 7} y={y(level) + 4} text-anchor="end">{level}</text>
		{/each}
		{#each ['10 Hz', '100 Hz', '1 kHz', '10 kHz', '100 kHz', '1 MHz'] as label, i (label)}
			<path class="grid" d="M{x(i * 32)} {PAD.top}V{H - PAD.bottom}" />
			<text x={x(i * 32)} y={H - 14} text-anchor="middle">{label}</text>
		{/each}
		{#each curves as { net, level } (net.key)}
			<path
				class="curve"
				class:on={follow.active.includes(net.key)}
				style={netStyle(net)}
				d={path(level)}
			/>
		{/each}
		{#each ends as { net, y: at } (net.key)}
			<text class="name" x={W - PAD.right + 6} y={at + 4} style={netStyle(net)}>{net.name}</text>
		{/each}
	</svg>
	<figcaption>
		<p>
			{#if output && drop}
				<strong>
					{t('{0} is 3 dB below its level at 10 Hz at about {1}.', [
						output.net.name,
						formatHertz(drop)
					])}
				</strong>
			{:else if output}
				{t('{0} does not fall 3 dB below its level at 10 Hz in this sweep.', [output.net.name])}
			{/if}
			{t('An estimate, in dB relative to {0}, solved from the SPICE netlist with ideal parts.', [
				result.source
			])}
			{#if result.floating.length}
				{t('No level is shown for {0}, because nothing connects it to ground.', [
					result.floating.join(', ')
				])}
			{/if}
			{#if result.models.length}
				{t('A generic op amp stands in for {0}.', [
					result.models.map((name) => name.replace(/^X_/, '')).join(', ')
				])}
			{/if}
		</p>
		<details>
			<summary>{t('How this was calculated')}</summary>
			<p>
				{t(
					'A small linear solver runs in this page. It is not ngspice. It covers resistors, capacitors, inductors, voltage sources and a generic op amp, and refuses any other part. It is checked against the formula for an RC filter, within 0.1%, and not against a simulator.'
				)}
			</p>
		</details>
	</figcaption>
</figure>

<style>
	figure {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-block-size: 0;
		margin: 0;
		overflow: auto;
		background: var(--bg);
	}
	svg {
		flex: 1 0 200px;
		inline-size: 100%;
		min-block-size: 0;
		padding: 8px 8px 0;
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}
	text {
		font: 12px var(--font-sans);
		fill: var(--ink-mute);
	}
	.name {
		font: 600 12px var(--font-mono);
		fill: var(--ink);
	}
	.curve {
		fill: none;
		stroke: var(--net);
		stroke-width: 2;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}
	.curve.on {
		stroke-width: 4;
	}
	figcaption {
		padding: 4px 14px 10px;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	p {
		margin: 0;
	}
	strong {
		color: var(--ink);
	}
	summary {
		padding-block: 6px;
		cursor: pointer;
		font-weight: 600;
		color: var(--ink);
	}
</style>
