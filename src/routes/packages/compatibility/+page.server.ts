import type { PageServerLoad } from './$types';
import { satisfies } from 'semver';
import { catalog } from '../catalog.server';
import { reference, runtimes } from '#lib/server/runtime-contract.ts';
import type { Pins } from './resolve';
export const load: PageServerLoad = async ({ url }) => {
	const all = await catalog();
	const pins: Pins = {};
	const missing: string[] = [];
	const query = url.searchParams;
	/* A reader who chose only crates does not need the npm compiler. */
	const chosen = all.filter(({ slug }) => query.has(slug) || slug === query.get('pkg'));
	const cratesOnly = chosen.length > 0 && chosen.every((p) => p.registry === 'crates.io');
	const packages = all.map(({ slug, name, registry, releases, latest }) => {
		const version = query.get(slug);
		if (version && !releases.some((r) => r.version === version)) missing.push(name);
		if (version && releases.some((r) => r.version === version)) pins[name] = version;
		else if (
			latest &&
			((slug === 'core' && !cratesOnly) ||
				slug === query.get('pkg') ||
				(!query.size && ['layout', 'json'].includes(slug)))
		)
			pins[name] = latest;
		return {
			slug,
			name,
			registry,
			latest,
			releases: releases.map(({ version, peers }) => ({
				version,
				peers: peers.map((peer) => ({
					...peer,
					accepts:
						all
							.find((p) => p.name === peer.name)
							?.releases.filter((r) => satisfies(r.version, peer.range))
							.map((r) => r.version) ?? []
				}))
			}))
		};
	});
	const ref = reference();
	return {
		packages,
		pins,
		missing,
		runtimes: runtimes(),
		conformance: { count: ref.cases.length, digest: ref.digest.slice(0, 12), core: ref.core }
	};
};
