/**
 * Manifest inventory for validation and tooling. The adder and Bell manifests
 * exercise the schema against the same sources as their custom labs. Only the
 * LFSR currently renders through DeclarativeLab on the simulation route.
 */
import type { LabManifest } from '../lab-manifest';

type ManifestLoader = () => Promise<{ readonly manifest: LabManifest }>;

const LOADERS: Readonly<Record<string, ManifestLoader>> = {
	adder: async () => ({ manifest: (await import('./adder')).adderLab }),
	bell: async () => ({ manifest: (await import('./bell')).bellLab }),
	lfsr: async () => ({ manifest: (await import('./lfsr')).lfsrLab })
};

/** All manifest ids, including the reference implementations. */
export const DECLARATIVE_LAB_IDS: readonly string[] = Object.freeze(Object.keys(LOADERS));

export async function loadLabManifest(id: string): Promise<LabManifest> {
	const loader = LOADERS[id];
	if (!Object.hasOwn(LOADERS, id) || !loader)
		throw new Error(`No lab manifest registered for ${id}.`);
	return (await loader()).manifest;
}

/** Every manifest, for tests and tooling that need to check them all at once. */
export async function allLabManifests(): Promise<readonly LabManifest[]> {
	return Promise.all(DECLARATIVE_LAB_IDS.map((id) => loadLabManifest(id)));
}
