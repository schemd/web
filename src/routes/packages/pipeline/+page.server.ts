import { SEMANTIC_COLORS } from '@schemd/core';
import type { PageServerLoad } from './$types';
import { getEcosystem } from '#lib/server/ecosystem.ts';
import { documentIR, circuit, ladder } from '../guides.server';
export const load: PageServerLoad = async ({ url }) => {
	const { coreVersion, capabilities } = await getEcosystem();
	const pkg = url.searchParams.get('pkg');
	return {
		colors: [...new Set([...SEMANTIC_COLORS, 'rose'])],
		coreVersion,
		texVersion: capabilities.circuitikz.installedVersion,
		texPublished: !!capabilities.circuitikz.publishedVersion,
		layoutVersion: capabilities.layout.installedVersion,
		jsonVersion: capabilities.json.installedVersion,
		initial:
			pkg === 'json'
				? ('json' as const)
				: pkg === 'core' || pkg === 'layout'
					? ('schemd' as const)
					: ('tex' as const),
		samples: {
			tex: `\\begin{circuitikz}
\\draw (0,0) to[L=2m] (0,2)
  to[R=100] (2,2)
  to[C=10n] (4,2)
  to[D] (4,0) -- (0,0);
\\end{circuitikz}`,
			json: JSON.stringify(documentIR, null, 2),
			schemd: pkg === 'layout' ? ladder : circuit
		}
	};
};
