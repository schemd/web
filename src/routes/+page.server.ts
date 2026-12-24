import type { PageServerLoad } from './$types';
import { circuit } from '#lib/circuits.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { specimen, specimenView } from '#lib/server/packages.ts';

export const load: PageServerLoad = async () => {
	const divider = circuit('divider')!;
	const [registry, shown, spice, kicad, json, words] = await Promise.all([
		getRegistry(),
		specimen(divider),
		specimenView(divider, 'spice'),
		specimenView(divider, 'kicad'),
		specimenView(divider, 'json'),
		specimenView(divider, 'words')
	]);
	return { latest: registry.latest, shown, views: { spice, kicad, json, words } };
};
