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
