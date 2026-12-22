import { spiceSnippets } from '#lib/server/package-workflows.ts';
import examples from '#lib/server/spice-examples.json';
import { compileSchematic } from '@schemd/core';
import { WEBSITE_CORE_VERSION } from '#lib/server/registry.ts';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ url }) => {
	const entry = examples.find((e) => e.id === url.searchParams.get('example')) ?? examples[0]!;
	const reverse = url.searchParams.get('direction') === 'import';
	const svg = compileSchematic(reverse ? entry.imported : entry.source, {
		title: entry.title,
		bounds: 'auto',
		idPrefix: 'spice',
		mode: 'full'
	}).svg;
	return {
		...spiceSnippets(reverse),
		entry,
		reverse,
		svg,
		engine: WEBSITE_CORE_VERSION,
		examples: examples.map(({ title, id }) => ({ title, id }))
	};
};
