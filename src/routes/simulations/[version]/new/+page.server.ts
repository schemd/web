import { localized, localeOf } from '#lib/i18n/index.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getBoard } from '#lib/server/labs/index.ts';
import { getRegistry, resolveReleaseVersion } from '#lib/server/registry.ts';
import { decodeWorkspaceState } from '#lib/state-uri.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const registry = await getRegistry();
	const version = resolveReleaseVersion(registry, params.version);
	if (version === undefined) error(404, `No simulation release named ${params.version}.`);
	const locale = localeOf(url.pathname);
	if (params.version !== version)
		redirect(307, localized(`/simulations/${version}/new${url.search}`, locale));
	/* A shared circuit travels in the address, in the form the playground uses. */
	const token = url.searchParams.get('lab');
	return {
		version,
		lab: getBoard(locale, token ? (decodeWorkspaceState(token) ?? null) : undefined)
	};
};
