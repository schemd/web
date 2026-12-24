<script lang="ts">
	/**
	 * The circuit at one moment.
	 *
	 * The compiler's drawing lies underneath and is never changed. A second layer with the same
	 * coordinates draws what the run says on top of it: which net is which, how much each carries,
	 * and the frames of the sections.
	 */
	import { untrack } from 'svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { netStyle } from '#lib/continuity/nets.ts';
	import type { Box } from '../open.ts';
	import { around, frames, grow, placeTags } from './geometry.ts';
	import type { LabSession } from './session.svelte.ts';
	const { t } = useLanguage();

	let {
		session,
		onpart,
		tall = $bindable(false)
	}: { session: LabSession; onpart: (id: string) => void; tall?: boolean } = $props();

	const lab = $derived(session.lab);
	let width = $state(900);
	let height = $state(430);
	const areas = $derived(frames(lab));
	const whole = $derived.by(() => {
		const all = around([...lab.parts.map((part) => part.around), ...areas.map((area) => area.box)]);
		return all ? grow(all, Math.max(26, all.width * 0.03, all.height * 0.045)) : lab.sheet;
	});
	const target = $derived.by(() => {
		const area = areas.find((item) => item.name === session.section);
		const wanted = area ? grow(area.box, 28) : whole;
		/* Two parts alone do not need the whole pane. */
		const [wide, high] = [
			Math.max(wanted.width, width * 0.7),
			Math.max(wanted.height, height * 0.7)
		];
		return {
			x: wanted.x - (wide - wanted.width) / 2,
			y: wanted.y - (high - wanted.height) / 2,
			width: wide,
			height: high
		};
	});
	let view = $state.raw<Box>(untrack(() => target));
	let paper = $state<HTMLElement>();
	/** Drawing units in one pixel. */
	const scale = $derived(Math.max(view.width / width, view.height / height));

	/* Glide to a section, so that the reader sees where it is in the whole. */
	$effect(() => {
		const to = target;
		const from = untrack(() => view);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			view = to;
			return;
		}
		const started = performance.now();
		let frame = requestAnimationFrame(function move(time) {
			const share = Math.min(1, Math.max(0, (time - started) / 260));
			const eased = 1 - (1 - share) ** 3;
			const mix = (a: number, b: number) => a + (b - a) * eased;
			view = {
				x: mix(from.x, to.x),
				y: mix(from.y, to.y),
				width: mix(from.width, to.width),
				height: mix(from.height, to.height)
			};
			if (share < 1) frame = requestAnimationFrame(move);
		});
		return () => cancelAnimationFrame(frame);
	});
	const box = $derived([view.x, view.y, view.width, view.height].join(' '));
	$effect(() => {
		void lab.svg;
		const drawn = paper?.querySelector('svg');
		drawn?.setAttribute('viewBox', box);
		drawn?.removeAttribute('width');
		drawn?.removeAttribute('height');
	});
	const inside = $derived(
		lab.sections.find((item) => item.name === session.section)?.parts ?? undefined
	);
	$effect(() => {
		void lab.svg;
		for (const node of paper?.querySelectorAll('[data-node-id]') ?? [])
			node.classList.toggle(
				'aside',
				Boolean(inside && !inside.includes(node.getAttribute('data-node-id')!))
			);
	});

	const paths = $derived(
		new Map(
			session.nets.map((net) => [
				net.key,
				lab.wires.filter((wire) => net.lines.includes(wire.line)).map((wire) => wire.d)
			])
		)
	);
	const biggest = $derived.by(() => {
		let most = 1e-9;
		if (lab.run.engine === 'circuit')
			for (const values of Object.values(lab.run.values))
				for (let i = 0; i < values.length; i += 1) most = Math.max(most, Math.abs(values[i]!));
		return lab.run.engine === 'circuit' ? most : 1;
	});
	const strength = (id: string) =>
		session.live ? Math.min(1, Math.abs(lab.run.values[id]?.[session.moment] ?? 0) / biggest) : 0.6;
	const tags = $derived.by(() => {
		if (!session.live || lab.run.engine === 'states') return [];
		const size = 11.5 * scale;
		const active = session.follow.active;
		const shown = session.near.filter(
			(net) => net.colour !== 0 && (session.near.length <= 16 || active.includes(net.key) || inside)
		);
		return placeTags(
			[...shown]
				.sort((a, b) => Number(active.includes(b.key)) - Number(active.includes(a.key)))
				.map((net) => ({ key: net.key, text: session.say(net), paths: paths.get(net.key) ?? [] })),
			lab.parts
				.filter((part) => part.kind !== 'junction')
				.flatMap((part) => [grow(part.box, -6), grow(part.around, -2)]),
			view,
			size
		);
	});
	/** The part that has just done something, or the state the machine is in. */
	const lit = $derived.by(() => {
		if (!session.live) return [];
		if (lab.run.engine === 'states')
			return lab.parts.filter((part) => lab.run.values[part.id]?.[session.moment] === 1);
		const id = lab.run.unit === 'step' ? lab.run.steps?.[session.moment] : session.part;
		return lab.parts.filter((part) => part.id === id);
	});

	function netAt(event: Event): string {
		const line = Number(
			(event.target as Element).closest('[data-wire-source]')?.getAttribute('data-source-line')
		);
		return session.nets.find((net) => net.lines.includes(line))?.key ?? '';
	}
	function pick(event: MouseEvent): void {
		if (dragged) return;
		const part = (event.target as Element).closest('[data-node-id]')?.getAttribute('data-node-id');
		if (part) onpart(part);
		else session.follow.toggle(netAt(event));
	}
	function zoom(ratio: number): void {
		view = {
			x: view.x + (view.width * (1 - ratio)) / 2,
			y: view.y + (view.height * (1 - ratio)) / 2,
			width: view.width * ratio,
			height: view.height * ratio
		};
	}
	let dragged = false;
	function drag(event: PointerEvent): void {
		dragged = false;
		if (event.button || event.pointerType === 'touch') return;
		const start = { x: event.clientX, y: event.clientY, view };
		const move = (next: PointerEvent) => {
			const [dx, dy] = [next.clientX - start.x, next.clientY - start.y];
			if (Math.abs(dx) + Math.abs(dy) > 4) dragged = true;
			if (dragged) view = { ...view, x: start.view.x - dx * scale, y: start.view.y - dy * scale };
		};
		const end = () => {
			removeEventListener('pointermove', move);
			removeEventListener('pointerup', end);
		};
		addEventListener('pointermove', move);
		addEventListener('pointerup', end);
	}
