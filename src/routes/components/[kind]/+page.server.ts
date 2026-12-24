import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { componentIndex, componentSheet } from '#lib/server/components.ts';
import { loadGallery } from '#lib/server/gallery.ts';
import { getRegistry } from '#lib/server/registry.ts';

export const load: PageServerLoad = async ({ params }) => {
	const sheet = componentSheet(params.kind);
	if (sheet === undefined) error(404, `schemd has no component kind called ${params.kind}.`);
	const index = componentIndex();
	const position = index.findIndex((entry) => entry.kind === params.kind);
	return {
		sheet,
		uses: loadGallery()
			.filter((item) => new RegExp(`^\\s*${params.kind}:`, 'm').test(item.source))
			.slice(0, 12)
			.map(({ id, title, doc }) => ({ title, href: `/docs/latest/${doc}#${id}` })),
		latest: (await getRegistry()).latest,
		previous: index[position - 1]?.kind,
		next: index[position + 1]?.kind
	};
};
