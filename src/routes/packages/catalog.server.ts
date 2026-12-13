import { getRegistry } from '#lib/server/registry.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { stable, type PackageRelease } from '#lib/packument.ts';

export async function catalog() {
	const [registry, eco] = await Promise.all([getRegistry(), getEcosystem()]);
	return eco.packages.map(({ slug, name, latest, installedVersion, repoUrl, history }) => {
		const releases: readonly PackageRelease[] =
			slug === 'core'
				? registry.releases
						.filter((r) => r.released && stable(r.version))
						.map((r) => ({ ...r, peers: [] }))
				: (history ?? []);
		return {
			name,
			slug,
			repoUrl,
			installedVersion,
			releases,
			latest: releases.find((r) => r.version === latest)?.version ?? releases[0]?.version
		};
	});
}
