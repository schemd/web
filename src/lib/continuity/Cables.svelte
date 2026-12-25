<script lang="ts">
	/**
	 * Paths from each net's terminal to the lines that mention it.
	 *
	 * The overlay is decoration for people who can see it: every relation it
	 * draws is also in the terminal buttons and the marked lines, so it is
	 * hidden from assistive technology and takes no pointer events.
	 */
	import { cablePath, cableTree, laneOrder, type CableEnd } from './cables.ts';
	import { netStyle, type TracedNet } from './nets.ts';

	let {
		root,
		nets,
		shown,
		active,
		lines
	}: {
		root: HTMLElement | undefined;
		nets: readonly TracedNet[];
		/** Net keys that get a path. */
		shown: readonly string[];
		active: readonly string[];
		/** Zero-based lines per net, for each text pane by its `data-cable-text` name. */
		lines: Readonly<Record<string, ReadonlyMap<string, readonly number[]>>>;
	} = $props();

	let paths = $state.raw<{ net: TracedNet; d: string; tips: string }[]>([]);

	function draw(): void {
		if (!root || !shown.length || getComputedStyle(root).getPropertyValue('--cables') === 'none') {
			paths = [];
			return;
		}
		const frame = root.getBoundingClientRect();
		const strip = root.querySelector('[data-strip]')?.getBoundingClientRect();
		if (!strip?.width) {
			paths = [];
			return;
		}
		const picked = shown.flatMap((key) => {
			const net = nets.find((item) => item.key === key);
			const box = root
				?.querySelector('[data-strip] [data-net="' + CSS.escape(key) + '"]')
				?.getBoundingClientRect();
			if (!net || !box) return [];
			const y = Math.max(strip.top + 6, Math.min(strip.bottom - 6, box.top + box.height / 2));
			return [{ net, y: y - frame.top, d: '', tips: '' }];
		});
		const left = strip.left - frame.left;
		const right = strip.right - frame.left;

		/** Where a pane shows each net's lines; a line scrolled away ends at the pane's edge. */
		const endsIn = (pane: Element, side: 'left' | 'right' | 'below'): CableEnd[][] => {
			const view = pane.querySelector('.source-stack, [data-lanes]')?.getBoundingClientRect();
			const rows = pane.querySelectorAll('.highlight > .code-line, [data-lane]');
			/* Stop short of the line numbers; the marked line carries on from there. */
			const inside = pane.getBoundingClientRect().left + 9;
			const known = lines[pane.getAttribute('data-cable-text') ?? ''];
			if (!view || !known) return picked.map(() => []);
			return picked.map(({ net }) => {
				const seen: CableEnd[] = [];
				let above = false;
				let below = false;
				for (const index of known.get(net.key) ?? []) {
					const box = rows[index]?.getBoundingClientRect();
					if (!box) continue;
					const y = box.top + box.height / 2;
					if (y < view.top + 6) above = true;
					else if (y > view.bottom - 6) below = true;
					else {
						const x = side === 'left' ? Math.min(box.right + 6, view.right - 4) : inside;
						seen.push({ x: x - frame.left, y: y - frame.top });
					}
				}
				const edge = (side === 'left' ? view.right - 1 : inside) - frame.left;
				if (!seen.length && above) seen.push({ x: edge, y: view.top + 5 - frame.top });
				if (!seen.length && below) seen.push({ x: edge, y: view.bottom - 5 - frame.top });
				return seen;
			});
		};
		const starts = picked.map((item) => item.y);
		const tips = (ends: readonly CableEnd[], length: number) =>
			ends.map((end) => `M${end.x} ${end.y}h${length}`).join('');

		for (const pane of root.querySelectorAll('[data-cable-side="left"]')) {
			const ends = endsIn(pane, 'left');
			const gap = left - (pane.getBoundingClientRect().right - frame.left) - 14;
			const order = laneOrder(
				starts,
				ends.map((list) => list.map((end) => end.y))
			);
			const step = Math.min(8, gap / Math.max(1, order.length));
			order.forEach((index, lane) => {
				const item = picked[index]!;
				item.d += cableTree([left, item.y], left - 8 - lane * step, ends[index]!);
				item.tips += tips(ends[index]!, -5);
			});
		}
		for (const pane of root.querySelectorAll('[data-cable-side="right"]')) {
			const ends = endsIn(pane, 'right');
			const gap = pane.getBoundingClientRect().left - frame.left - right - 14;
			const order = laneOrder(
				starts,
				ends.map((list) => list.map((end) => end.y))
			);
			const step = Math.min(8, gap / Math.max(1, order.length));
			order.forEach((index, lane) => {
				const item = picked[index]!;
				item.d += cableTree([right, item.y], right + 8 + lane * step, ends[index]!);
				item.tips += tips(ends[index]!, 5);
			});
		}
		const drawing = root.querySelector('[data-cable-side="drawing"]')?.getBoundingClientRect();
		if (drawing)
			for (const item of picked) item.d += `M${right} ${item.y}H${drawing.left - frame.left}`;

		const below = [...root.querySelectorAll('[data-cable-side="below"]')].filter((pane) =>
			pane.checkVisibility()
		);
		if (below.length) {
			const top = Math.min(...below.map((pane) => pane.getBoundingClientRect().top)) - frame.top;
			const step = Math.min(7, 40 / picked.length);
			for (const pane of below) {
				const edge = pane.getBoundingClientRect().left - frame.left;
				const ends = endsIn(pane, 'below');
				picked.forEach((item, index) => {
					if (!ends[index]!.length) return;
					const lane = picked.length - 1 - index;
					const down = right + 7 + lane * step;
					const across = top - 7 - index * step;
					const into = edge - 6 - lane * step;
					item.d += cablePath([
						[right, item.y],
						[down, item.y],
						[down, across],
						[into, across],
						[into, Math.min(...ends[index]!.map((end) => end.y))]
					]);
					const deepest = Math.max(...ends[index]!.map((end) => end.y));
					item.d += `M${into} ${across + 7}V${deepest}`;
					for (const end of ends[index]!) item.d += `M${into} ${end.y}H${end.x}`;
					item.tips += tips(ends[index]!, 5);
				});
			}
		}
		paths = picked;
	}

	let queued = 0;
	function schedule(): void {
		cancelAnimationFrame(queued);
		/* The editors move their text one frame after a scroll, so measure in the next. */
		queued = requestAnimationFrame(() => (queued = requestAnimationFrame(draw)));
	}
	$effect(() => {
		void [nets, shown, lines, root];
		schedule();
	});
	$effect(() => {
		if (!root) return;
		const host = root;
		const observer = new ResizeObserver(schedule);
		observer.observe(host);
		/* A pane also moves when something beside it changes size, such as the lesson above a source. */
		for (const pane of host.querySelectorAll('[data-cable-side], [data-strip]'))
			for (let part = pane; part !== host && part.parentElement; part = part.parentElement)
				for (const sibling of part.parentElement.children) observer.observe(sibling);
		host.addEventListener('scroll', schedule, { capture: true, passive: true });
		void document.fonts?.ready.then(schedule);
		return () => {
			cancelAnimationFrame(queued);
			observer.disconnect();
			host.removeEventListener('scroll', schedule, { capture: true });
		};
	});
