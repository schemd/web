import { FAMILY_LABEL } from '#lib/server/components.ts';
import { localeOf } from '#lib/i18n/index.ts';
import type { PageServerLoad } from './$types';
import { getRegistry } from '#lib/server/registry.ts';
import { templateGallery } from '#lib/server/templates.ts';

export const load: PageServerLoad = async ({ url }) => {
	const registry = await getRegistry();
	return {
		templates: templateGallery(registry.latest, localeOf(url.pathname)).map(
			({ id, title, description, family, href, svg, source }) => ({
				id,
				title,
				description,
				href,
				svg,
				group: FAMILY_LABEL[family],
				search: source + ' ' + description
			})
		),
		latest: registry.latest
	};
};
