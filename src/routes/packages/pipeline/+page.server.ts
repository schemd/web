import type { PageServerLoad } from './$types';
import { schemdToJson } from '@schemd/json';
import { circuit, type Notation } from '#lib/circuits.ts';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { examplePipeline } from '#lib/server/packages.ts';

const divider = circuit('divider')!;
const samples: Readonly<Record<Notation, { title: string; text: string }>> = {
	tex: circuit('bridge')!,
	json: {
		title: divider.title,
		text: JSON.stringify(
			schemdToJson(divider.text, { title: divider.title, bounds: 'auto' }),
			null,
			2
		)
	},
	schemd: divider,
	spice: circuit('ladder')!,
	kicad: circuit('board')!
};
const FROM: Readonly<Record<string, Notation>> = {
	core: 'schemd',
	'core-rs': 'schemd',
	layout: 'schemd',
	json: 'json',
	spice: 'spice',
	kicad: 'kicad'
};

export const load: PageServerLoad = async ({ url }) => {
	const from = FROM[url.searchParams.get('pkg') ?? ''] ?? 'tex';
	const { text, title } = samples[from];
	return {
		from,
		coreVersion: (await getEcosystem()).coreVersion,
		samples: Object.fromEntries(
			Object.entries(samples).map(([key, sample]) => [
				key,
				{ title: sample.title, text: sample.text }
			])
		) as typeof samples,
		result: await examplePipeline({
			from,
			text,
			title,
			arrange: true,
			throughJson: false,
			standard: 'ieee'
		})
	};
};
