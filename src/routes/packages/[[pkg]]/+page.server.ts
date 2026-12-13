import { error } from '@sveltejs/kit';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { example, guides } from '../guides.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent }) => {
	const [{ packages }, { latest }] = await Promise.all([getEcosystem(), parent()]);
	const entries = packages.map((pkg) => ({
		...pkg,
		peers: (pkg.history?.[0]?.peers ?? []).map((peer) => ({
			name: peer.name,
			range: peer.range,
			optional: peer.optional
		})),
		history: undefined,
		summary: guides.get(pkg.slug)?.summary ?? pkg.description
	}));
	const active = entries.find((pkg) => pkg.slug === params.pkg);
	if (params.pkg && !active) error(404, 'Unknown package');
	return { entries, active, guide: active ? example(active.slug, latest) : undefined };
};
