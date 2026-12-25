import { localized, localeOf } from '#lib/i18n/index.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getRegistry, resolveReleaseVersion } from '#lib/server/registry.ts';
import { getLab, isLabId, listLabs } from '#lib/server/labs/index.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const registry = await getRegistry();
	const version = resolveReleaseVersion(registry, params.version);
	if (version === undefined) error(404, `No simulation release named ${params.version}.`);
	const locale = localeOf(url.pathname);
	/* Canonicalize aliases (`latest`, `0.3`) to the concrete release URL. */
	if (params.version !== version)
		redirect(307, localized(`/simulations/${version}/${params.env}${url.search}`, locale));
	if (!isLabId(params.env)) error(404, `Unknown lab: ${params.env}`);
	return {
		version,
		lab: getLab(params.env, locale),
		labs: listLabs(locale).map(({ id, title, summary, after }) => ({ id, title, summary, after }))
	};
};
