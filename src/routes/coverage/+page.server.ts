import type { PageServerLoad } from './$types';
import { languageCoverage } from '#lib/server/coverage.ts';
import { getRegistry } from '#lib/server/registry.ts';

export const load: PageServerLoad = async () => {
	const registry = await getRegistry();
	const coverage = languageCoverage();
	const groups = coverage.groups.map((group) => ({
		...group,
		anchor: 'family-' + group.label.replaceAll(' ', '-')
	}));
	const usage = groups
		.map((group) => ({
			label: group.label,
			value: group.kinds.reduce((sum, item) => sum + item.count, 0),
			href: '#' + group.anchor
		}))
		.sort((a, b) => b.value - a.value);
	return { coverage: { ...coverage, groups }, usage, latest: registry.latest };
};