</script>

<div class="stage">
	<div class="bar">
		{#if areas.length > 1}
			<div class="sections" role="group" aria-label={t('Sections of the drawing')}>
				<button type="button" aria-pressed={!inside} onclick={() => (session.section = '')}>
					{t('Whole circuit')}
				</button>
				{#each areas as area (area.name)}
					<button
						type="button"
						aria-pressed={session.section === area.name}
						onclick={() => (session.section = session.section === area.name ? '' : area.name)}
					>
						{area.name}
					</button>
				{/each}
			</div>
		{/if}
		<div class="zoom" role="group" aria-label={t('Size of the drawing')}>
			<button type="button" aria-label={t('Smaller')} onclick={() => zoom(1.3)}>−</button>
			<button type="button" aria-label={t('Larger')} onclick={() => zoom(1 / 1.3)}>+</button>
			<button type="button" onclick={() => (view = target)}>{t('Fit')}</button>
			<button type="button" class="tall" aria-pressed={tall} onclick={() => (tall = !tall)}>
				{t('Drawing only')}
			</button>
		</div>
	</div>
	<!-- The net strip and the source offer the same choices to a keyboard. -->
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
	<div
		class="paper quiet-ink"
		bind:this={paper}
		bind:clientWidth={width}
		bind:clientHeight={height}
		onpointerdown={drag}
		onpointerover={(event) => (session.follow.hovered = netAt(event))}
		onpointerleave={() => (session.follow.hovered = '')}
		onclick={pick}
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- SVG written by the compiler, which escapes labels -->
		<div class="ink">{@html lab.svg}</div>
		<svg class="over" viewBox={box} aria-hidden="true" style:--unit={scale + 'px'}>
			{#if !inside && areas.length > 1}
				{#each areas.filter((item) => item.drawn) as area (area.name)}
					<g class="frame">
						<rect x={area.box.x} y={area.box.y} width={area.box.width} height={area.box.height} />
						<text x={area.box.x + 4 * scale} y={area.box.y - 5 * scale}>{area.name}</text>
					</g>
				{/each}
			{/if}
			{#each lit as part (part.id)}
				<rect
					class="lit"
					x={part.box.x + 4}
					y={part.box.y + 4}
					width={part.box.width - 8}
					height={part.box.height - 8}
					rx="6"
				/>
			{/each}
			{#each session.nets as net (net.key)}
				{@const on = session.follow.active.includes(net.key)}
				<g
					style={netStyle(net)}
					class:on
					class:away={inside && !session.near.includes(net)}
					data-traced-net={net.name}
				>
					{#each paths.get(net.key) ?? [] as d, index (index)}
						{#if on || lab.run.engine !== 'states'}
							<path class="wire" {d} style:--carry={strength(net.id)} />
						{/if}
						{#if on}<path class="stripe" {d} />{/if}
					{/each}
				</g>
			{/each}
			{#each tags as tag (tag.key)}
				{@const net = session.nets.find((item) => item.key === tag.key)}
				{#if net}
					<g class="tag" style={netStyle(net)} class:on={session.follow.active.includes(tag.key)}>
						<rect
							x={tag.box.x}
							y={tag.box.y}
							width={tag.box.width}
							height={tag.box.height}
							rx={3 * scale}
						/>
						<text x={tag.box.x + tag.box.width / 2} y={tag.box.y + tag.box.height * 0.74}>
							{tag.text}
						</text>
					</g>
				{/if}
			{/each}
		</svg>
	</div>
</div>

<style>
	.stage {
		display: flex;
		flex-direction: column;
		block-size: 100%;
		min-block-size: 0;
	}
	.bar {
		flex: none;
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 8px;
	}
	.sections {
		display: flex;
		flex-wrap: wrap;
		gap: 2px;
	}
	.zoom {
		display: flex;
		flex: none;
		margin-inline-start: auto;
	}
	.bar button {
		min-block-size: 28px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.bar button:hover {
		color: var(--ink);
		background: var(--wash);
	}
	.bar button[aria-pressed='true'] {
		color: var(--ink);
		font-weight: 600;
		box-shadow: inset 0 -2px var(--accent);
		border-radius: 0;
	}
	@media (max-width: 860px) {
		.bar .tall {
			display: none;
		}
	}
	.paper {
		--schematic-surface: transparent;
		position: relative;
		flex: 1;
		min-block-size: 0;
		overflow: hidden;
		background: var(--bg);
		cursor: grab;
	}
	.ink,
	.over {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		max-inline-size: none;
	}
	.over {
		pointer-events: none;
	}
	.ink :global(figure) {
		margin: 0;
		block-size: 100%;
	}
	.ink :global(figcaption) {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.ink :global(svg) {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		max-inline-size: none;
	}
	.ink :global(.schematic-grid) {
		display: none;
	}
	.ink :global(.schematic-surface) {
		fill: transparent;
	}
	/* The words on an arrow stand on the arrow. */
	.ink :global([data-wire-source] text) {
		paint-order: stroke;
		stroke: var(--bg);
		stroke-width: 6;
	}
	.ink :global([data-wire-source]),
	.ink :global([data-node-id]) {
		cursor: pointer;
	}
	.ink :global(.aside) {
		opacity: 0.22;
	}
	path {
		fill: none;
		stroke-linejoin: round;
	}
	.wire {
		stroke: var(--net);
		stroke-width: calc((1.3 + 1.5 * var(--carry)) * max(1px, var(--unit)));
		opacity: calc(0.45 + 0.55 * var(--carry));
	}
	.on .wire {
		stroke-width: calc((3 + 1.5 * var(--carry)) * max(1px, var(--unit)));
		opacity: 1;
	}
	.stripe {
		stroke: var(--net-stripe);
		stroke-width: max(1.6px, calc(1.6 * var(--unit)));
		stroke-dasharray: var(--net-dash);
	}
	.away {
		opacity: 0.25;
	}
	.frame rect {
		fill: none;
		stroke: var(--line-strong);
		stroke-width: var(--unit);
		stroke-dasharray: calc(2 * var(--unit)) calc(4 * var(--unit));
	}
	.frame text {
		fill: var(--ink-mute);
		font-size: calc(11.5 * var(--unit));
		font-family: var(--font-sans);
	}
	.lit {
		fill: color-mix(in srgb, var(--mark) 14%, transparent);
		stroke: var(--mark);
		stroke-width: max(2px, calc(2 * var(--unit)));
	}
	.tag rect {
		fill: var(--bg);
		stroke: var(--net);
		stroke-width: var(--unit);
	}
	.tag.on rect {
		stroke-width: calc(2 * var(--unit));
	}
	.tag text {
		fill: var(--ink);
		font: 600 calc(11.5 * var(--unit)) / 1 var(--font-mono);
		text-anchor: middle;
	}
</style>
