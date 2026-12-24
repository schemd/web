import { localized, localeOf } from '#lib/i18n/index.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getRegistry, resolveReleaseVersion } from '#lib/server/registry.ts';
import { listLabs } from '#lib/server/labs/index.ts';
import { curriculumMap } from '#lib/server/curriculum-map.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const registry = await getRegistry();
	const version = resolveReleaseVersion(registry, params.version);
	if (version === undefined) error(404, `No simulation release named ${params.version}.`);
	/* Canonicalize aliases (`latest`, `0.3`) to the concrete release URL. */
	if (params.version !== version)
		redirect(307, localized(`/simulations/${version}${url.search}`, localeOf(url.pathname)));
	const locale = localeOf(url.pathname);
	const labs = listLabs(locale);
	return {
		version,
		map: curriculumMap(labs, locale),
		labs
	};
};
