import { getRegistry } from '#lib/server/registry.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { crateInUse, getCrates } from '#lib/server/crates.ts';
import { CRATE_REPO } from '#lib/server/crate-releases.ts';
import { stable, type PackageRelease } from '#lib/packument.ts';

/** Every published package with its releases: npm first, then the Rust crates. */
export async function catalog() {
	const [registry, eco] = await Promise.all([getRegistry(), getEcosystem()]);
	return [
		...eco.packages.map(({ slug, name, latest, installedVersion, repoUrl, history }) => ({
			name,
			slug,
			registry: 'npm' as const,
			repoUrl,
			tag: 'v',
			installedVersion,
			latest,
			releases: (slug === 'core'
				? registry.releases
						.filter((r) => r.released && stable(r.version))
						.map((r) => ({ ...r, peers: [] }))
				: (history ?? [])) as readonly PackageRelease[]
		})),
		...getCrates().map(({ slug, name, latest, tag, history }) => ({
			name,
			slug,
			registry: 'crates.io' as const,
			repoUrl: 'https://github.com/' + CRATE_REPO,
			tag,
			installedVersion: crateInUse(name),
			latest,
			releases: history ?? []
		}))
	].map((pkg) => ({
		...pkg,
		latest: pkg.releases.find((r) => r.version === pkg.latest)?.version ?? pkg.releases[0]?.version
	}));
}
