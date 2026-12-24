import type { PageServerLoad } from './$types';
import { getRegistry } from '#lib/server/registry.ts';
import { toolLinks } from '#lib/tools.ts';

export const load: PageServerLoad = async () => ({
	tools: toolLinks((await getRegistry()).latest)
});
