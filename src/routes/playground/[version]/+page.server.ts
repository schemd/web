import { getEcosystem } from '#lib/server/ecosystem.ts';
import { localized, localeOf } from '#lib/i18n/index.ts';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getRegistry, resolveReleaseVersion, WEBSITE_CORE_VERSION } from '#lib/server/registry.ts';
import { COMPONENT_KINDS, SCHEMATIC_ORIENTATIONS, SEMANTIC_COLORS } from '@schemd/core';
import { CIRCUITS } from '#lib/circuits.ts';
/*
 * The component vocabulary and its grouping are read straight from the
 * installed compiler via one shared catalogue, so the reference panel is always
 * exactly as current as `@schemd/core` and always agrees with `/coverage`.
 */
import { serializableKindGroups } from '#lib/server/kinds.ts';
import { componentReference, FAMILY_LABEL, FAMILY_ORDER } from '#lib/server/components.ts';

/** Default workspace program shown before the visitor types or shares. */
const STARTER = CIRCUITS.find((circuit) => circuit.id === 'sallen-key')!;
export const _PLAYGROUND_SAMPLE = STARTER.text;

export const load: PageServerLoad = async ({ params, url }) => {
	const registry = await getRegistry();
	const version = resolveReleaseVersion(registry, params.version);
	if (version === undefined) {
		error(404, `No playground release named ${params.version}.`);
	}
	/* Canonicalize aliases (`latest`, `0.3`) to the concrete release URL,
	 * preserving `?code=`/bounds so an opened example survives the hop. */
	if (params.version !== version) {
		redirect(307, localized(`/playground/${version}${url.search}`, localeOf(url.pathname)));
	}
	return {
		version,
		latest: registry.latest,
		/**
		 * The one engine this deployment can actually execute. The playground
		 * compiles every keystroke with the installed `@schemd/core`; it never
		 * re-runs a historical release. Surfacing this lets the toolbar tell the
		 * truth when the visitor is *viewing* an older version.
		 */
		engineVersion: WEBSITE_CORE_VERSION,
		capabilities: (await getEcosystem()).capabilities,
		sample: _PLAYGROUND_SAMPLE,
		starterTitle: STARTER.title,
		kindGroups: serializableKindGroups(),
		kindCount: COMPONENT_KINDS.length,
		colors: [...SEMANTIC_COLORS],
		orientations: [...SCHEMATIC_ORIENTATIONS],
		/* The parts panel and the editor's completion read the compiler's schema. */
		reference: componentReference(),
		families: FAMILY_ORDER.map((family) => ({ family, label: FAMILY_LABEL[family] }))
	};
};
