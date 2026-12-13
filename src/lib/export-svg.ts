/** Preserve the visible palette when moving a compiler figure outside the site. */
export function exportSvg(
	figure: string,
	colors: readonly string[],
	customColors: Record<string, string> = {}
): string | undefined {
	const start = figure.indexOf('<svg');
	const end = figure.indexOf('</svg>');
	if (start < 0 || end < 0) return undefined;
	const svg = figure.slice(start, end + '</svg>'.length);
	const root = getComputedStyle(document.documentElement);
	const value = (name: string): string => customColors[name] ?? root.getPropertyValue(name).trim();

	const overrides = colors
		.map((color) => '--schematic-color-' + color + ':' + value('--schematic-color-' + color))
		.join(';');
	const tokenRules = colors
		.map(
			(color) =>
				`.schematic-token--${color}{--schematic-vector:${value(`--schematic-color-${color}`)}}`
		)
		.join('');
	const rootRule =
		`.schematic-svg{background:${value('--schematic-surface') || '#fff'};` +
		`--schematic-vector-fallback:${value('--schematic-vector-fallback') || '#333'};` +
		`${overrides};--schematic-grid:${value('--schematic-grid') || '#ccc'};color:${value('--ink') || '#222'}}`;
	/* The compiler already declares xmlns; adding a second copy is an XML parse error. */
	const namespaced = svg.includes('xmlns=')
		? svg
		: svg.replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg"`);
	return namespaced.replace(
		/(<svg[^>]*>)/,
		`$1<style>${rootRule}${tokenRules}.schematic-color--rose{--schematic-vector:${value('--schematic-color-rose')};color:${value('--schematic-color-rose')}}</style>`
	);
}
