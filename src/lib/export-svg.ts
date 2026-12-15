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

export function formattedSvg(svg: string) {
	let depth = 0;
	return svg
		.replace(/></g, '>\n<')
		.split('\n')
		.map((tag) => {
			if (/^<\//.test(tag)) depth = Math.max(0, depth - 1);
			const indented = '  '.repeat(depth) + tag;
			if (/^<[^/!?][^>]*[^/]>$/.test(tag) && !/^<(text|title|tspan)/.test(tag)) depth += 1;
			return indented;
		})
		.join('\n');
}

export function exportSnippet(
	kind: 'picture' | 'typst' | 'latex' | 'viewer',
	stem: string,
	embedUrl: string | undefined,
	title: string,
	{ width, height }: { width: number; height: number }
) {
	const viewerUrl = embedUrl?.replace('/embed/', '/viewer/');
	const name = stem + '.svg';
	const escape = (v: string) =>
		v
			.replaceAll('&', '&amp;')
			.replaceAll('"', '&quot;')
			.replaceAll('<', '&lt;')
			.replaceAll('>', '&gt;');
	let snippet = kind === 'typst' ? '#image("' + name + '")' : '\\includesvg{' + stem + '}';
	if (kind === 'picture' || kind === 'viewer') {
		if (!embedUrl || !viewerUrl) return;
		const dark = new URL(embedUrl),
			light = new URL(embedUrl);
		light.searchParams.set('theme', 'light');
		dark.searchParams.set('theme', 'dark');
		snippet =
			kind === 'picture'
				? '<picture>\n  <source media="(prefers-color-scheme: dark)" srcset="' +
					escape(dark.href) +
					'">\n  <img src="' +
					escape(light.href) +
					'" alt="' +
					escape(title) +
					'">\n</picture>'
				: '<iframe src="' +
					escape(viewerUrl) +
					'" title="' +
					escape(title) +
					'" width="' +
					width +
					'" height="' +
					height +
					'" loading="lazy"></iframe>';
	}
	return snippet;
}

export function downloadBlob(blob: Blob, filename: string) {
	const anchor = document.createElement('a');
	const url = URL.createObjectURL(blob);
	anchor.href = url;
	anchor.download = filename;
	document.body.append(anchor);
	anchor.click();
	anchor.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
