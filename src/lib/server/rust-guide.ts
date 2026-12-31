import { formatSchematicDocument } from '@schemd/core/format';
import { loadConformance } from './conformance';
import { builderSource, rustProject } from '../compilers/rust';
import { playgroundHref } from '../state-uri';
import { buildNetlist, compileSchematic } from '@schemd/core';
import * as core from '@schemd/core';
import { CIRCUITS } from '#lib/circuits.ts';
import type { PinCheck } from '../continuity/check.ts';
import { traceNets } from '../continuity/nets.ts';
import { plotterEvidence } from '../plotter-evidence.ts';
import ports from './port-snapshot.json';
import { WEBSITE_CORE_VERSION } from './registry';

export const rust = ports.find((p) => p.repo === 'schemd/core-rs')!;

/** One example circuit as a whole Cargo project, with its drawing. */
export function guide(id: string | null) {
	const entries = [
		...CIRCUITS.filter((item) => item.from === 'schemd').map(({ id, text, title }) => ({
			id,
			source: text,
			title,
			bounds: 'auto' as const,
			labels: undefined,
			standard: undefined
		})),
		...loadConformance().entries
	];
	const entry = entries.find((e) => e.id === id) ?? entries.find((e) => e.id === 'divider')!;
	const { source, bounds, labels, standard, title } = entry;
	const diagram = { source, bounds, labels, standard, title };
	const fence = { bounds, labels, standard, title };
	const compiled = compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'guide' });
	const files: Record<string, string> = rustProject(diagram, rust.version);
	files['examples/builder.rs'] = builderSource(
		diagram,
		compiled.document,
		formatSchematicDocument(compiled.document, { standard: standard ?? 'ieee' })
	);
	return {
		nodes: undefined as readonly (readonly [string, string])[] | undefined,
		check: undefined as PinCheck | undefined,
		rust,
		/** The compiler that drew `example`. `rust.core` is the release that the crate says it follows. */
		coreVersion: WEBSITE_CORE_VERSION,
		files,
		example: {
			...fence,
			id: entry.id,
			svg: compiled.svg,
			nets: traceNets(buildNetlist(compiled.document)),
			wires: plotterEvidence(core, compiled, fence).wires.map(({ line, d }) => ({ line, d }))
		},
		examples: entries.map(({ id, title }) => ({ id, title })) as { id: string; title: string }[],
		play: playgroundHref(WEBSITE_CORE_VERSION, { ...diagram, mode: 'full' }) + '&engine=rust'
	};
}
export type Guide = ReturnType<typeof guide>;
