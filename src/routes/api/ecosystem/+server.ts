/**
 * `GET /api/ecosystem` — which `@schemd/*` packages exist, which are
 * published, which this deployment has installed, and which capabilities the
 * playground can therefore offer. Refreshed from npm without blocking.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getEcosystem } from '#lib/server/ecosystem.ts';

export const GET: RequestHandler = async () => {
	const catalog = await getEcosystem();
	return json(catalog, { headers: { 'cache-control': 'public, max-age=300' } });
};
