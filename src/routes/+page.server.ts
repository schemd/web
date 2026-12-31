import type { PageServerLoad } from './$types';
import { circuit } from '#lib/circuits.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { specimen, specimenView } from '#lib/server/packages.ts';

export const load: PageServerLoad = async () => {
	/* Its output lies between two nodes that no part joins, so only an annotation can show it. */
	const bridge = circuit('sensor-bridge')!;
	const [registry, shown, spice, kicad, json, words] = await Promise.all([
		getRegistry(),
		specimen(bridge),
		specimenView(bridge, 'spice'),
		specimenView(bridge, 'kicad'),
		specimenView(bridge, 'json'),
		specimenView(bridge, 'words')
	]);
	return { latest: registry.latest, shown, views: { spice, kicad, json, words } };
};
