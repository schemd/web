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
	import { around, frames, grow, pieces, placeTags, type Piece } from './geometry.ts';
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
	/** Where the reader looks: the middle of the pane, and the drawing units in one pixel. */
	interface Look {
		readonly x: number;
		readonly y: number;
		readonly scale: number;
	}
	/** The compiler writes text 12 units high. Above this scale it is smaller than 8 px. */
	const LEGIBLE = 1.5;
	/** Two parts alone do not need the whole pane. */
	const fitOf = (box: Box): Look => ({
		x: box.x + box.width / 2,
		y: box.y + box.height / 2,
		scale: Math.max(box.width / width, box.height / height, 0.7)
	});
	/** The nearest place to a point from which the pane stays inside a box. */
	function within(look: Look, box: Box): Look {
		const along = (at: number, start: number, length: number, pane: number) => {
			const half = (pane * look.scale) / 2;
			return length <= 2 * half
				? start + length / 2
				: Math.min(start + length - half, Math.max(start + half, at));
		};
		return {
			x: along(look.x, box.x, box.width, width),
			y: along(look.y, box.y, box.height, height),
			scale: look.scale
		};
	}
	const paths = $derived(
		new Map(
			session.nets.map((net) => [
				net.key,
				lab.wires.filter((wire) => net.lines.includes(wire.line)).map((wire) => wire.d)
			])
		)
	);
	/** The straight pieces of the net that the reader follows, the longest first. */
	const course = (): Piece[] =>
		(paths.get(session.follow.followed) ?? [])
			.flatMap(pieces)
			.sort((one, other) => other.length - one.length);
	/** The parts on the followed net. A wire alone tells a reader nothing about the circuit. */
	const ends = () => {
		const pins = session.nets.find((net) => net.key === session.follow.followed)?.pins ?? [];
		const ids = new Set(pins.map((pin) => pin.slice(0, pin.lastIndexOf('.'))));
		return lab.parts.filter((part) => ids.has(part.id) && part.kind !== 'junction');
	};
	const middle = (box: Box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
	const inBox = (box: Box, { x, y }: { readonly x: number; readonly y: number }) =>
		x >= box.x && y >= box.y && x <= box.x + box.width && y <= box.y + box.height;

	/** The parts that the step names, in its order. */
	const named = $derived(
		session.frame.flatMap((id) => lab.parts.find((part) => part.id === id) ?? [])
	);
	/** A box with as many of the named parts as still leave the text large enough to read. */
	const gather = (first: Box): Box =>
		named.reduce((box, part) => {
			const more = around([box, grow(part.around, 24)])!;
			return fitOf(more).scale <= LEGIBLE ? more : box;
		}, first);
	const wanted = $derived.by(() => {
		const area = areas.find((item) => item.name === session.section);
		return area ? gather(grow(area.box, 28)) : whole;
	});
	/**
	 * What the page shows by itself. A dense circuit is not made to fit when its text would be too
	 * small to read. It opens at the followed net, and the small map shows where that is.
	 */
	const target = $derived.by((): Look => {
		const all = fitOf(wanted);
		if (session.overview || all.scale <= LEGIBLE) return all;
		const here = (part: { readonly around: Box }) => inBox(wanted, middle(part.around));
		const own = named.filter(here);
		if (own.length) {
			/* The first named part is always in view, and the others are where they fit. */
			const all = around(own.map((part) => grow(part.around, 24)))!;
			const start = middle(gather(grow(own[0]!.around, 24)));
			return within(within({ ...start, scale: LEGIBLE }, all), wanted);
		}
		const start = untrack(() => {
			const part = ends().find(here);
			const piece = course().find((item) => inBox(wanted, item));
			return part ? middle(part.around) : (piece ?? middle(wanted));
		});
		return within({ x: start.x, y: start.y, scale: LEGIBLE }, wanted);
	});
	let look = $state.raw<Look>(untrack(() => target));
	const scale = $derived(look.scale);
	const view = $derived<Box>({
		x: look.x - (width * scale) / 2,
		y: look.y - (height * scale) / 2,
		width: width * scale,
		height: height * scale
	});
	let paper = $state<HTMLElement>();
	const least = $derived(fitOf(whole).scale);
	/** Part of the drawing is out of sight, so a finger moves the drawing and the map shows. */
	const cropped = $derived(scale < least * 0.98);

	let frame = 0;
	/* Glide, so that the reader sees where the new place is in the whole. */
	function glide(to: Look): void {
		cancelAnimationFrame(frame);
		const from = untrack(() => look);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			look = to;
			return;
		}
		const started = performance.now();
		frame = requestAnimationFrame(function move(time) {
			const share = Math.min(1, Math.max(0, (time - started) / 260));
			const eased = 1 - (1 - share) ** 3;
			const mix = (one: number, other: number) => one + (other - one) * eased;
			look = { x: mix(from.x, to.x), y: mix(from.y, to.y), scale: mix(from.scale, to.scale) };
			if (share < 1) frame = requestAnimationFrame(move);
		});
	}
	/** The reader takes over: no glide goes on, and the drawing stays in reach. */
	function go(to: Look): void {
		cancelAnimationFrame(frame);
		look = within(
			{ ...to, scale: Math.min(Math.max(least, LEGIBLE), Math.max(0.2, to.scale)) },
			whole
		);
	}
	/* A new run gives the same target, and then the reader's own place stays. */
	const goal = $derived(
		[target.x, target.y, target.scale].map((part) => part.toFixed(2)).join(' ')
	);
	$effect(() => {
		/* A step asks for its place again, although the reader may have moved the drawing since. */
		void [goal, session.frame];
		glide(untrack(() => target));
		return () => cancelAnimationFrame(frame);
	});
	/* A net chosen in the strip or in the source may be out of sight. */
	let framed = untrack(() => session.frame);
	$effect(() => {
		const step = session.frame !== framed;
		framed = session.frame;
		/* A step chooses its own place. */
		if (!session.follow.followed || step) return;
		untrack(() => {
			const own = course();
			if (!own.length || own.some((piece) => inBox(view, piece))) return;
			const part = ends()[0]?.around;
			glide(within({ ...(part ? middle(part) : own[0]!), scale }, whole));
		});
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
	/** Change the size around a point that keeps its place in the pane. */
	function zoom(ratio: number, around?: { readonly x: number; readonly y: number }): void {
		const point = around ?? course().find((piece) => inBox(view, piece)) ?? look;
		const next = Math.min(Math.max(least, LEGIBLE), Math.max(0.2, scale * ratio));
		const share = next / scale;
		go({
			x: point.x + (look.x - point.x) * share,
			y: point.y + (look.y - point.y) * share,
			scale: next
		});
	}
	function pointAt(event: { readonly clientX: number; readonly clientY: number }) {
		const pane = paper!.getBoundingClientRect();
		return {
			x: view.x + (event.clientX - pane.left) * scale,
			y: view.y + (event.clientY - pane.top) * scale
		};
	}
	let dragged = false;
	/** The fingers, or the one mouse, that hold the drawing now. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read by the handlers only
	const held = new Map<number, { x: number; y: number }>();
	let start = { x: 0, y: 0 };
	function drag(event: PointerEvent): void {
		if (event.button) return;
		if (!held.size) {
			dragged = false;
			start = { x: event.clientX, y: event.clientY };
			addEventListener('pointermove', move);
			addEventListener('pointerup', release);
			addEventListener('pointercancel', release);
		}
		held.set(event.pointerId, { x: event.clientX, y: event.clientY });
	}
	function move(event: PointerEvent): void {
		const old = held.get(event.pointerId);
		if (!old) return;
		const now = { x: event.clientX, y: event.clientY };
		if (Math.hypot(now.x - start.x, now.y - start.y) > 5) dragged = true;
		if (!dragged) return;
		const other = [...held].find(([id]) => id !== event.pointerId)?.[1];
		held.set(event.pointerId, now);
		if (!other) {
			go({ x: look.x - (now.x - old.x) * scale, y: look.y - (now.y - old.y) * scale, scale });
			return;
		}
		const apart = (one: { x: number; y: number }) =>
			Math.max(20, Math.hypot(one.x - other.x, one.y - other.y));
		zoom(
			apart(old) / apart(now),
			pointAt({ clientX: (now.x + other.x) / 2, clientY: (now.y + other.y) / 2 })
		);
	}
	function release(event: PointerEvent): void {
		held.delete(event.pointerId);
		if (held.size) return;
		removeEventListener('pointermove', move);
		removeEventListener('pointerup', release);
		removeEventListener('pointercancel', release);
	}
	$effect(() => () => {
		held.clear();
		removeEventListener('pointermove', move);
		removeEventListener('pointerup', release);
		removeEventListener('pointercancel', release);
	});
	function wheel(event: WheelEvent): void {
		/* The wheel alone scrolls the page. A pinch on a trackpad also arrives with this key. */
		if (!event.ctrlKey && !event.metaKey) return;
		event.preventDefault();
		zoom(Math.exp(Math.max(-60, Math.min(60, event.deltaY)) * 0.006), pointAt(event));
	}
	const WAYS: Record<string, readonly [number, number]> = {
		ArrowLeft: [-1, 0],
		ArrowRight: [1, 0],
		ArrowUp: [0, -1],
		ArrowDown: [0, 1]
	};
	function press(event: KeyboardEvent): void {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const way = WAYS[event.key];
		if (way)
			go({
				x: look.x + way[0] * view.width * 0.2,
				y: look.y + way[1] * view.height * 0.2,
				scale
			});
		else if (event.key === '+' || event.key === '=') zoom(1 / 1.3);
		else if (event.key === '-') zoom(1.3);
		else if (event.key === '0') showWhole();
		else return;
		event.preventDefault();
	}
	function showWhole(): void {
		session.section = '';
		session.overview = true;
		glide(fitOf(whole));
	}
	function jump(event: PointerEvent): void {
		event.stopPropagation();
		const chart = (event.currentTarget as Element).getBoundingClientRect();
		glide(
			within(
				{
					x: whole.x + ((event.clientX - chart.left) / chart.width) * whole.width,
					y: whole.y + ((event.clientY - chart.top) / chart.height) * whole.height,
					scale
				},
				whole
			)
		);
	}
</script>

<div class="stage">
	<div class="bar">
		{#if areas.length > 1}
			<div class="sections" role="group" aria-label={t('Sections of the drawing')}>
				<button type="button" aria-pressed={!inside && !cropped} onclick={showWhole}>
					{t('Whole circuit')}
				</button>
				{#each areas as area (area.name)}
					<button
						type="button"
						aria-pressed={session.section === area.name}
						onclick={() => {
							session.overview = false;
							session.frame = [];
							session.section = session.section === area.name ? '' : area.name;
						}}
					>
						{area.name}
					</button>
				{/each}
			</div>
		{/if}
		<div class="zoom" role="group" aria-label={t('Size of the drawing')}>
			<button type="button" aria-label={t('Smaller')} onclick={() => zoom(1.3)}>−</button>
			<button type="button" aria-label={t('Larger')} onclick={() => zoom(1 / 1.3)}>+</button>
			<button type="button" onclick={() => glide(fitOf(wanted))}>{t('Fit')}</button>
			<button type="button" class="tall" aria-pressed={tall} onclick={() => (tall = !tall)}>
				{t('Drawing only')}
			</button>
		</div>
	</div>
	<!-- The net strip and the source offer the parts and the nets to a keyboard. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="paper quiet-ink"
		class:cropped
		role="group"
		aria-label={t(
			'Drawing of the circuit. The arrow keys move it, plus and minus change its size, and 0 shows all of it.'
		)}
		tabindex="0"
		onkeydown={press}
		onwheel={wheel}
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
		{#if cropped}
			<!-- The arrow keys and the sections do the same for a keyboard. -->
			<svg
				class="chart"
				aria-hidden="true"
				viewBox={[whole.x, whole.y, whole.width, whole.height].join(' ')}
				style:aspect-ratio="{whole.width} / {whole.height}"
				onpointerdown={jump}
				onclick={(event) => event.stopPropagation()}
			>
				<path d={lab.wires.map((wire) => wire.d).join('')} />
				{#each session.nets.filter((net) => net.key === session.follow.followed) as net (net.key)}
					<path class="own" style={netStyle(net)} d={(paths.get(net.key) ?? []).join('')} />
				{/each}
				{#each lab.parts.filter((part) => part.kind !== 'junction') as part (part.id)}
					<rect x={part.box.x} y={part.box.y} width={part.box.width} height={part.box.height} />
				{/each}
				<rect class="here" x={view.x} y={view.y} width={view.width} height={view.height} />
			</svg>
		{/if}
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
		/* One row, so that the names leave the height to the drawing. */
		.sections {
			flex-wrap: nowrap;
			min-inline-size: 0;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.sections button {
			flex: none;
		}
		.bar button {
			min-block-size: 40px;
			min-inline-size: 40px;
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
	/* The page scrolls under a finger only while nothing of the drawing is out of sight. */
	.paper {
		touch-action: pan-y;
	}
	.paper.cropped {
		touch-action: none;
	}
	.paper:focus-visible {
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}
	.chart {
		position: absolute;
		inset: auto 8px 8px auto;
		inline-size: clamp(104px, 22%, 180px);
		block-size: auto;
		max-block-size: 40%;
		border: 1px solid var(--line-strong);
		border-radius: 4px;
		background: var(--bg-panel);
		cursor: pointer;
	}
	.chart path {
		stroke: var(--line-strong);
		stroke-width: 1px;
		vector-effect: non-scaling-stroke;
	}
	.chart .own {
		stroke: var(--net);
		stroke-width: 2px;
	}
	.chart rect {
		fill: var(--ink-mute);
		opacity: 0.55;
	}
	.chart .here {
		fill: color-mix(in srgb, var(--mark) 16%, transparent);
		stroke: var(--mark);
		stroke-width: 2px;
		vector-effect: non-scaling-stroke;
		opacity: 1;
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
	/* A part is lines with gaps, and a finger may land in one. */
	.ink :global([data-node-id]) {
		pointer-events: bounding-box;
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
