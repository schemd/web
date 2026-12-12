import { compileSchematic } from '@schemd/core';
import { componentReference } from '#lib/server/components.ts';
import type { RequestHandler } from './$types';

// Let the browser cache the whole parts palette as one sprite. Each symbol is
// generated from the same declaration that Insert writes into the editor.
let sprite: string | undefined;
export const GET: RequestHandler = () => {
	sprite ??=
		'<svg xmlns="http://www.w3.org/2000/svg">' +
		componentReference()
			.map(({ kind, template }) => {
				const { svg, sheet } = compileSchematic(template.replace('(X, Y)', '(600, 450)'), {
					bounds: 'auto',
					labels: 'none',
					title: kind,
					idPrefix: 'parts-' + kind
				});
				const body = svg.slice(svg.indexOf('</desc>') + 7, svg.indexOf('</svg>'));
				return `<symbol id="${kind}" viewBox="${sheet.x + 16} ${sheet.y + 16} ${sheet.width - 32} ${sheet.height - 32}" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${body}</symbol>`;
			})
			.join('') +
		'</svg>';
	return new Response(sprite, {
		headers: { 'content-type': 'image/svg+xml', 'cache-control': 'public, max-age=86400' }
	});
};
