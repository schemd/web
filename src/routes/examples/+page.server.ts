import { playgroundHref } from '#lib/state-uri.ts';
import type { PageServerLoad } from './$types';
import { loadGallery } from '#lib/server/gallery.ts';
import { getRegistry } from '#lib/server/registry.ts';

export const load: PageServerLoad = async () => {
	const registry = await getRegistry();
	return {
		items: loadGallery().map((item) => ({
			id: item.id,
			title: item.title,
			group: item.doc.replaceAll('-', ' '),
			doc: item.doc,
			svg: item.svg,
			href: playgroundHref(registry.latest, item),
			search: item.source
		})),
		latest: registry.latest
	};
};
