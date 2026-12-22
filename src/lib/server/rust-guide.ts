import { error } from '@sveltejs/kit';
import { compileSchematic } from '@schemd/core';
import { formatSchematicDocument } from '@schemd/core/format';
import { loadConformance } from './conformance';
import { builderSource, rustProject } from '../compilers/rust';
import { playgroundHref } from '../state-uri';
import samples from './spice-examples.json';
import ports from './port-snapshot.json';
import { WEBSITE_CORE_VERSION } from './registry';

export const rust = ports.find((p) => p.repo === 'schemd/core-rs')!;
export const rustLine = rust.version.split('.').slice(0, 2).join('.');
const base = '/docs/rust/' + rustLine + '/';
const tag = 'https://github.com/schemd/core-rs/tree/v' + rust.version;
const guides = [
	[
		'getting-started',
		'First diagram',
		'Keep the drawing in diagram.schemd and the compiler options in main.rs. The project pins schemd-core to the version shown here. Rust 1.85 or later is required.',
		'Run cargo run from the unpacked project directory. The compiler reads the diagram at build time, then writes diagram.svg in the working directory. Edit a value and run again to update it.'
	],
	[
		'builder',
		'Typed builder',
		'Construct components and wires in Rust with SchematicBuilder. Each component closure sets a label, coordinates, color and any options for its kind. Connections use pairs of component IDs and port names.',
		'The builder example expands subcircuits and freezes relative positions. Use the source project to preserve comments and placement rules. Run cargo run --example builder to render the typed version.'
	],
	[
		'rendering',
		'SVG and printing',
		'Use doc.render with RenderOptions for a web figure. Full mode adds accessible node and wire hooks. Use doc.to_resvg_svg for concrete colors and portable, standalone SVG.',
		'Choose Palette::Light or Palette::Dark before rasterizing. The archive writes a light standalone image. The diagram below shows the interactive web representation.'
	],
	[
		'diagnostics',
		'Diagnostics',
		'Use compiler.diagnose to collect independent errors in a single pass. Each diagnostic carries a category, a subcode, a source location and an optional repair hint.',
		'Use error.render_report(source) in a terminal. After compilation, doc.audit() reports connectivity findings separately from syntax and layout errors.'
	],
	[
		'cli',
		'Command line',
		'Install the CLI with the cli feature enabled. Check the source before producing a file. The commands below read diagram.schemd from the downloaded example.',
		'Use --emit snapshot for geometry tests or --emit json for a machine-readable document. Add --warn-overlaps during review. The CLI defaults to standalone SVG.'
	],
	[
		'integrations',
		'Typst and mdBook',
		'The repository includes a Typst WebAssembly plugin and an mdBook preprocessor. Both use the same Rust compiler. Each integration has a separate build and installation guide.',
		'Use the Typst adapter to render SVG bytes in a document. For mdBook, add the preprocessor to your book configuration and place the drawing in a schemd code fence.'
	]
] as const;
export const rustTopics = guides.map(([slug, title]) => ({ slug, title, path: base + slug }));
export function guide(topic: string | undefined, id: string | null) {
	const article = guides.find((g) => g[0] === topic);
	if (topic && !article) error(404, 'Unknown compiler guide');
	const entries = [
		...samples.map(({ id, source, title }) => ({
			id: 'spice-' + id,
			source,
			title,
			bounds: 'auto' as const,
			labels: undefined,
			standard: undefined,
			doc: 'spice'
		})),
		...loadConformance().entries
	];
	const entry =
		entries.find((e) => e.id === id) ??
		entries.find(
			(e) => e.doc === 'overview' && e.source.includes('R2') && e.source.includes('C2')
		) ??
		entries[0]!;
	const { source, bounds, labels, standard, title } = entry;
	const diagram = { source, bounds, labels, standard, title };
	const compiled = compileSchematic(source, {
		bounds,
		labels,
		standard,
		title,
		mode: 'full',
		idPrefix: 'guide'
	});
	const files = rustProject(diagram, rust.version);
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
		article,
		topics: rustTopics,
		rust,
		tag,
		files,
		example: { title, id: entry.id, svg: compiled.svg, bounds, labels, standard },
		snippet: topic ? snippets[topic] : undefined,
		examples: entries.map(({ id, title }) => ({ id, title })),
		play: playgroundHref(WEBSITE_CORE_VERSION, { ...diagram, mode: 'full' }) + '&engine=rust'
	};
}
export type Guide = ReturnType<typeof guide>;
