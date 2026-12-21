import { workflow } from '#lib/server/package-workflows.ts';
import { error, redirect } from '@sveltejs/kit';
import { localeOf, localized } from '#lib/i18n/index.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { runtimes } from '#lib/server/runtime-contract.ts';
import { example, packageSummary } from '../guides.server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, parent, url }) => {
	if (params.pkg === 'core') {
		redirect(308, localized('/', localeOf(url.pathname)));
	}
	const [{ packages }, { latest }] = await Promise.all([getEcosystem(), parent()]);
	const entries = packages.map((pkg) => ({
		...pkg,
		peers: (pkg.history?.[0]?.peers ?? []).map((peer) => ({
			name: peer.name,
			range: peer.range,
			optional: peer.optional
		})),
		history: undefined,
		summary: packageSummary(pkg.slug, pkg.description)
	}));
	const active = entries.find((pkg) => pkg.slug === params.pkg);
	if (params.pkg && !active) error(404, 'Unknown package');
	const nativeCompilers = runtimes().flatMap((rt) =>
		rt.language !== 'TypeScript' && rt.name && rt.version && rt.matches && rt.command
			? [
					{
						name: rt.name,
						version: rt.version,
						language: rt.language,
						command: rt.command,
						url: rt.registryUrl ?? rt.repoUrl ?? ''
					}
				]
			: []
	);
	return {
		entries,
		nativeCompilers,
		workflow: active
			? undefined
			: workflow(url.searchParams.get('tool'), latest, url.searchParams.get('example')),
		active,
		guide: active ? example(active.slug, latest, url.searchParams.get('example')) : undefined
	};
};
