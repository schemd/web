<script lang="ts">
	import { onDestroy } from 'svelte';
	import { browser } from '$app/env';
	import { useLanguage } from '#lib/i18n/index.ts';
	import {
		measurePlateOverlays,
		projectLayerSvg,
		pulseSvgWires,
		type PlateOverlayGeometry
	} from '#lib/plotter-layers.ts';
	import type { EvidenceWire, PlotterEvidence } from '#lib/plotter-evidence.ts';

	const { t } = useLanguage();
	/* Pattern and marker IDs must be unique per bed: the home page, the docs
	   rail and the playground can each hold one. */
	const uid = $props.id();

	interface Props {
		/** Compiled schematic SVG markup from @schemd/core. */
		svg: string;
		/** Measured sheet width in schematic units (optional). */
		sheetWidth?: number | undefined;
		/** Measured sheet height in schematic units (optional). */
		sheetHeight?: number | undefined;
		/** Compile latency in milliseconds (shown on real-speed flash). */
		ms?: number | undefined;
		/**
		 * The compiler's record of the sheet, keep-outs, drafting, congestion and
		 * pins. Without it the plates fall back to what the drawing shows and say so.
		 */
		evidence?: PlotterEvidence | undefined;
		/** The source the drawing came from, so a callout can quote its line. */
		source?: string | undefined;
		/** Compiler stage scrubber: 0..300, where 300 is the finished drawing. */
		stage?: number;
		/** Show the drawing as its four plates in 3D. */
		exploded?: boolean;
		/** Show the drafting grid behind the flat drawing. */
		grid?: boolean;
		/** Attach data-hero-drawing / data-hero-stack so source tracing binds in 2D and 3D. */
		heroHost?: boolean;
		/** Run the pen plot once on first mount (never under reduced motion). */
		autoPlot?: boolean;
		/** Compact sizing for narrow sidebars like the docs rail. */
		compact?: boolean;
		/** Notify parent when the reader hovers a specific source line. */
		onfocusline?: (line: number | undefined) => void;
		/** Notify parent of the line the pen plot is drawing; undefined when it stops. */
		onplotline?: (line: number | undefined) => void;
	}

	let {
		svg,
		sheetWidth = undefined,
		sheetHeight = undefined,
		ms = undefined,
		evidence = undefined,
		source = undefined,
		stage = $bindable(300),
		exploded = $bindable(false),
		grid = false,
		heroHost = false,
		autoPlot = false,
		compact = false,
		onfocusline,
		onplotline
	}: Props = $props();

	let bedEl = $state<HTMLDivElement | undefined>();
	let svgHost = $state<HTMLDivElement | undefined>();
	let copperPlateHost = $state<HTMLDivElement | undefined>();
	let inkPlateHost = $state<HTMLDivElement | undefined>();
	let overlays = $state<PlateOverlayGeometry | undefined>();
	let carriageActive = $state(false);
	let railX = $state(50);
	let railY = $state(50);
	let hudText = $state('IDLE · PEN UP');
	let flashing = $state(false);
	let hasAutoPlotted = false;

	const DEFAULT_TILT_X = 54;
	const DEFAULT_SPIN_Z = -26;
	/* The rig is drawn at this scale when exploded; overlay text is sized
	   against it. */
	const RIG_SCALE = 0.7;
	const MAX_TILT = 84;
	let tiltX = $state(DEFAULT_TILT_X);
	let spinZ = $state(DEFAULT_SPIN_Z);
	let orbiting = $state(false);
	let orbitDrag:
		| {
				pointerId: number;
				startX: number;
				startY: number;
				baseTilt: number;
				baseSpin: number;
				moved: boolean;
				hitInteractive: boolean;
		  }
		| undefined;

	/* Plan looks straight down the stack, so the plates line up as the flat
	   drawing does; Section turns it edge-on to show the layers and the vias
	   between them, like a board's stack-up. */
	const VIEWS = [
		{ id: 'plan', label: 'Plan', tilt: 0, spin: 0 },
		{ id: 'angle', label: 'Angle', tilt: DEFAULT_TILT_X, spin: DEFAULT_SPIN_Z },
		{ id: 'section', label: 'Section', tilt: MAX_TILT, spin: 0 }
	] as const;

	function setView(tilt: number, spin: number): void {
		tiltX = tilt;
		spinZ = spin;
	}

	const clamp = (value: number, low: number, high: number): number =>
		Math.max(low, Math.min(high, value));

	/**
	 * Keep the plates mounted once Explode is opened so collapse animates back
	 * to z=0 before handing focus back to the live SVG.
	 */
	let stackMounted = $state(false);
	let stackExpanded = $state(false);
	let explodeRaf: number | undefined;

	$effect(() => {
		if (!browser) return;
		if (explodeRaf !== undefined) {
			cancelAnimationFrame(explodeRaf);
			explodeRaf = undefined;
		}
		if (exploded) {
			stackMounted = true;
			explodeRaf = requestAnimationFrame(() => {
				const canonicalSvg = svgHost?.querySelector('svg');
				if (canonicalSvg instanceof SVGSVGElement) {
					overlays = measurePlateOverlays(canonicalSvg);
				}
				stackExpanded = true;
				applyStageAll(stage);
				explodeRaf = undefined;
			});
		} else {
			stackExpanded = false;
		}
	});

	/* Prefixed clones of the compiled drawing for the two drawing plates. */
	const copperLayerSvg = $derived(stackMounted ? projectLayerSvg(svg, 'cu') : '');
	const inkLayerSvg = $derived(stackMounted ? projectLayerSvg(svg, 'ink') : '');

	/** The drawing's own view box, which every overlay shares so they register 1:1. */
	const viewBox = $derived.by(() => {
		const match = /viewBox="([^"]+)"/.exec(svg);
		const values = (match?.[1] ?? '')
			.trim()
			.split(/[\s,]+/)
			.map(Number);
		if (values.length !== 4 || values.some((value) => !Number.isFinite(value))) return undefined;
		const [x, y, width, height] = values as [number, number, number, number];
		if (width <= 0 || height <= 0) return undefined;
		return { x, y, width, height, attr: match![1]! };
	});

	/**
	 * Overlay text size in schematic units. On screen it is 12px on a wide bed
	 * and shrinks to 8px on a docs rail or a phone, where 12px callouts would
	 * cover the parts they name.
	 */
	const textSize = $derived.by(() => {
		const unit = overlays?.unit ?? 1;
		const drawnWidth = viewBox ? viewBox.width / unit : 720;
		return (unit * clamp(drawnWidth / 60, 8, 12)) / RIG_SCALE;
	});

	/*
	 * The scrubber's stage, as the plate the compiler is working on. Source is
	 * the sheet, Draft the placement plate, Route the copper and Ink the
	 * drawn parts. Plates above the current stage have not been made yet.
	 */
	const activePlate = $derived(stage >= 300 ? 4 : Math.min(3, Math.round(stage / 100)));
	function plateState(index: number): 'done' | 'active' | 'pending' {
		if (activePlate === 4 || index < activePlate) return 'done';
		return index === activePlate ? 'active' : 'pending';
	}

	const placedCounts = $derived.by(() => {
		const counts = { explicit: 0, relative: 0, drafted: 0 };
		for (const part of evidence?.parts ?? []) counts[part.placed] += 1;
		return counts;
	});
	const peakLoad = $derived(Math.max(0, ...(evidence?.congestion.map((cell) => cell.load) ?? [])));

	/** One arrow per part and the part it was placed against, labelled with the relation. */
	const relationLinks = $derived.by(() => {
		if (!evidence) return [];
		const byId = new Map(evidence.parts.map((part) => [part.id, part]));
		const links: { key: string; d: string; x: number; y: number; label: string; line: number }[] =
			[];
		for (const part of evidence.parts) {
			const byRef: Record<string, string[]> = {};
			for (const relation of part.relations) {
				(byRef[relation.ref] ??= []).push(
					relation.gap === undefined ? relation.kind : [relation.kind, relation.gap].join(' ')
				);
			}
			for (const [ref, words] of Object.entries(byRef)) {
				const from = byId.get(ref);
				if (!from) continue;
				links.push({
					key: `${part.id}<${ref}`,
					/* Joined from parts: a template with spaces would be collected
					   into the message catalogue as prose. */
					d: ['M', from.x, from.y, 'L', part.x, part.y].join(' '),
					x: (from.x + part.x) / 2,
					y: (from.y + part.y) / 2,
					label: words.join(' · '),
					line: part.line
				});
			}
		}
		return links;
	});

	/** Wires without a named net are their own net. */
	const netKey = (wire: EvidenceWire, index: number): string => wire.netId ?? `wire-${index}`;
	let hoverNet = $state<string | undefined>();
	const litWires = $derived(
		evidence && hoverNet !== undefined
			? evidence.wires.filter((wire, index) => netKey(wire, index) === hoverNet)
			: []
	);
	const litParts = $derived(new Set(litWires.flatMap((wire) => [wire.from.id, wire.to.id])));

	/** Callouts sit just off each part's keep-out, on the plate that draws the part. */
	const callouts = $derived(
		evidence
			? evidence.parts
					.filter((part) => part.line > 0)
					.map((part) => ({
						x: part.keepOut.x + part.keepOut.width + textSize * 0.2,
						y: part.keepOut.y,
						line: part.line
					}))
			: (overlays?.callouts.map((callout) => ({
					x: callout.x,
					y: callout.y - 10,
					line: callout.line
				})) ?? [])
	);

	const sourceLines = $derived(source?.split('\n') ?? []);
	let hoverSource = $state<string | undefined>();
	function describeLine(line: number): string {
		const text = (sourceLines[line - 1] ?? '').trim();
		const clipped = text.length > 64 ? `${text.slice(0, 63)}…` : text;
		return `L${String(line).padStart(2, '0')}${clipped ? ` · ${clipped}` : ''}`;
	}

	const percentX = (x: number): string =>
		viewBox ? `${(((x - viewBox.x) / viewBox.width) * 100).toFixed(3)}%` : '0';
	const percentY = (y: number): string =>
		viewBox ? `${(((y - viewBox.y) / viewBox.height) * 100).toFixed(3)}%` : '0';

	let plotRaf: number | undefined;
	let cancelPulse: (() => void) | undefined;

	function reducedMotion(): boolean {
		return browser && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function cancelAnimations(): void {
		if (plotRaf !== undefined) {
			cancelAnimationFrame(plotRaf);
			plotRaf = undefined;
			onplotline?.(undefined);
		}
		if (cancelPulse) {
			cancelPulse();
			cancelPulse = undefined;
		}
		carriageActive = false;
	}

	/** A plate's drawing, not one of the overlays that share its host. */
	function layerSvg(host: HTMLElement | undefined): SVGSVGElement | null {
		return host?.querySelector<SVGSVGElement>('.layer-svg svg') ?? null;
	}

	function queryWires(svgEl: SVGSVGElement): SVGPathElement[] {
		return Array.from(svgEl.querySelectorAll<SVGPathElement>('path.schematic-trace')).filter(
			(path) => path.getTotalLength() > 0
		);
	}

	function queryParts(svgEl: SVGSVGElement): SVGGElement[] {
		return Array.from(svgEl.querySelectorAll<SVGGElement>('.schematic-component, [data-node-id]'));
	}

	function moveCarriageToSvgPoint(svgEl: SVGSVGElement, x: number, y: number, line?: number): void {
		if (!bedEl) return;
		const ctm = svgEl.getScreenCTM();
		if (!ctm) return;
		const pt = svgEl.createSVGPoint();
		pt.x = x;
		pt.y = y;
		const screenPt = pt.matrixTransform(ctm);
		const bedRect = bedEl.getBoundingClientRect();
		if (bedRect.width <= 0 || bedRect.height <= 0) return;

		railX = Math.max(0, Math.min(100, ((screenPt.x - bedRect.left) / bedRect.width) * 100));
		railY = Math.max(0, Math.min(100, ((screenPt.y - bedRect.top) / bedRect.height) * 100));
		carriageActive = true;
		hudText =
			line !== undefined
				? `PEN DOWN · L${String(line).padStart(2, '0')} · (${Math.round(x)}, ${Math.round(y)})`
				: `PEN DOWN · (${Math.round(x)}, ${Math.round(y)})`;
	}

	/** Apply the stage scrubber (0..300) to one SVG. */
	function applyStageToSvg(svgEl: SVGSVGElement | null | undefined, val: number): void {
		if (!svgEl) return;

		const parts = queryParts(svgEl);
		const wires = queryWires(svgEl);
		const texts = Array.from(svgEl.querySelectorAll<SVGTextElement>('text'));

		/* Stage 0 -> 100: parts glide from the left drafting margin into drafted coordinates.
		   Use the independent CSS `translate` property so SVG `transform="translate(x y)"` stays intact. */
		const draftP = Math.max(0, Math.min(1, val / 100));
		for (let i = 0; i < parts.length; i += 1) {
			const part = parts[i]!;
			if (draftP >= 0.995) {
				part.style.translate = '';
				part.style.opacity = '';
			} else {
				const dx = Math.round(-(1 - draftP) * (76 + (i % 4) * 26));
				const dy = Math.round((1 - draftP) * ((i % 3) - 1) * 18);
				part.style.translate = `${dx}px ${dy}px`;
				part.style.opacity = (0.28 + 0.72 * draftP).toFixed(2);
			}
		}

		/* Stage 100 -> 200: orthogonal copper wires trace into place via stroke-dashoffset. */
		const routeP = Math.max(0, Math.min(1, (val - 100) / 100));
		/* Junction dots belong to routed nets, so they land with the copper, not before it. */
		for (const dot of svgEl.querySelectorAll<SVGElement>('.schematic-wire .schematic-node-fill')) {
			dot.style.opacity = routeP >= 0.995 ? '' : Math.max(0, routeP * 1.6 - 0.6).toFixed(2);
		}
		for (const wire of wires) {
			if (routeP >= 0.995) {
				wire.style.strokeDasharray = '';
				wire.style.strokeDashoffset = '';
				wire.style.opacity = '';
			} else {
				const len = wire.getTotalLength();
				wire.style.strokeDasharray = `${len}`;
				wire.style.strokeDashoffset = `${(len * (1 - routeP)).toFixed(2)}`;
				wire.style.opacity = routeP <= 0.01 ? '0' : '1';
			}
		}

		/* Stage 200 -> 300: ink sharpens typography and settles construction guides. */
		const inkP = Math.max(0, Math.min(1, (val - 200) / 100));
		for (const textEl of texts) {
			textEl.style.opacity = inkP >= 0.995 ? '' : (0.18 + 0.82 * inkP).toFixed(2);
		}
	}

	/** Keep the flat drawing and both drawing plates on the same stage. */
	function applyStageAll(val: number): void {
		applyStageToSvg(svgHost?.querySelector('svg'), val);
		if (stackMounted) {
			applyStageToSvg(layerSvg(copperPlateHost), val);
			applyStageToSvg(layerSvg(inkPlateHost), val);
		}
	}

	/** Trace every real wire path: in 2D with the XY carriage, or on the route plate in 3D. */
	export function plot(): void {
		if (!browser) return;
		cancelAnimations();
		stage = 300;
		applyStageAll(300);

		const svgEl = stackExpanded
			? layerSvg(copperPlateHost)
			: (svgHost?.querySelector('svg') ?? null);
		if (!svgEl) return;
		const wires = queryWires(svgEl);
		if (wires.length === 0 || reducedMotion()) {
			hudText = ms !== undefined ? `COMPILED · ${ms} ms` : 'IDLE · PEN UP';
			return;
		}

		const lengths = wires.map((w) => w.getTotalLength());
		const total = lengths.reduce((a, b) => a + b, 0);
		if (total <= 0) return;

		for (let i = 0; i < wires.length; i += 1) {
			wires[i]!.style.strokeDasharray = `${lengths[i]}`;
			wires[i]!.style.strokeDashoffset = `${lengths[i]}`;
		}

		const duration = Math.min(1800, Math.max(950, total * 0.65));
		const startedAt = performance.now();
		const is3d = stackExpanded;

		const tick = (now: number): void => {
			const progress = Math.min(1, (now - startedAt) / duration);
			let rem = progress * total;
			let activePt: DOMPoint | undefined;
			let activeLine: number | undefined;

			for (let i = 0; i < wires.length; i += 1) {
				const len = lengths[i]!;
				const drawn = Math.max(0, Math.min(len, rem));
				wires[i]!.style.strokeDashoffset = `${(len - drawn).toFixed(2)}`;
				if (drawn > 0 && drawn <= len) {
					activePt = wires[i]!.getPointAtLength(drawn);
					const rawLine = wires[i]!.closest('[data-source-line]')?.getAttribute('data-source-line');
					if (rawLine) activeLine = Number(rawLine);
				}
				rem -= len;
			}

			if (activePt) {
				if (is3d) {
					hudText =
						activeLine !== undefined
							? `PLOTTING 3D · L${String(activeLine).padStart(2, '0')} · (${Math.round(activePt.x)}, ${Math.round(activePt.y)})`
							: `PLOTTING 3D · (${Math.round(activePt.x)}, ${Math.round(activePt.y)})`;
				} else {
					moveCarriageToSvgPoint(svgEl, activePt.x, activePt.y, activeLine);
				}
			}
			onplotline?.(progress < 1 ? activeLine : undefined);

			if (progress < 1) {
				plotRaf = requestAnimationFrame(tick);
			} else {
				for (const w of wires) {
					w.style.strokeDasharray = '';
					w.style.strokeDashoffset = '';
				}
				plotRaf = undefined;
				carriageActive = false;
				hudText = ms !== undefined ? `PLOTTED · ${ms} ms CORE` : 'PLOTTED · PEN UP';
				pulse();
			}
		};

		plotRaf = requestAnimationFrame(tick);
	}

	/** Contrast human pen speed against the compiler's real sub-millisecond compile flash. */
	export function flashRealSpeed(): void {
		if (!browser) return;
		cancelAnimations();
		stage = 300;
		applyStageAll(300);
		flashing = false;
		queueMicrotask(() => {
			flashing = true;
			setTimeout(() => (flashing = false), 420);
		});
		hudText =
			ms !== undefined ? `REAL COMPILE: ${ms} ms (INSTANT)` : 'REAL COMPILE: < 1 ms (INSTANT)';
		pulse();
	}

	/** Send signal packets along every routed wire: flat, or on the route plate in 3D. */
	export function pulse(): void {
		if (!browser || reducedMotion()) return;
		if (cancelPulse) {
			cancelPulse();
			cancelPulse = undefined;
		}
		const svgEl = stackExpanded
			? layerSvg(copperPlateHost)
			: (svgHost?.querySelector('svg') ?? null);
		if (!svgEl) return;
		cancelPulse = pulseSvgWires(svgEl);
	}

	/* Keep stage projection and measured overlays in step with the scrubber and fresh compiles. */
	$effect(() => {
		const currentSvg = svg;
		const currentStage = stage;
		if (!browser || !currentSvg) return;
		queueMicrotask(() => {
			if (stackMounted) {
				const canonicalSvg = svgHost?.querySelector('svg');
				if (canonicalSvg instanceof SVGSVGElement) {
					overlays = measurePlateOverlays(canonicalSvg);
				}
			}
			applyStageAll(currentStage);
		});
	});

	/* Optional first-load pen plot (never under reduced motion). */
	$effect(() => {
		const currentSvg = svg;
		if (!browser || !autoPlot || hasAutoPlotted || !currentSvg) return;
		hasAutoPlotted = true;
		if (reducedMotion()) {
			hudText = ms !== undefined ? `COMPILED · ${ms} ms` : 'IDLE · PEN UP';
			return;
		}
		const timer = setTimeout(() => plot(), 180);
		return () => clearTimeout(timer);
	});

	onDestroy(() => {
		cancelAnimations();
		if (explodeRaf !== undefined) cancelAnimationFrame(explodeRaf);
	});

	function isInteractiveHit(target: EventTarget | null): boolean {
		const el = target instanceof Element ? target : null;
		return Boolean(
			el?.closest(
				'.schematic-trace, .schematic-wire, .schematic-component, [data-node-id], .callout-pill, .net-hit'
			)
		);
	}

	function onPointerOver(event: PointerEvent): void {
		if (orbiting) return;
		const target = event.target instanceof Element ? event.target : null;
		const raw = target?.closest('[data-source-line]')?.getAttribute('data-source-line');
		onfocusline?.(raw ? Number(raw) : undefined);
		hoverNet = target?.closest('[data-net]')?.getAttribute('data-net') ?? undefined;
		const callout = target?.closest('[data-callout-line]')?.getAttribute('data-callout-line');
		hoverSource = callout ? describeLine(Number(callout)) : undefined;
	}

	function onRigLeave(): void {
		onfocusline?.(undefined);
		hoverNet = undefined;
		hoverSource = undefined;
	}

	function onBedPointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest('button')) return;

		if (!stackExpanded) {
			if (isInteractiveHit(target)) pulse();
			return;
		}

		orbitDrag = {
			pointerId: event.pointerId,
			startX: event.clientX,
			startY: event.clientY,
			baseTilt: tiltX,
			baseSpin: spinZ,
			moved: false,
			hitInteractive: isInteractiveHit(target)
		};
		bedEl?.setPointerCapture?.(event.pointerId);
	}

	function onBedPointerMove(event: PointerEvent): void {
		if (!orbitDrag || orbitDrag.pointerId !== event.pointerId) return;
		const dx = event.clientX - orbitDrag.startX;
		const dy = event.clientY - orbitDrag.startY;
		if (!orbitDrag.moved && Math.hypot(dx, dy) >= 4) {
			orbitDrag.moved = true;
			orbiting = true;
			onRigLeave();
		}
		if (!orbitDrag.moved) return;
		tiltX = clamp(orbitDrag.baseTilt - dy * 0.34, 0, MAX_TILT);
		spinZ = clamp(orbitDrag.baseSpin - dx * 0.36, -120, 120);
		hudText = `ORBIT ${Math.round(tiltX)}° / ${Math.round(spinZ)}°`;
	}

	function onBedPointerUp(event: PointerEvent): void {
		if (!orbitDrag || orbitDrag.pointerId !== event.pointerId) return;
		const drag = orbitDrag;
		orbitDrag = undefined;
		orbiting = false;
		if (bedEl?.hasPointerCapture?.(event.pointerId)) {
			bedEl.releasePointerCapture(event.pointerId);
		}
		if (!drag.moved && drag.hitInteractive) {
			pulse();
		}
	}

	/** Arrow keys turn and tilt the stack; Shift takes bigger steps; Home resets. */
	function onBedKeydown(event: KeyboardEvent): void {
		if (!stackExpanded || event.target !== bedEl) return;
		const step = event.shiftKey ? 15 : 5;
		switch (event.key) {
			case 'ArrowLeft':
				spinZ = clamp(spinZ + step, -120, 120);
				break;
			case 'ArrowRight':
				spinZ = clamp(spinZ - step, -120, 120);
				break;
			case 'ArrowUp':
				tiltX = clamp(tiltX + step, 0, MAX_TILT);
				break;
			case 'ArrowDown':
				tiltX = clamp(tiltX - step, 0, MAX_TILT);
				break;
			case 'Home':
				setView(DEFAULT_TILT_X, DEFAULT_SPIN_Z);
				break;
			default:
				return;
		}
		event.preventDefault();
		hudText = `ORBIT ${Math.round(tiltX)}° / ${Math.round(spinZ)}°`;
	}
