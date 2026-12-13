import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import {
	decodeWorkspaceState,
	workspaceLabelMode,
	workspaceOutputMode,
	workspaceStandard
} from '#lib/state-uri.ts';
import { normalizeCompileRequest } from '#lib/compile-contract.ts';
import { getRegistry, resolveReleaseVersion, WEBSITE_CORE_VERSION } from '#lib/server/registry.ts';

export const load: PageServerLoad = async ({ url, params }) => {
	const version = resolveReleaseVersion(await getRegistry(), params.version);
	if (!version) error(404, 'Unknown release.');
	if (version !== params.version) redirect(307, '/viewer/' + version + url.search);
	const query = url.searchParams;
	const code = query.get('code');
	const workspace = normalizeCompileRequest({
		source: code === null ? undefined : decodeWorkspaceState(code),
		autoBounds: query.get('w') === 'auto' || (!query.has('w') && !query.has('h')),
		width: query.get('w') === 'auto' ? 760 : Number(query.get('w') ?? 760),
		height: Number(query.get('h') ?? 440),
		labels: workspaceLabelMode(query.get('l')),
		standard: workspaceStandard(query.get('s')),
		mode: workspaceOutputMode(query.get('m')),
		title: query.get('t') ?? 'Schematic'
	});
	if (!workspace) error(400, 'Invalid drawing settings.');
	return { workspace, engine: WEBSITE_CORE_VERSION };
};
