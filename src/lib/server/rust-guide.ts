import { error } from '@sveltejs/kit';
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
import { RUST_GUIDES } from './rust-topics.ts';
import { WEBSITE_CORE_VERSION } from './registry';

export const rust = ports.find((p) => p.repo === 'schemd/core-rs')!;
export const rustLine = rust.version.split('.').slice(0, 2).join('.');
const base = '/docs/rust/' + rustLine + '/';
const tag = 'https://github.com/schemd/core-rs/tree/v' + rust.version;
export const rustTopics = RUST_GUIDES.map(([slug, title]) => ({ slug, title, path: base + slug }));
export function guide(topic: string | undefined, id: string | null) {
	const article = RUST_GUIDES.find((g) => g[0] === topic);
	if (topic && !article) error(404, 'Unknown compiler guide');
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
	const command = 'cargo install schemd-core --version =' + rust.version + ' --features cli';
	const cli =
		command +
		'\nschemd --check --warn-overlaps diagram.schemd\nschemd --emit snapshot diagram.schemd\nschemd -o diagram.svg diagram.schemd';
	const snippets: Record<string, string> = {
		'getting-started': 'cargo add schemd-core@=' + rust.version + '\ncargo run',
		diagnostics:
			'for issue in compiler.diagnose(source, options) {\n    eprintln!("{}", issue.render_report(source));\n}',
		rendering:
			'use schemd_core::{Mode, RenderOptions};\nlet figure = doc.render(RenderOptions {\n    mode: Mode::Full,\n    ..RenderOptions::default()\n})?;',
		cli,
		integrations: '[preprocessor.schemd]\ncommand = "mdbook-schemd"'
	};
	return {
		nodes: undefined as readonly (readonly [string, string])[] | undefined,
		check: undefined as PinCheck | undefined,
		article,
		topics: rustTopics,
		rust,
		tag,
		files,
		example: {
			...fence,
			id: entry.id,
			svg: compiled.svg,
			nets: traceNets(buildNetlist(compiled.document)),
			wires: plotterEvidence(core, compiled, fence).wires.map(({ line, d }) => ({ line, d }))
		},
		snippet: topic ? snippets[topic] : undefined,
		examples: entries.map(({ id, title }) => ({ id, title })) as { id: string; title: string }[],
		play: playgroundHref(WEBSITE_CORE_VERSION, { ...diagram, mode: 'full' }) + '&engine=rust'
	};
}
export type Guide = ReturnType<typeof guide>;
