/**
 * Paint nets over a compiled drawing.
 *
 * The layer is added beside the compiler's own elements instead of into the
 * markup string: replacing that on every hover would pull the element out from
 * under the pointer, and a copied or exported SVG must not carry it.
 */
import { netStyle, type TracedNet } from './nets.ts';

const SVG = 'http://www.w3.org/2000/svg';

export function paintNets(
	svg: SVGSVGElement,
	nets: readonly TracedNet[],
	shown: readonly string[],
	active: readonly string[],
	wires: readonly { readonly line: number; readonly d: string }[],
	/** Tint the other nets, so each still shows its own colour. */
	tint = true
): () => void {
	const layer = document.createElementNS(SVG, 'g');
	layer.setAttribute('class', 'net-layer');
	layer.setAttribute('pointer-events', 'none');
	for (const net of nets) {
		const faint = !shown.includes(net.key);
		if (faint && !tint) continue;
		const group = document.createElementNS(SVG, 'g');
		group.setAttribute('style', netStyle(net));
		if (faint) group.setAttribute('class', 'faint');
		else group.setAttribute('data-traced-net', net.name);
		if (active.includes(net.key)) group.setAttribute('class', 'on');
		for (const kind of faint ? ['base'] : ['base', 'stripe'])
			for (const wire of wires) {
				if (!net.lines.includes(wire.line)) continue;
				const path = document.createElementNS(SVG, 'path');
				path.setAttribute('d', wire.d);
				path.setAttribute('class', kind);
				group.append(path);
			}
		layer.append(group);
	}
	/* Above the wires, below anything the compiler drew after them. */
	const last = [...svg.querySelectorAll('[data-wire-source]')].at(-1)?.closest('svg > *');
	if (last) last.after(layer);
	else svg.append(layer);
	return () => layer.remove();
}
