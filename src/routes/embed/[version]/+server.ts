import { HOST_COMPILER_LIMITS } from '#lib/compile-contract.ts';
/**
 * Standalone embeddable schematic.
 *
 * `GET /embed/[version]?code=<uri>` compiles the shared source and returns a
 * self-contained `image/svg+xml` document — the compiler's own themed vector,
 * usable directly in an `<img>`, an `<iframe>`, or a hotlink. The dark
 * "hud" blueprint palette is inlined so the SVG renders correctly without the
 * host page's custom properties.
 */
import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { compileSchematic, SchematicSyntaxError } from '@schemd/core';
import { getRegistry, resolveReleaseVersion } from '#lib/server/registry.ts';
import { decodeWorkspaceState, workspaceLabelMode, workspaceStandard } from '#lib/state-uri.ts';

const FALLBACK_SOURCE = `port:VIN "V_{in}" at (80, 110) #blue
resistor:R1 "R" at (300, 110) #amber
port:OUT "V_{out}" at (540, 110) #emerald
VIN.out -> R1.in #blue [line]
R1.out -> OUT.in #emerald [line marker-end=arrow]`;

/** Inlined dark "hud" blueprint palette so the exported vector is self-contained. */
const DARK_THEME_STYLE =
	`.schematic-svg{background:#12171d;color:#dbe4ec;` +
	`--schematic-vector-fallback:#9fb2c2;--schematic-grid:#3a4a58;--schematic-color-rose:#fb7185}` +
	`.schematic-token--amber{--schematic-vector:#f2b558}` +
	`.schematic-token--blue{--schematic-vector:#7aa8ff}` +
	`.schematic-token--cyan{--schematic-vector:#57d7c4}` +
	`.schematic-token--purple{--schematic-vector:#b490f5}` +
	`.schematic-token--slate{--schematic-vector:#93a4b4}` +
	`.schematic-token--emerald{--schematic-vector:#63d98a}` +
	`.schematic-color--rose{--schematic-vector:#fb7185;color:#fb7185}`;

/** Inlined archival paper palette for `?theme=light` and dual `<picture>` README embeds. */
const LIGHT_THEME_STYLE =
	`.schematic-svg{background:#faf8f4;color:#18181b;` +
	`--schematic-vector-fallback:#18181b;--schematic-grid:#d6d3cb;--schematic-color-rose:#be123c}` +
	`.schematic-token--amber{--schematic-vector:#b45309}` +
	`.schematic-token--blue{--schematic-vector:#1d4ed8}` +
	`.schematic-token--cyan{--schematic-vector:#0e7490}` +
	`.schematic-token--purple{--schematic-vector:#6d28d9}` +
	`.schematic-token--slate{--schematic-vector:#475569}` +
	`.schematic-token--emerald{--schematic-vector:#166534}` +
	`.schematic-color--rose{--schematic-vector:#be123c;color:#be123c}`;

function clampDimension(raw: string | null, fallback: number): number {
	const value = Math.trunc(Number(raw));
	return Number.isFinite(value) && value >= 64 && value <= 4096 ? value : fallback;
}

/** Extract the inner `<svg>` and inject the standalone theme + xmlns. */
function standalone(compiledSvg: string, theme: 'dark' | 'light'): string {
	const start = compiledSvg.indexOf('<svg');
	const end = compiledSvg.indexOf('</svg>');
	if (start < 0 || end < 0) return compiledSvg;
	const svg = compiledSvg.slice(start, end + '</svg>'.length);
	const namespaced = svg.includes('xmlns=')
		? svg
		: svg.replace(/(<svg\b)/, '$1 xmlns="http://www.w3.org/2000/svg"');
	const style = theme === 'light' ? LIGHT_THEME_STYLE : DARK_THEME_STYLE;
	return namespaced.replace(/(<svg[^>]*>)/, `$1<style>${style}</style>`);
}

function svgResponse(body: string, status = 200): Response {
	return new Response(body, {
		status,
		headers: {
			'x-robots-tag': 'noindex',
			'content-type': 'image/svg+xml; charset=utf-8',
			'cache-control': 'public, max-age=3600',
			'x-content-type-options': 'nosniff'
		}
	});
}

function errorSvg(message: string, width: number, height: number): string {
	const safe = message.replace(/[<&>]/g, (character) =>
		character === '<' ? '&lt;' : character === '>' ? '&gt;' : '&amp;'
	);
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#12171d" /><text x="50%" y="50%" fill="#f0716f" font-family="monospace" font-size="14" text-anchor="middle">${safe}</text></svg>`;
}

export const GET: RequestHandler = async ({ params, url }) => {
	const registry = await getRegistry();
	const version = resolveReleaseVersion(registry, params.version);
	if (version === undefined) {
		error(404, `No embed release named ${params.version}.`);
	}
	if (params.version === 'latest') {
		redirect(307, `/embed/${version}${url.search}`);
	}

	const rawW = url.searchParams.get('w');
	const rawH = url.searchParams.get('h');
	const code = url.searchParams.get('code');
	const isAuto = rawW === 'auto' || (code !== null && rawW === null && rawH === null);
	const width = clampDimension(rawW, 760);
	const height = clampDimension(rawH, 380);
	const source = (code ? decodeWorkspaceState(code) : undefined) ?? FALLBACK_SOURCE;
	const labels = workspaceLabelMode(url.searchParams.get('l'));
	const standard = workspaceStandard(url.searchParams.get('s'));
	const theme = url.searchParams.get('theme') === 'light' ? 'light' : 'dark';
	const csp = url.searchParams.get('csp') === '1';
	const rawDescription = url.searchParams.get('desc')?.trim();
	const description = rawDescription ? rawDescription.slice(0, 2048) : undefined;
	const title =
		url.searchParams
			.get('t')
			?.replace(/["\r\n]/g, '')
			.trim()
			.slice(0, 512) || 'Embedded schematic';

	try {
		if (csp) {
			const compiled = compileSchematic(source, {
				bounds: isAuto ? 'auto' : { width, height },
				labels,
				...(standard !== 'ieee' ? { standard } : {}),
				title,
				...(description ? { description } : {}),
				limits: HOST_COMPILER_LIMITS,
				mode: 'default',
				standalone: true,
				palette: theme,
				idPrefix: 'embed'
			});
			return svgResponse(compiled.svg);
		}
		const compiled = compileSchematic(source, {
			bounds: isAuto ? 'auto' : { width, height },
			labels,
			...(standard !== 'ieee' ? { standard } : {}),
			title,
			...(description ? { description } : {}),
			limits: HOST_COMPILER_LIMITS,
			mode: 'embedded-css',
			idPrefix: 'embed'
		});
		return svgResponse(standalone(compiled.svg, theme));
	} catch (failure) {
		const message =
			failure instanceof SchematicSyntaxError ? failure.message : 'Compilation failed.';
		return svgResponse(errorSvg(message, width, height), 200);
	}
};