</script>

<svg class="cables" aria-hidden="true">
	{#each paths as { net, d, tips } (net.key)}
		<g
			data-cable={net.key}
			style={netStyle(net)}
			class:on={active.includes(net.key)}
			class:off={active.length > 0 && !active.includes(net.key)}
		>
			<path class="halo" {d} />
			<path class="base" {d} />
			<path class="stripe" {d} />
			<path class="tip" d={tips} />
		</g>
	{/each}
</svg>

<style>
	.cables {
		position: absolute;
		inset: 0;
		z-index: 3;
		inline-size: 100%;
		block-size: 100%;
		max-inline-size: none;
		overflow: visible;
		pointer-events: none;
	}
	path {
		fill: none;
		stroke-linejoin: round;
	}
	.halo {
		stroke: var(--table);
		stroke-width: 6.5;
	}
	.base {
		stroke: var(--net);
		stroke-width: 3;
	}
	.stripe {
		stroke: var(--net-stripe);
		stroke-width: 1.4;
		stroke-dasharray: var(--net-dash);
	}
	.tip {
		stroke: var(--net);
		stroke-width: 4.4;
	}
	.off {
		opacity: 0.45;
	}
	.on .base {
		stroke-width: 4.2;
	}
	.on .stripe {
		stroke-width: 1.8;
	}
	@media (prefers-reduced-motion: no-preference) {
		g {
			transition: opacity var(--dur-fast);
		}
	}
</style>
