/**
 * Ask a package to do one thing to one circuit.
 *
 * The server uses this for the first paint and a worker uses it for the reader's own circuit, so
 * both show the package's real answer. Only the Rust modules differ: the page runs them, while
 * the server reads recordings made from the same modules (see `scripts/build-convert.ts`).
 */
import type { SchematicLabelMode, SchematicStandard } from '@schemd/core';
import type { Circuit, Notation } from '../circuits.ts';
import type { Conversion, ConversionOptions, Operation } from '../convert/adapter.ts';
import { builderSource } from '../compilers/rust.ts';
import {
	checkPins,
	checkSpice,
	kicadGroups,
	spiceGroups,
	spiceNodes,
	type PinCheck
} from '../continuity/check.ts';
import type { ArrivalSpan } from './arrival.ts';
import { traceNets, type RememberedNet, type TracedNet } from '../continuity/nets.ts';
import { plotterEvidence } from '../plotter-evidence.ts';
import type { SourceLanguage } from '../source-tokens.ts';

export interface Fence {
	readonly title: string;
	readonly bounds: 'auto' | { readonly width: number; readonly height: number };
	readonly labels?: SchematicLabelMode;
	readonly standard?: SchematicStandard;
}

export interface RustOutput {
	readonly svg: string;
	readonly snapshot: string;
}

/** The two Rust modules, wherever they run. */
export interface NativeTools {
	convert(
		operation: Operation,
		source: string,
		options?: ConversionOptions
	): Conversion | Promise<Conversion>;
	/** Rejects when this browser cannot run the module or the source does not compile. */
	rust(source: string, fence: Fence): RustOutput | Promise<RustOutput>;
}

export interface Prepared {
	readonly title: string;
	readonly from: Notation;
	/** The circuit as it arrived. */
	readonly text: string;
	/** The same circuit in schemd. */
	readonly source: string;
	readonly fence: Fence;
	/** For CircuiTikZ: which line of the TeX made each schemd line. */
	readonly spans?: readonly ArrivalSpan[];
}

export interface View {
	readonly text: string;
	readonly language: SourceLanguage;
	/** Set when the format cannot hold this circuit. `text` is empty then. */
	readonly refused?: string;
	readonly nodes?: readonly (readonly [string, string])[];
	readonly check?: PinCheck;
}

export interface Drawing {
	readonly svg: string;
	readonly wires: readonly { readonly line: number; readonly d: string }[];
	readonly nets: readonly TracedNet[];
	readonly parts: number;
}

export interface Answer extends View {
	/** The short call shown beside the result. */
	readonly call: string;
	readonly callLanguage: SourceLanguage;
	/** Set when the two compilers were compared. */
	readonly bytes?: { readonly count: number; readonly same: boolean };
	/** Set when an import compared its own result with the file it read. */
	readonly verified?: boolean;
	/** What an import could not keep, in the words of the package. */
	readonly warnings?: readonly string[];
	/** Set when the answer places the parts somewhere new, so that is what a page draws. */
	readonly draws?: string;
}

export interface LayoutChoices {
	readonly columnGap: number;
	readonly rowGap: number;
	readonly crossingSweeps: number;
	readonly autoOrient: boolean;
}
export const LAYOUT: LayoutChoices = {
	columnGap: 80,
	rowGap: 70,
	crossingSweeps: 4,
	autoOrient: true
};

const print = (value: unknown) => JSON.stringify(value, null, 2);
const count = (value: number) => value.toLocaleString('en');
const reason = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Long output is cut, and says so. The runnable file prints all of it. */
export const shorten = (text: string, limit = 6_000) =>
	text.length > limit
		? text.slice(0, limit) + `\n… ${count(text.length - limit)} more characters`
		: text;

