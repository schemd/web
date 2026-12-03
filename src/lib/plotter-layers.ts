/**
 * Helpers for the Explode stack's drawing plates and the wire pulse.
 *
 * The plates' own geometry (sheet, keep-outs, drafting, congestion, pins)
 * comes from `plotter-evidence.ts`; what is here works on the rendered SVG.
 */

/**
 * Create a self-contained, optically transparent, aria-hidden SVG clone for one
 * acetate layer: strips opaque background rects/grids, duplicate style blocks,
 * accessibility/focus attributes, and prefixes every ID/reference uniquely.
 */
export function projectLayerSvg(rawSvg: string, suffix: string): string {
	if (!rawSvg) return '';
	const prefix = `layer-${suffix}-`;
	return rawSvg
		.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
		.replace(/<desc\b[^>]*>[\s\S]*?<\/desc>/gi, '')
		.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
		.replace(
			/<rect\b[^>]*class="[^"]*\bschematic-(?:surface|grid)\b[^"]*"[^>]*\/?>(?:<\/rect>)?/gi,
			''
		)
		.replace(/\srole="(?:img|group|button)"/gi, '')
		.replace(/\stabindex="[^"]*"/gi, '')
		.replace(/\saria-(?:labelledby|label)="[^"]*"/gi, '')
		.replace(/\sid="([^"]+)"/g, (_, id: string) => ` id="${prefix}${id}"`)
		.replace(/\bhref="#([^"]+)"/g, (_, id: string) => `href="#${prefix}${id}"`)
		.replace(/url\(#([^)]+)\)/g, (_, id: string) => `url(#${prefix}${id})`);
}

/**
 * Propagate luminous signal packets along every routed `.schematic-trace` path
 * inside an SVG, with glowing halos and junction ripple rings where nets branch.
 * Scales cleanly to the SVG's viewBox so packets are vivid in both 2D and 3D.
 */
export function pulseSvgWires(svgEl: SVGSVGElement): () => void {
	svgEl.querySelector('[data-plotter-pulse]')?.remove();
	const wires = Array.from(svgEl.querySelectorAll<SVGPathElement>('path.schematic-trace')).filter(
		(path) => path.getTotalLength() > 0
	);
	if (wires.length === 0) return () => undefined;

	const vbWidth = svgEl.viewBox?.baseVal?.width || 600;
	const coreR = Math.max(5, Math.min(9.5, vbWidth * 0.011));
	const haloR = coreR * 2.3;
	const strokeW = Math.max(1.4, coreR * 0.28);

	const layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
	layer.setAttribute('data-plotter-pulse', '');
	layer.setAttribute('pointer-events', 'none');
	svgEl.appendChild(layer);

	const packets = wires.map((wire, index) => {
		const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
		group.style.opacity = '0';

		const halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		halo.setAttribute('r', haloR.toFixed(1));
		halo.setAttribute('fill', 'var(--mark)');
		halo.setAttribute('fill-opacity', '0.35');
		halo.setAttribute('stroke', 'none');

		const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
		dot.setAttribute('r', coreR.toFixed(1));
		dot.setAttribute('fill', 'var(--mark)');
		dot.setAttribute('stroke', 'var(--ink)');
		dot.setAttribute('stroke-width', strokeW.toFixed(1));

		group.appendChild(halo);
		group.appendChild(dot);
		layer.appendChild(group);
		return {
			wire,
			len: wire.getTotalLength(),
			delay: (index % 4) * 85,
			group
		};
	});

	/* Detect junction dots (both explicit <circle> and compiled .schematic-node-fill paths). */
	const junctionPoints: { x: number; y: number }[] = [];
	for (const c of svgEl.querySelectorAll<SVGCircleElement>('circle.schematic-node-fill, circle')) {
		const r = Number(c.getAttribute('r'));
		if (
			r >= 2.2 &&
			r <= 5 &&
			!c.classList.contains('schematic-port-hotspot') &&
			c.closest('[data-plotter-pulse]') === null
		) {
			const cx = Number(c.getAttribute('cx'));
			const cy = Number(c.getAttribute('cy'));
			if (Number.isFinite(cx) && Number.isFinite(cy)) junctionPoints.push({ x: cx, y: cy });
		}
	}
	if (junctionPoints.length === 0) {
		for (const nodeFill of svgEl.querySelectorAll<SVGPathElement>('path.schematic-node-fill')) {
			const d = nodeFill.getAttribute('d') ?? '';
			for (const match of d.matchAll(/M\s*([-\d.]+)\s+([-\d.]+)/g)) {
				const x = Number(match[1]) + 3;
				const y = Number(match[2]);
				if (Number.isFinite(x) && Number.isFinite(y)) junctionPoints.push({ x, y });
			}
		}
	}

	const stepMs = 580;
	const maxDelay = Math.max(...packets.map((p) => p.delay), 0);
	const totalMs = maxDelay + stepMs + 340;
	const start = performance.now();
	let ringsFired = false;
	let rafId: number | undefined;

	const tick = (now: number): void => {
		const elapsed = now - start;
		let alive = false;
		for (const p of packets) {
			const progress = (elapsed - p.delay) / stepMs;
			if (progress >= 0 && progress <= 1) {
				const pt = p.wire.getPointAtLength(p.len * progress);
				p.group.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);
				p.group.style.opacity = '1';
				alive = true;
			} else {
				p.group.style.opacity = '0';
			}
		}

		if (!ringsFired && elapsed >= stepMs * 0.44) {
			ringsFired = true;
			for (const pt of junctionPoints.slice(0, 14)) {
				const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
				ring.setAttribute('cx', pt.x.toFixed(1));
				ring.setAttribute('cy', pt.y.toFixed(1));
				ring.setAttribute('r', coreR.toFixed(1));
				ring.setAttribute('fill', 'none');
				ring.setAttribute('stroke', 'var(--mark)');
				ring.setAttribute('stroke-width', (strokeW * 1.4).toFixed(1));
				ring.style.animation = 'plotter-pulse-ring 620ms cubic-bezier(0.16, 1, 0.3, 1) forwards';
				layer.appendChild(ring);
			}
		}

		if (alive || elapsed < totalMs) {
			rafId = requestAnimationFrame(tick);
		} else {
			layer.remove();
			rafId = undefined;
		}
	};

	rafId = requestAnimationFrame(tick);

	return () => {
		if (rafId !== undefined) cancelAnimationFrame(rafId);
		layer.remove();
	};
}