</script>

<!-- The bed is tabbable only while exploded, and then its role is
     application: the check cannot see that the two travel together. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
	bind:this={bedEl}
	class="plotter-bed"
	class:compact
	class:flashing
	class:orbiting
	class:exploded={stackExpanded}
	class:show-grid={(grid || stage < 260) && !stackExpanded}
	role={stackExpanded ? 'application' : undefined}
	tabindex={stackExpanded ? 0 : undefined}
	aria-label={stackExpanded
		? t('Drawing in layers. Arrow keys turn and tilt the stack; Home resets it.')
		: undefined}
	onpointerdown={onBedPointerDown}
	onpointermove={onBedPointerMove}
	onpointerup={onBedPointerUp}
	onpointercancel={onBedPointerUp}
	onkeydown={onBedKeydown}
>
	{#if flashing && !stackExpanded}
		<div class="flash-veil" aria-hidden="true"></div>
	{/if}

	<div class="iso-scene" class:exploded={stackExpanded}>
		<!-- Hover here only mirrors the source line a reader points at; the
		     same lines are reachable from the source list and the net buttons. -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="iso-rig"
			style:--tilt-x={`${tiltX}deg`}
			style:--spin-z={`${spinZ}deg`}
			data-hero-stack={heroHost ? '' : undefined}
			onpointerover={onPointerOver}
			onpointerleave={onRigLeave}
		>
			<!-- The live drawing: in flow so the bed never changes height, and the
			     only interactive copy while flat. -->
			<div
				bind:this={svgHost}
				class="canonical-host"
				class:split-active={stackExpanded}
				role="region"
				aria-label={t('Compiled schematic preview')}
				data-hero-drawing={heroHost ? '' : undefined}
				data-schematic-host
			>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
				{@html svg}
			</div>

			{#if stackMounted}
				<!-- Plate 01: the sheet the fence gave or the compiler measured, and
				     the keep-out the router steers every wire around. -->
				<div class="acetate-plate plate-0" data-state={plateState(0)} aria-hidden="true">
					<span class="plate-tag">
						{evidence ? t('01 · Sheet & keep-outs') : t('01 · Sheet & parts')}
					</span>
					{#if viewBox}
						<svg
							class="overlay-svg clipped"
							viewBox={viewBox.attr}
							preserveAspectRatio="xMidYMid meet"
						>
							<defs>
								<pattern
									id={`${uid}-hatch`}
									width={textSize * 0.6}
									height={textSize * 0.6}
									patternUnits="userSpaceOnUse"
									patternTransform="rotate(45)"
								>
									<line class="hatch-line" x1="0" y1="0" x2="0" y2={textSize * 0.6} />
								</pattern>
							</defs>
							{#if evidence}
								{@const sheet = evidence.sheet}
								{@const margin = evidence.margin}
								<rect
									class="sheet-edge"
									x={sheet.x}
									y={sheet.y}
									width={sheet.width}
									height={sheet.height}
								/>
								{#if evidence.bounds === 'auto'}
									<rect
										class="sheet-margin"
										x={sheet.x + margin}
										y={sheet.y + margin}
										width={Math.max(0, sheet.width - margin * 2)}
										height={Math.max(0, sheet.height - margin * 2)}
									/>
									<path
										class="dim-line"
										d={`M ${sheet.x} ${sheet.y + sheet.height / 2} h ${margin}`}
									/>
									<text
										class="dim-text"
										x={sheet.x + margin / 2}
										y={sheet.y + sheet.height / 2 - textSize * 0.4}
										font-size={textSize * 0.8}
										text-anchor="middle"
									>
										{margin}
									</text>
								{/if}
								{#each evidence.parts as part (part.id)}
									<rect
										class="keep-out"
										data-source-line={part.line || undefined}
										x={part.keepOut.x}
										y={part.keepOut.y}
										width={part.keepOut.width}
										height={part.keepOut.height}
										fill={`url(#${uid}-hatch)`}
									/>
								{/each}
							{:else if overlays}
								{#each overlays.footprints as fp, i (i)}
									<rect
										class="footprint-box"
										data-source-line={fp.line}
										x={fp.x}
										y={fp.y}
										width={fp.width}
										height={fp.height}
									/>
								{/each}
							{/if}
						</svg>
					{/if}
					{#if evidence}
						<span class="plate-chip tabular">
							{evidence.bounds === 'auto'
								? t('{0}×{1} · measured, {2}u margin', [
										evidence.sheet.width,
										evidence.sheet.height,
										evidence.margin
									])
								: t('{0}×{1} · fixed sheet', [evidence.sheet.width, evidence.sheet.height])}
						</span>
					{:else if sheetWidth && sheetHeight}
						<span class="plate-chip tabular">{sheetWidth}×{sheetHeight}</span>
					{/if}
				</div>

				<!-- Plate 02: where each part was put, and how. Pinned parts were
				     written `at (x, y)`; numbered ones were placed by the compiler in
				     that order, against the part their arrow starts from. -->
				<div class="acetate-plate plate-1" data-state={plateState(1)} aria-hidden="true">
					<span class="plate-tag">{t('02 · Draft')}</span>
					{#if viewBox}
						<svg class="overlay-svg" viewBox={viewBox.attr} preserveAspectRatio="xMidYMid meet">
							<defs>
								<marker
									id={`${uid}-arrow`}
									viewBox="0 0 8 8"
									refX="7"
									refY="4"
									markerWidth="6"
									markerHeight="6"
									orient="auto"
								>
									<path class="arrow-head" d="M 0 0 L 8 4 L 0 8 z" />
								</marker>
							</defs>
							{#if evidence}
								{#each relationLinks as link (link.key)}
									<g class="relation" data-source-line={link.line || undefined}>
										<path class="relation-line" d={link.d} marker-end={`url(#${uid}-arrow)`} />
										<text
											class="relation-text"
											x={link.x}
											y={link.y - textSize * 0.35}
											font-size={textSize * 0.8}
											text-anchor="middle"
										>
											{link.label}
										</text>
									</g>
								{/each}
								{#each evidence.parts as part (part.id)}
									{@const arm = textSize * 0.7}
									<g
										class="anchor"
										class:pinned={part.placed === 'explicit'}
										data-source-line={part.line || undefined}
									>
										<path
											class="anchor-cross"
											d={`M ${part.x - arm} ${part.y} H ${part.x + arm} M ${part.x} ${part.y - arm} V ${part.y + arm}`}
										/>
										{#if part.order !== undefined}
											<circle
												class="order-badge"
												cx={part.keepOut.x}
												cy={part.keepOut.y}
												r={textSize * 0.75}
											/>
											<text
												class="order-text"
												x={part.keepOut.x}
												y={part.keepOut.y}
												font-size={textSize * 0.85}
												text-anchor="middle"
												dominant-baseline="central"
											>
												{part.order}
											</text>
										{:else}
											<rect
												class="pin-mark"
												x={part.x - arm * 0.35}
												y={part.y - arm * 0.35}
												width={arm * 0.7}
												height={arm * 0.7}
											/>
										{/if}
									</g>
								{/each}
							{:else if overlays}
								{#each overlays.footprints as fp, i (i)}
									<path
										class="anchor-cross"
										data-source-line={fp.line}
										d={`M ${fp.cx - 5} ${fp.cy} H ${fp.cx + 5} M ${fp.cx} ${fp.cy - 5} V ${fp.cy + 5}`}
									/>
								{/each}
							{/if}
						</svg>
					{/if}
					{#if evidence}
						<span class="plate-chip tabular">
							{t('{0} pinned · {1} relative · {2} drafted', [
								placedCounts.explicit,
								placedCounts.relative,
								placedCounts.drafted
							])}
						</span>
					{/if}
				</div>

				<!-- Plate 03: the routed copper over the router's own 64-unit cells,
				     shaded by how many wire spans each one carried. -->
				<div
					bind:this={copperPlateHost}
					class="acetate-plate plate-2 layer-copper"
					class:net-focus={litWires.length > 0}
					data-state={plateState(2)}
					aria-hidden="true"
				>
					<span class="plate-tag">{t('03 · Route')}</span>
					{#if evidence && viewBox}
						<svg
							class="overlay-svg clipped"
							viewBox={viewBox.attr}
							preserveAspectRatio="xMidYMid meet"
						>
							<defs>
								<pattern
									id={`${uid}-cells`}
									width={evidence.cell}
									height={evidence.cell}
									patternUnits="userSpaceOnUse"
								>
									<path class="cell-line" d={`M ${evidence.cell} 0 H 0 V ${evidence.cell}`} />
								</pattern>
							</defs>
							<rect
								class="cell-grid"
								x={viewBox.x}
								y={viewBox.y}
								width={viewBox.width}
								height={viewBox.height}
								fill={`url(#${uid}-cells)`}
							/>
							{#each evidence.congestion as cell (`${cell.x},${cell.y}`)}
								<rect
									class="heat"
									x={cell.x}
									y={cell.y}
									width={evidence.cell}
									height={evidence.cell}
									opacity={0.05 + 0.22 * (cell.load / Math.max(1, peakLoad))}
								/>
							{/each}
						</svg>
					{/if}
					<div class="layer-svg">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- prefixed clone of compiler output -->
						{@html copperLayerSvg}
					</div>
					{#if evidence && viewBox}
						<svg class="overlay-svg" viewBox={viewBox.attr} preserveAspectRatio="xMidYMid meet">
							{#each evidence.wires as wire, index (index)}
								{#if wire.ripped}
									<path class="ripped" d={wire.d} />
								{/if}
							{/each}
							{#each litWires as wire, index (index)}
								<path class="net-lit" d={wire.d} />
							{/each}
							{#each evidence.wires as wire, index (index)}
								<path
									class="net-hit"
									d={wire.d}
									data-net={netKey(wire, index)}
									data-source-line={wire.line}
								/>
							{/each}
						</svg>
						<span class="plate-chip tabular">
							{t('Peak load {0} · {1} ripped up', [peakLoad, evidence.rippedUp.length])}
						</span>
					{/if}
				</div>

				<!-- Plate 04: the parts and their text as drawn, in their own colours,
				     with a callout naming the source line of each. -->
				<div
					bind:this={inkPlateHost}
					class="acetate-plate plate-3 layer-ink"
					data-state={plateState(3)}
					aria-hidden="true"
				>
					<span class="plate-tag">{t('04 · Ink')}</span>
					<div class="layer-svg">
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- prefixed clone of compiler output -->
						{@html inkLayerSvg}
					</div>
					{#if viewBox}
						<svg class="overlay-svg" viewBox={viewBox.attr} preserveAspectRatio="xMidYMid meet">
							{#if evidence}
								{#each evidence.parts.filter((part) => litParts.has(part.id)) as part (part.id)}
									<rect
										class="part-lit"
										x={part.keepOut.x}
										y={part.keepOut.y}
										width={part.keepOut.width}
										height={part.keepOut.height}
										rx={textSize * 0.3}
									/>
								{/each}
							{/if}
							{#each callouts as callout (`${callout.line}:${callout.x}:${callout.y}`)}
								<g
									class="callout-pill"
									data-source-line={callout.line}
									data-callout-line={callout.line}
								>
									<rect
										x={callout.x}
										y={callout.y}
										width={textSize * 2.6}
										height={textSize * 1.45}
										rx={textSize * 0.3}
									/>
									<text
										x={callout.x + textSize * 1.3}
										y={callout.y + textSize * 0.75}
										font-size={textSize * 0.85}
										text-anchor="middle"
										dominant-baseline="central"
									>
										{`L${String(callout.line).padStart(2, '0')}`}
									</text>
								</g>
							{/each}
						</svg>
					{/if}
				</div>

				<!-- Vias: from each wire's end on the route plate up to the pin it
				     lands on in the ink plate. The pins are the compiler's port points. -->
				{#if evidence && viewBox}
					<div
						class="via-layer"
						class:net-focus={litWires.length > 0}
						data-state={activePlate === 4 ? 'done' : 'pending'}
						aria-hidden="true"
					>
						{#each evidence.wires as wire, index (index)}
							{@const lit = netKey(wire, index) === hoverNet}
							<span
								class="via"
								class:lit
								data-source-line={wire.line}
								style:left={percentX(wire.from.x)}
								style:top={percentY(wire.from.y)}
							></span>
							<span
								class="via"
								class:lit
								data-source-line={wire.line}
								style:left={percentX(wire.to.x)}
								style:top={percentY(wire.to.y)}
							></span>
						{/each}
					</div>
				{/if}
			{/if}
		</div>
	</div>

	<!-- Mechanical XY Plotter Carriage Rails -->
	<div
		class="rail-v"
		class:active={carriageActive}
		style:left={`${railX}%`}
		aria-hidden="true"
	></div>
	<div
		class="rail-h"
		class:active={carriageActive}
		style:top={`${railY}%`}
		aria-hidden="true"
	></div>
	<div
		class="carriage"
		class:active={carriageActive}
		style:left={`${railX}%`}
		style:top={`${railY}%`}
		aria-hidden="true"
	>
		<span class="nib"></span>
	</div>

	{#if !compact}
		<div class="plotter-hud tabular" aria-hidden="true">
			<span>{hoverSource ?? hudText}</span>
			{#if sheetWidth && sheetHeight && hoverSource === undefined}
				<span>· {sheetWidth}×{sheetHeight}</span>
			{/if}
		</div>
	{/if}

	{#if stackExpanded}
		<div class="orbit-hud" role="group" aria-label={t('View the layers from')}>
			{#each VIEWS as view (view.id)}
				<button
					type="button"
					aria-pressed={Math.abs(tiltX - view.tilt) < 0.5 && Math.abs(spinZ - view.spin) < 0.5}
					onclick={() => setView(view.tilt, view.spin)}
				>
					{t(view.label)}
				</button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.plotter-bed {
		position: relative;
		display: grid;
		align-items: center;
		min-block-size: 360px;
		padding: var(--space-5);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		background: var(--wash);
		overflow: hidden;
		transition:
			background-color var(--dur-med) var(--ease-precise),
			padding var(--dur-med) var(--ease-precise);

		&.compact {
			min-block-size: 200px;
			padding: var(--space-3);
		}

		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 2px;
		}

		/* A phone-width drawing is short; a fixed floor would leave it floating. */
		@media (max-width: 720px) {
			min-block-size: 240px;
			padding: var(--space-3);
		}
	}

	.plotter-bed.show-grid {
		background-image:
			linear-gradient(
				to right,
				color-mix(in srgb, var(--line) 42%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--line) 42%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to right,
				color-mix(in srgb, var(--line) 74%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--line) 74%, transparent) 1px,
				transparent 1px
			);
		background-size:
			20px 20px,
			20px 20px,
			100px 100px,
			100px 100px;
	}

	.flash-veil {
		position: absolute;
		inset: 0;
		z-index: 20;
		background: color-mix(in srgb, var(--mark) 35%, transparent);
		pointer-events: none;
		animation: plotter-flash 360ms ease-out forwards;
	}

	.iso-scene {
		perspective: 1500px;
		transform-style: preserve-3d;
		inline-size: 100%;
	}

	.iso-rig {
		position: relative;
		transform-style: preserve-3d;
		transition: transform 720ms cubic-bezier(0.22, 1, 0.36, 1);
		transform: translateY(0) rotateX(0deg) rotateZ(0deg) scale(1);
	}

	/* The bed keeps its padding when exploded: the canonical drawing stays in
	   flow (transparent) and holds the height, so nothing below it jumps. */
	.plotter-bed.exploded {
		overflow: visible;
		cursor: grab;
		user-select: none;
		/* A vertical swipe still scrolls the page on a phone; a sideways drag
		   turns the stack, and the view buttons cover tilt. */
		touch-action: pan-y;

		&.orbiting {
			cursor: grabbing;

			& .iso-rig {
				transition: none;
			}
		}

		& .iso-rig {
			transform: translateY(-3%) rotateX(var(--tilt-x, 54deg)) rotateZ(var(--spin-z, -26deg))
				scale(0.7);
		}
	}

	.canonical-host {
		position: relative;
		z-index: 2;
		transition: opacity 220ms ease;

		&.split-active {
			opacity: 0;
			pointer-events: none;
		}

		& :global(figure) {
			margin: 0;
		}

		& :global(figcaption) {
			display: none;
		}

		/* The bed already paints the sheet colour; an opaque surface rect would
		   hide the construction grid that shows through during early stages. */
		& :global(.schematic-surface) {
			fill: transparent;
		}

		& :global(svg) {
			display: block;
			inline-size: 100%;
			block-size: auto;
			overflow: visible;
		}

		& :global(.schematic-component),
		& :global([data-node-id]) {
			transition:
				translate 420ms cubic-bezier(0.22, 1, 0.36, 1),
				opacity 220ms ease;
		}

		& :global([data-source-line]) {
			cursor: pointer;
			transition:
				opacity var(--dur-fast) var(--ease-precise),
				filter var(--dur-fast) var(--ease-precise);
		}
	}

	/* ---------- The four plates ---------- */
	.acetate-plate {
		--z: 0;
		--lift: 0;
		position: absolute;
		inset: 0;
		border-radius: var(--radius-md);
		border: 1px solid transparent;
		background: transparent;
		pointer-events: none;
		opacity: 0;
		transform: translateZ(0);
		transition:
			transform 720ms cubic-bezier(0.22, 1, 0.36, 1),
			box-shadow 720ms cubic-bezier(0.22, 1, 0.36, 1),
			border-color 360ms ease,
			background-color 360ms ease,
			opacity 240ms ease;
	}

	/* Evenly spaced plates. The gap has to be wide enough that each sheet reads
	   as its own layer at the default tilt; tighter, the stack looks like one
	   blurred drawing. */
	.iso-scene {
		--plate-gap: 56px;
	}

	.compact .iso-scene {
		--plate-gap: 34px;
	}

	@media (max-width: 720px) {
		.iso-scene {
			--plate-gap: 36px;
		}
	}

	.iso-scene.exploded .acetate-plate {
		opacity: 1;
		border-color: color-mix(in srgb, var(--line-strong) 85%, transparent);
		background: color-mix(in srgb, var(--bg-raised) 14%, transparent);
		box-shadow:
			inset 0 1px 0 color-mix(in srgb, var(--ink) 8%, transparent),
			0 20px 34px -18px rgb(0 0 0 / 0.28);
		transform: translateZ(calc(var(--plate-gap) * (var(--z) + var(--lift))));
	}

	.plate-0 {
		--z: -1.5;
	}

	.plate-1 {
		--z: -0.5;
	}

	.plate-2 {
		--z: 0.5;
	}

	.plate-3 {
		--z: 1.5;
	}

	.iso-scene.exploded .plate-0 {
		background: color-mix(in srgb, var(--bg-inset) 62%, transparent);
	}

	/* The scrubber's current stage lifts its plate; plates the compiler has
	   not reached yet are only an outline. */
	.iso-scene.exploded .acetate-plate[data-state='active'] {
		--lift: 0.3;
		border-color: var(--accent);
	}

	.iso-scene.exploded .acetate-plate[data-state='pending'] {
		opacity: 0.16;
	}

	/* Real-speed flash on the plates */
	.plotter-bed.flashing.exploded .acetate-plate {
		border-color: var(--mark);
		background: color-mix(in srgb, var(--mark) 22%, transparent);
		box-shadow:
			0 0 0 1px var(--mark),
			0 22px 38px -14px color-mix(in srgb, var(--mark) 45%, transparent);
	}

	/* Overlays share the drawing's view box, so they register with it 1:1. */
	.overlay-svg {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		display: block;
		overflow: visible;
		pointer-events: none;

		&.clipped {
			overflow: hidden;
		}
	}

	/* Quiet on purpose: on a cropped view the sheet's edge can sit on the
	   plate's own border. The margin inside it is the measured part. */
	.sheet-edge {
		fill: none;
		stroke: color-mix(in srgb, var(--ink-mute) 55%, transparent);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}

	.sheet-margin {
		fill: none;
		stroke: color-mix(in srgb, var(--accent) 45%, transparent);
		stroke-width: 1;
		stroke-dasharray: 5 4;
		vector-effect: non-scaling-stroke;
	}

	.dim-line {
		fill: none;
		stroke: var(--accent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	.dim-text,
	.relation-text {
		fill: var(--accent);
		font-family: var(--font-mono);
		stroke: var(--bg);
		stroke-width: 3px;
		paint-order: stroke;
	}

	.hatch-line {
		stroke: color-mix(in srgb, var(--ink-mute) 50%, transparent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	.keep-out {
		stroke: color-mix(in srgb, var(--ink-mute) 70%, transparent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
		transition: opacity var(--dur-fast) var(--ease-precise);
	}

	/* Without evidence these are drawn extents, so they are outlines only. */
	.footprint-box {
		fill: none;
		stroke: color-mix(in srgb, var(--ink-mute) 60%, transparent);
		stroke-width: 1;
		stroke-dasharray: 3 3;
		vector-effect: non-scaling-stroke;
	}

	.anchor-cross {
		fill: none;
		stroke: var(--accent);
		stroke-width: 1.2;
		vector-effect: non-scaling-stroke;
	}

	.pin-mark {
		fill: var(--bg-raised);
		stroke: var(--accent);
		stroke-width: 1.5;
		vector-effect: non-scaling-stroke;
	}

	.order-badge {
		fill: var(--accent);
	}

	.order-text {
		fill: var(--bg);
		font-family: var(--font-mono);
		font-weight: 700;
	}

	.relation-line {
		fill: none;
		stroke: var(--accent);
		stroke-width: 1.2;
		stroke-dasharray: 4 3;
		vector-effect: non-scaling-stroke;
	}

	.arrow-head {
		fill: var(--accent);
	}

	.cell-line {
		fill: none;
		stroke: color-mix(in srgb, var(--line-strong) 70%, transparent);
		stroke-width: 1;
		vector-effect: non-scaling-stroke;
	}

	.heat {
		fill: var(--mark);
	}

	.ripped {
		fill: none;
		stroke: var(--danger, #c0392b);
		stroke-width: 6;
		stroke-opacity: 0.35;
		vector-effect: non-scaling-stroke;
	}

	.net-lit {
		fill: none;
		stroke: var(--mark);
		stroke-width: 7;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
		filter: drop-shadow(0 0 2px var(--ink));
	}

	/* A wide transparent stroke along each wire, so a net is easy to point at. */
	.net-hit {
		fill: none;
		stroke: transparent;
		stroke-width: 12;
		vector-effect: non-scaling-stroke;
		pointer-events: stroke;
		cursor: pointer;
	}

	.part-lit {
		fill: color-mix(in srgb, var(--mark) 22%, transparent);
		stroke: var(--mark);
		stroke-width: 2;
		vector-effect: non-scaling-stroke;
	}

	.callout-pill {
		pointer-events: auto;
		cursor: pointer;
		transition:
			opacity var(--dur-fast) var(--ease-precise),
			filter var(--dur-fast) var(--ease-precise);

		& rect {
			fill: var(--bg-raised);
			stroke: var(--accent);
			stroke-width: 1;
			vector-effect: non-scaling-stroke;
		}

		& text {
			fill: var(--accent);
			font-family: var(--font-mono);
			font-weight: 700;
			stroke: none;
		}

		&:hover rect {
			fill: var(--accent);
		}

		&:hover text {
			fill: var(--bg);
		}
	}

	/* Plate name, on the bottom-left edge where it never covers a part. */
	.plate-tag,
	.plate-chip {
		position: absolute;
		inset-block-end: 0.45rem;
		z-index: 4;
		padding: 0.1rem 0.42rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-tag);
		background: color-mix(in srgb, var(--bg-raised) 94%, transparent);
		font-family: var(--font-mono);
		font-size: 0.7rem;
		pointer-events: none;
		opacity: 0;
		transition: opacity 320ms ease;
	}

	.plate-tag {
		inset-inline-start: 0.55rem;
		color: var(--ink);
		font-weight: 600;
		letter-spacing: 0.03em;
		text-transform: uppercase;
	}

	/* What the compiler reports for this plate, on the opposite edge. */
	.plate-chip {
		inset-inline-end: 0.6rem;
		color: var(--ink-mute);
	}

	.iso-scene.exploded :is(.plate-tag, .plate-chip) {
		opacity: 1;
	}

	/* A narrow rail or a phone has room for the plate names only. */
	.compact .plate-chip {
		display: none;
	}

	@media (max-width: 720px) {
		.plate-chip {
			display: none;
		}
	}

	/* The plates' drawings, aligned 1:1 with the canonical host. */
	.layer-svg {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transition: opacity var(--dur-fast) var(--ease-precise);

		& :global(figure) {
			margin: 0;
			inline-size: 100%;
			block-size: 100%;
		}

		& :global(figcaption) {
			display: none;
		}

		& :global(svg) {
			display: block;
			inline-size: 100%;
			block-size: 100%;
			overflow: visible;
		}

		& :global(.schematic-surface),
		& :global(.schematic-grid),
		& :global(.schematic-glow-layer),
		& :global(.schematic-port-hotspot) {
			display: none !important;
		}

		& :global([data-source-line]) {
			pointer-events: auto;
			cursor: pointer;
			transition:
				opacity var(--dur-fast) var(--ease-precise),
				filter var(--dur-fast) var(--ease-precise);
		}

		& :global(.schematic-component),
		& :global([data-node-id]) {
			transition:
				translate 420ms cubic-bezier(0.22, 1, 0.36, 1),
				opacity 220ms ease,
				filter var(--dur-fast) var(--ease-precise);
		}
	}

	/* Plate 03: routed copper and junction dots only. */
	.layer-copper {
		& :global(.schematic-component),
		& :global(.schematic-wire-label),
		& :global(.schematic-annotation),
		& :global(text) {
			display: none !important;
		}

		/* Tracing a net: the rest of the copper steps back. */
		&.net-focus .layer-svg {
			opacity: 0.25;
		}
	}

	/* Plate 04: the parts and their text, in the colours they were drawn in.
	   The wires and their junction dots live on the route plate. */
	.layer-ink {
		& :global(.schematic-wire),
		& :global(.schematic-trace),
		& :global([data-connection-index]),
		& :global(.schematic-node-fill:not(.schematic-component *)) {
			display: none !important;
		}

		& :global(text) {
			stroke: var(--bg);
			stroke-width: 2.5px;
			paint-order: stroke;
		}
	}

	/* ---------- Vias ---------- */
	.via-layer {
		position: absolute;
		inset: 0;
		pointer-events: none;
		transform-style: preserve-3d;
		opacity: 0;
		transition:
			transform 720ms cubic-bezier(0.22, 1, 0.36, 1),
			opacity 240ms ease;
	}

	.iso-scene.exploded .via-layer {
		transform: translateZ(calc(var(--plate-gap) * 0.5));

		&[data-state='done'] {
			opacity: 1;
		}
	}

	/* Each via stands on the route plate at a wire's end and rises one plate
	   gap to the pin above it. */
	.via {
		position: absolute;
		inline-size: 1.5px;
		block-size: var(--plate-gap);
		margin-inline-start: -0.75px;
		background: color-mix(in srgb, var(--accent) 55%, transparent);
		transform-origin: top center;
		transform: rotateX(90deg);
		transition:
			background-color var(--dur-fast) var(--ease-precise),
			opacity var(--dur-fast) var(--ease-precise);

		&.lit {
			inline-size: 3px;
			margin-inline-start: -1.5px;
			background: var(--mark);
			box-shadow: 0 0 0 1px var(--ink);
		}
	}

	.via-layer.net-focus .via:not(.lit) {
		opacity: 0.2;
	}

	/* ---------- Mechanical XY Plotter Carriage ---------- */
	.rail-v,
	.rail-h {
		position: absolute;
		pointer-events: none;
		z-index: 12;
		opacity: 0;
		transition: opacity 220ms ease;

		&.active {
			opacity: 0.72;
		}
	}

	.rail-v {
		inset-block: 0;
		inline-size: 1px;
		background: color-mix(in srgb, var(--accent) 52%, transparent);
	}

	.rail-h {
		inset-inline: 0;
		block-size: 1px;
		background: color-mix(in srgb, var(--accent) 52%, transparent);
	}

	.carriage {
		position: absolute;
		z-index: 14;
		inline-size: 1.5rem;
		block-size: 1.5rem;
		margin-inline-start: -0.75rem;
		margin-block-start: -0.75rem;
		border: 1.5px solid var(--accent);
		border-radius: 3px;
		background: color-mix(in srgb, var(--bg-raised) 88%, transparent);
		display: grid;
		place-items: center;
		pointer-events: none;
		opacity: 0;
		transition: opacity 200ms ease;

		&.active {
			opacity: 1;
		}

		& .nib {
			inline-size: 6px;
			block-size: 6px;
			border-radius: 50%;
			background: var(--mark);
			box-shadow: 0 0 0 1.5px var(--ink);
		}
	}

	.plotter-hud {
		position: absolute;
		inset-block-end: var(--space-2);
		inset-inline-start: var(--space-3);
		z-index: 10;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		max-inline-size: calc(100% - 14rem);
		padding: 0.12rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-tag);
		background: color-mix(in srgb, var(--bg-raised) 90%, transparent);
		color: var(--ink-mute);
		font-family: var(--font-mono);
		font-size: 0.72rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		pointer-events: none;
	}

	/* A phone-width bed has room for one readout; while exploded, the view
	   buttons are the one that matters. */
	@media (max-width: 720px) {
		.plotter-bed.exploded .plotter-hud {
			display: none;
		}
	}

	.orbit-hud {
		position: absolute;
		inset-block-end: var(--space-2);
		inset-inline-end: var(--space-3);
		z-index: 10;
		display: inline-flex;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-tag);
		background: color-mix(in srgb, var(--bg-raised) 94%, transparent);
		font-family: var(--font-mono);
		font-size: 0.72rem;

		& button {
			min-block-size: 24px;
			padding: 0.1rem 0.5rem;
			color: var(--ink-mute);
			font: inherit;
			cursor: pointer;

			& + button {
				border-inline-start: 1px solid var(--line);
			}

			&:hover {
				color: var(--ink);
			}

			&[aria-pressed='true'] {
				background: var(--mark);
				color: var(--mark-ink);
			}
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.iso-rig,
		.acetate-plate,
		.via-layer,
		.via,
		.layer-svg,
		.canonical-host :global(.schematic-component),
		.canonical-host :global([data-node-id]),
		.layer-svg :global(.schematic-component),
		.layer-svg :global([data-node-id]) {
			transition: none !important;
		}
	}
</style>