/** Remove every coordinate, so a layout has something to do. */
export const withoutPositions = (source: string) =>
	source
		.split('\n')
		.map((line) => line.replace(/^(\s*[\w-]+:[\w-]+(?:\s+"[^"]*")?)\s+at\s*\([^)]*\)/, '$1'))
		.join('\n');

/** Drop one letter from the first kind, for the calls that show a mistake. */
export const misspelt = (source: string) => source.replace(/^([a-z]+)[a-z]:/m, '$1:');

/** A circuit read from a file of another program. */
export interface Imported {
	readonly source: string;
	readonly fence: Fence;
	/** The converter compiled its own result and found the same connections. */
	readonly verified: boolean;
	readonly warnings: readonly string[];
}

export async function importFile(
	from: 'spice' | 'kicad',
	text: string,
	title: string,
	tools: NativeTools
): Promise<Imported> {
	const fence: Fence = { title, bounds: 'auto' };
	const made = await tools.convert(from === 'spice' ? 'from-spice' : 'from-kicad', text);
	const { verified, warnings } = made;
	if (from === 'kicad') return { source: made.text, fence, verified, warnings };
	/* A netlist has no positions, so the layout supplies them. */
	const { layoutSchematic } = await import('@schemd/layout');
	const placed = layoutSchematic(made.text, { fence, ...LAYOUT });
	return { source: placed.ok ? placed.source : made.text, fence, verified, warnings };
}

export async function prepare(circuit: Circuit, tools: NativeTools): Promise<Prepared> {
	const { title, from, text } = circuit;
	const fence: Fence = { title, bounds: 'auto' };
	const done = (source: string, own: Partial<Fence> = {}): Prepared => ({
		title,
		from,
		text,
		source,
		fence: { ...fence, ...own }
	});
	if (from === 'tex') {
		const { convertCircuitikz } = await import('@schemd/circuitikz');
		const result = convertCircuitikz(text, { title });
		if (!result.ok || !result.source || !result.fence)
			throw new Error(result.diagnostics[0]?.message);
		return { ...done(result.source, result.fence), spans: result.sourceMap };
	}
	if (from === 'json') {
		const { jsonToSchemd } = await import('@schemd/json');
		const result = jsonToSchemd(JSON.parse(text));
		if (!result.ok) throw new Error(result.issues[0]?.message);
		return done(result.source);
	}
	if (from === 'spice' || from === 'kicad')
		return done((await importFile(from, text, title, tools)).source);
	return done(text);
}

export async function drawing(
	{ source, fence }: Pick<Prepared, 'source' | 'fence'>,
	idPrefix = 'net',
	/** The nets of the last drawing, so a net keeps its colour through an edit. */
	previous: readonly RememberedNet[] = []
): Promise<Drawing> {
	const core = await import('@schemd/core');
	const result = core.compileSchematic(source, { ...fence, mode: 'full', idPrefix });
	return {
		svg: result.svg,
		wires: plotterEvidence(core, result, fence).wires.map(({ line, d }) => ({ line, d })),
		nets: traceNets(core.buildNetlist(result.document), previous),
		parts: result.document.components.length
	};
}

export type ViewId = 'spice' | 'kicad' | 'json' | 'words';

/** The circuit in another format, with what was compared to say so. */
export async function view(
	id: ViewId,
	{ source, fence }: Pick<Prepared, 'source' | 'fence'>,
	nets: readonly TracedNet[],
	tools: NativeTools,
	options: ConversionOptions = { strict: true }
): Promise<View> {
	const language: SourceLanguage =
		id === 'json' ? 'json' : id === 'spice' ? 'spice' : id === 'kicad' ? 'kicad' : 'text';
	try {
		if (id === 'json') {
			const [{ buildNetlist, parseSchematic }, { jsonToSchemd, schemdToJson }] = await Promise.all([
				import('@schemd/core'),
				import('@schemd/json')
			]);
			const document = schemdToJson(source, fence);
			/* The check reads the JSON back and compares what that connects. */
			const back = jsonToSchemd(document);
			if (!back.ok) throw new Error(back.issues[0]?.message);
			const read = buildNetlist(parseSchematic(back.source, fence)).nets;
			return {
				text: print(document),
				language,
				check: checkPins(
					nets,
					read.map((net) => net.terminals.map((pin) => pin.componentId + '.' + pin.port))
				)
			};
		}
		if (id === 'words') {
			const [{ parseSchematic }, { describeSchematic }] = await Promise.all([
				import('@schemd/core'),
				import('@schemd/core/describe')
			]);
			const { headline, inventory, connections } = describeSchematic(parseSchematic(source, fence));
			return { text: [headline, '', inventory, '', ...connections].join('\n'), language };
		}
		if (id === 'spice') {
			const [{ parseSchematic }, { text, pins }] = await Promise.all([
				import('@schemd/core'),
				tools.convert('to-spice', source, options)
			]);
			return {
				text: text.trim(),
				language,
				nodes: [...spiceNodes(nets, spiceGroups(pins))],
				check: checkSpice(text, parseSchematic(source, fence).components, nets)
			};
		}
		const { text } = await tools.convert('to-kicad', source);
		return { text: text.trim(), language, check: checkPins(nets, kicadGroups(text)) };
	} catch (error) {
		return { text: '', language, refused: reason(error) };
	}
}

/** What the SPICE import reads: the reader's own deck, or this circuit exported as one. */
export const spiceDeck = async (
	{ from, text, source }: Pick<Prepared, 'from' | 'text' | 'source'>,
	tools: Pick<NativeTools, 'convert'>
): Promise<string> =>
	from === 'spice' ? text : (await tools.convert('to-spice', source, { strict: true })).text;

const js = (lines: string) => ({ call: lines, callLanguage: 'ts' as const });
const rs = (lines: string) => ({ call: lines, callLanguage: 'rust' as const });
const fenceText = (fence: Fence) =>
	`{ title: ${JSON.stringify(fence.title)}, bounds: ${fence.bounds === 'auto' ? "'auto'" : JSON.stringify(fence.bounds)} }`;

async function ask(
	slug: string,
	id: string,
	circuit: Prepared,
	tools: NativeTools,
	layout: Partial<LayoutChoices>
): Promise<Answer> {
	const { source, fence, text } = circuit;
	const F = fenceText(fence);
	const core = await import('@schemd/core');
	const nets = () => traceNets(core.buildNetlist(core.parseSchematic(source, fence)));

	if (slug === 'core') {
		const from = (name: string, path = '') => `import { ${name} } from '@schemd/core${path}';\n\n`;
		switch (id) {
			case 'compile': {
				const result = core.compileSchematic(source, fence);
				return {
					...js(
						from('compileSchematic') +
							`const { svg, sheet, metrics } =\n  compileSchematic(source, ${F});`
					),
					language: 'text',
					text:
						print({ sheet: result.sheet, metrics: result.metrics }) +
						'\n\n' +
						shorten(result.svg.replace(/></g, '>\n<'), 3_000)
				};
			}
			case 'diagnose': {
				const { diagnoseSchematicStructured } = await import('@schemd/core/diagnostics');
				return {
					...js(
						from('diagnoseSchematicStructured', '/diagnostics') +
							`diagnoseSchematicStructured(brokenSource, ${F});`
					),
					language: 'json',
					text: print(diagnoseSchematicStructured(misspelt(source), fence))
				};
			}
			case 'audit': {
				const { auditSchematic } = await import('@schemd/core/diagnostics');
				const { diagnostics, labelOverlaps } = auditSchematic(source, fence);
				return {
					...js(
						from('auditSchematic', '/diagnostics') +
							`const { diagnostics, labelOverlaps } =\n  auditSchematic(source, ${F});`
					),
					language: 'json',
					text: print({ diagnostics, labelOverlaps })
				};
			}
			case 'netlist':
				return {
					...js(
						from('parseSchematic, buildNetlist') +
							'const { edges } = buildNetlist(parseSchematic(source, fence));'
					),
					language: 'text',
					text: core
						.buildNetlist(core.parseSchematic(source, fence))
						.edges.map(
							({ from: a, to: b, netId, line }) =>
								`${a.componentId}.${a.port} -> ${b.componentId}.${b.port}   net=${netId}   line ${line}`
						)
						.join('\n')
				};
			case 'describe':
				return {
					...js(from('describeSchematic', '/describe') + 'describeSchematic(document).text;'),
					...(await view('words', circuit, nets(), tools))
				};
			case 'decompile': {
				const { parseSchematicSvg } = await import('@schemd/core/decompile');
				const { svg } = core.compileSchematic(source, { ...fence, mode: 'full' });
				const { components, connections } = parseSchematicSvg(svg);
				return {
					...js(
						from('parseSchematicSvg', '/decompile') +
							'const { components, connections } = parseSchematicSvg(svg);'
					),
					language: 'json',
					text: print({
						components: components.map(({ kind, id: name, label }) => ({ kind, id: name, label })),
						connections
					})
				};
			}
			default: {
				const { formatSchematicDocument } = await import('@schemd/core/format');
				return {
					...js(from('formatSchematicDocument', '/format') + 'formatSchematicDocument(document);'),
					language: 'schemd',
					text: formatSchematicDocument(core.parseSchematic(source, fence)).trim()
				};
			}
		}
	}

	if (slug === 'layout') {
		const { layoutSchematic } = await import('@schemd/layout');
		const choices = { ...LAYOUT, ...layout };
		const result = layoutSchematic(withoutPositions(source), { fence, ...choices });
		if (!result.ok) throw new Error(result.diagnostics[0]?.message);
		const call = js(
			"import { layoutSchematic } from '@schemd/layout';\n\nconst result = layoutSchematic(source, {\n" +
				Object.entries(choices)
					.map(([key, value]) => `  ${key}: ${value}`)
					.join(',\n') +
				'\n});' +
				(id === 'layout'
					? ''
					: id === 'places'
						? '\nresult.placements;'
						: '\nresult.labelAdjustments;')
		);
		const draws = result.source;
		if (id === 'layout') return { ...call, draws, language: 'schemd', text: draws.trim() };
		if (id === 'labels')
			return { ...call, draws, language: 'json', text: print(result.labelAdjustments) };
		return {
			...call,
			draws,
			language: 'text',
			text: result.placements
				.map(
					(place) =>
						`${place.id.padEnd(8)} layer ${place.layer}  row ${place.row}  ${place.role.padEnd(6)}  (${place.x}, ${place.y})`
				)
				.join('\n')
		};
	}

	if (slug === 'json') {
		const json = await import('@schemd/json');
		const from = (name: string) => `import { ${name} } from '@schemd/json';\n\n`;
		if (id === 'to')
			return {
				...js(from('schemdToJson') + `schemdToJson(source, ${F});`),
				...(await view('json', circuit, nets(), tools))
			};
		if (id === 'schema')
			return {
				...js(from('getSchemdJsonSchema') + 'getSchemdJsonSchema();'),
				language: 'json',
				text: shorten(print(json.getSchemdJsonSchema()), 5_000)
			};
		const document = json.schemdToJson(source, fence);
		if (id === 'from') {
			const result = json.jsonToSchemd(document);
			if (!result.ok) throw new Error(result.issues[0]?.message);
			return {
				...js(from('jsonToSchemd') + 'const result = jsonToSchemd(document);'),
				language: 'schemd',
				text: result.source.trim()
			};
		}
		const broken = structuredClone(document) as unknown as {
			components: { kind: string }[];
			connections: { to: string }[];
		};
		broken.components[0]!.kind += 'x';
		const last = broken.connections.at(-1);
		if (last) last.to = 'nowhere';
		return {
			...js(from('validateSchemdJson') + 'validateSchemdJson(brokenDocument);'),
			language: 'json',
			text: print(json.validateSchemdJson(broken))
		};
	}

	if (slug === 'mcp') {
		const [{ createSchemdMcpServer }, { schemdToJson }] = await Promise.all([
			import('@schemd/mcp'),
			import('@schemd/json')
		]);
		const whole = mcpArguments(id, circuit, {
			json: () => schemdToJson(source, fence),
			svg: () => core.compileSchematic(source, { ...fence, mode: 'full' }).svg
		});
		const answer = createSchemdMcpServer().callTool(id, whole);
		return {
			call: print({ name: id, arguments: abridge(whole, 60) }),
			callLanguage: 'json',
			language: 'json',
			text: shorten(print(abridge(answer.structuredContent ?? answer.content, 220)))
		};
	}

	if (slug === 'circuitikz') {
		const { convertCircuitikz, connectivityOf } = await import('@schemd/circuitikz');
		const from = "import { convertCircuitikz } from '@schemd/circuitikz';\n\n";
		if (id === 'refuse')
			return {
				...js(from + 'convertCircuitikz(texWithAnUnknownPart).diagnostics;'),
				language: 'json',
				text: print(convertCircuitikz(text.replace(/R=\w+/, 'memristor')).diagnostics)
			};
		const result = convertCircuitikz(text, { title: fence.title });
		if (!result.ok || !result.source) throw new Error(result.diagnostics[0]?.message);
		if (id === 'convert')
			return {
				...js(from + 'const { ok, source, diagnostics } = convertCircuitikz(tex);'),
				language: 'schemd',
				text: result.source.trim()
			};
		if (id === 'map') {
			const lines = result.source.split('\n');
			return {
				...js(from + 'convertCircuitikz(tex).sourceMap;'),
				language: 'text',
				text: result.sourceMap
					.map(
						(entry) =>
							`TeX ${entry.line}:${entry.column}-${entry.endColumn}`.padEnd(14) +
							`line ${String(entry.schemdLine).padEnd(3)} ${lines[entry.schemdLine - 1] ?? ''}`
					)
					.join('\n')
			};
		}
		return {
			...js("import { connectivityOf } from '@schemd/circuitikz';\n\nconnectivityOf(netlist);"),
			language: 'text',
			text: connectivityOf(core.buildNetlist(core.parseSchematic(source, fence)))
				.map((pins) => pins.join('  '))
				.join('\n')
		};
	}

	if (slug === 'core-rs') {
		if (id === 'builder') {
			const { formatSchematicDocument } = await import('@schemd/core/format');
			const document = core.parseSchematic(source, fence);
			return {
				...rs('use schemd_core::SchematicBuilder;\n\nlet circuit = SchematicBuilder::new();'),
				language: 'rust',
				text: builderSource(
					{ source, ...fence },
					core.compileSchematic(source, fence).document,
					formatSchematicDocument(document, { standard: fence.standard ?? 'ieee' })
				).trim()
			};
		}
		const made = await tools.rust(source, fence);
		if (id === 'snapshot')
			return {
				...rs(
					'let doc = schemd_core::Compiler::default().compile(source)?;\nprintln!("{}", doc.snapshot());'
				),
				language: 'text',
				text: made.snapshot.trim()
			};
		const own = ownSvg(core, source, fence);
		const size = (svg: string) => count(new TextEncoder().encode(svg).length);
		return {
			...rs(
				'let mut compiler = schemd_core::Compiler::default();\nlet doc = compiler.compile(source)?;\nlet svg = doc.to_svg()?;'
			),
			language: 'text',
			bytes: { count: new TextEncoder().encode(made.svg).length, same: made.svg === own },
			text:
				`schemd-core   ${size(made.svg)} bytes\n@schemd/core  ${size(own)} bytes\n\n` +
				shorten(made.svg.replace(/></g, '>\n<'), 3_000)
		};
	}

	if (slug === 'spice') {
		if (id === 'export')
			return {
				...rs(
					'use schemd_spice::{export_source, ExportOptions};\n\nlet options = ExportOptions { strict: true, ..Default::default() };\nlet out = export_source(source, &options)?;'
				),
				...(await view('spice', circuit, nets(), tools))
			};
		if (id === 'ltspice')
			return {
				...rs(
					'use schemd_spice::{export_source, ExportOptions, SpiceDialect};\n\nlet options = ExportOptions {\n    strict: true,\n    dialect: SpiceDialect::LtSpice,\n    ..Default::default()\n};\nlet out = export_source(source, &options)?;'
				),
				...(await view('spice', circuit, nets(), tools, { strict: true, ltspice: true }))
			};
		if (id === 'nodes') {
			const { pins } = await tools.convert('to-spice', source, { strict: true });
			return {
				...rs('let out = export_source(source, &options)?;\nout.node_map;'),
				language: 'text',
				text: [...spiceGroups(pins)]
					.map(([node, list]) => node.padEnd(10) + list.join('  '))
					.join('\n')
			};
		}
		const made = await tools.convert('from-spice', await spiceDeck(circuit, tools));
		return {
			...rs(
				'use schemd_spice::import_spice;\n\nlet out = import_spice(deck, &Default::default())?;\nassert!(out.verified);'
			),
			language: 'schemd',
			verified: made.verified,
			warnings: made.warnings,
			text: made.text.trim()
		};
	}

	if (id === 'netlist')
		return {
			...rs('use schemd_kicad::export_kicad_netlist;\n\nlet net = export_kicad_netlist(source)?;'),
			...(await view('kicad', circuit, nets(), tools))
		};
	const arrange = id === 'arrange';
	const made = await tools.convert('from-kicad', text, arrange ? { arrange } : undefined);
	return {
		...rs(
			arrange
				? 'use schemd_kicad::{import_kicad_sch, ImportOptions, LayoutMode};\n\nlet options = ImportOptions { layout: LayoutMode::Auto, ..Default::default() };\nlet out = import_kicad_sch(sheet, &options)?;'
				: 'use schemd_kicad::{import_kicad_sch, ImportOptions};\n\nlet out = import_kicad_sch(sheet, &ImportOptions::default())?;\nassert!(out.verified);'
		),
		language: 'schemd',
		verified: made.verified,
		warnings: made.warnings,
		draws: made.text,
		text: made.text.trim()
	};
}

const ownSvg = (core: typeof import('@schemd/core'), source: string, fence: Fence) =>
	core.compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'play' }).svg;

/** The same circuit as each compiler writes it, for a page that shows both files. */
export async function bothFiles(
	{ source, fence }: Pick<Prepared, 'source' | 'fence'>,
	tools: NativeTools
): Promise<{ readonly typescript: string; readonly rust: string }> {
	return {
		typescript: ownSvg(await import('@schemd/core'), source, fence),
		rust: (await tools.rust(source, fence)).svg
	};
}

/** The arguments a client would send for one MCP tool. */
export function mcpArguments(
	id: string,
	{ source, fence, title }: Pick<Prepared, 'source' | 'fence' | 'title'>,
	make: { json(): unknown; svg(): string }
): Record<string, unknown> {
	switch (id) {
		case 'schemd_diagnose':
			return { source: misspelt(source) };
		case 'schemd_layout':
			return { source: withoutPositions(source) };
		case 'schemd_from_json':
			return { document: make.json(), compile: false };
		case 'schemd_patch':
			return { source, edits: [] };
		case 'schemd_decompile':
			return { svg: make.svg() };
		case 'schemd_schema':
			return { kind: /^([\w-]+):/m.exec(source)?.[1] ?? 'resistor' };
		case 'schemd_compile':
			return { source, fence: { title: title || fence.title } };
		default:
			return { source };
	}
}

/** Shorten long strings inside a JSON value, and say how much was left out. */
function abridge(value: unknown, limit: number): unknown {
	if (typeof value === 'string')
		return value.length > limit
			? value.slice(0, limit) + `… ${count(value.length - limit)} more characters`
			: value;
	if (Array.isArray(value)) return value.map((item) => abridge(item, limit));
	if (typeof value === 'object' && value !== null)
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, abridge(item, limit)])
		);
	return value;
}

/** Run one function. A refusal is an answer too, so it is returned and not thrown. */
export async function run(
	slug: string,
	id: string,
	circuit: Prepared,
	tools: NativeTools,
	layout: Partial<LayoutChoices> = {}
): Promise<Answer> {
	try {
		return await ask(slug, id, circuit, tools, layout);
	} catch (error) {
		return { call: '', callLanguage: 'text', text: '', language: 'text', refused: reason(error) };
	}
}
