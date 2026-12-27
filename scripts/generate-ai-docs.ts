/**
 * Deterministically generate AI discovery & reference artifacts from the
 * installed `@schemd/core` schema and real docs corpus:
 *
 *   - src/lib/server/ai-docs/llms.txt       (compact llms.txt index & syntax card)
 *   - src/lib/server/ai-docs/llms-full.txt  (complete schema-derived DSL & port reference)
 *   - src/lib/server/ai-docs/SKILL.md       (drop-in agent skill with compile-verified examples)
 *
 * Pass `--check` to verify that committed files match the generator output
 * byte-for-byte and that every `schemd` fence inside them compiles cleanly.
 */
import { PACKAGES } from '../src/lib/packages/catalog.ts';
import { packageHref } from '../src/lib/package-href.ts';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
	COMPONENT_KINDS,
	compileSchematic,
	parseSchematicFence,
	SCHEMATIC_LABEL_MODES,
	SCHEMATIC_LABEL_POSITIONS,
	SCHEMATIC_LIMITS,
	SCHEMATIC_ORIENTATIONS,
	SCHEMATIC_PALETTES,
	SCHEMATIC_PLACEMENT_KINDS,
	SCHEMATIC_RULE_CODES,
	SCHEMATIC_RULES,
	SCHEMATIC_SIGNAL_KINDS,
	SCHEMATIC_SIGNAL_MARKERS,
	SCHEMATIC_STANDARDS,
	SEMANTIC_COLORS,
	UML_RELATION_KINDS
} from '@schemd/core';
import {
	describeComponentPorts,
	SCHEMATIC_ANNOTATION_SCHEMA,
	SCHEMATIC_COMPONENT_SCHEMAS,
	type SchematicComponentFamily,
	type SchematicOptionSchema
} from '@schemd/core/schema';
import {
	SCHEMATIC_GRAMMAR_VERSION,
	SCHEMATIC_LANGUAGE_DESCRIPTOR,
	SCHEMATIC_MATH_COMMANDS
} from '@schemd/core/grammar';
import { checkLabelOverlaps, SCHEMATIC_DIAGNOSTIC_SUBCODES } from '@schemd/core/diagnostics';

const ROOT = process.cwd();
const SITE = 'https://schemd.johnowolabiidogun.dev';
const DOCS_ROOT = join(ROOT, 'src/lib/content/schemd');
const OUTPUT_ROOT = join(ROOT, 'src/lib/server/ai-docs');
const FENCE_RE = /^```(schemd[^\n]*)\n([\s\S]*?)^```$/gm;

interface DocPageSummary {
	readonly id: string;
	readonly label: string;
	readonly title: string;
	readonly summary: string;
	readonly order: number;
}

function parseDocMeta(markdown: string): DocPageSummary | undefined {
	const match = /<!--\s*schemd-doc:\s*([\s\S]*?)-->/.exec(markdown);
	if (match === null) return undefined;
	const fields = new Map<string, string>();
	for (const part of match[1]!.split(';')) {
		const eq = part.indexOf('=');
		if (eq > 0) fields.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
	}
	const id = fields.get('id');
	const label = fields.get('label');
	const title = fields.get('title');
	const summary = fields.get('summary');
	const order = Number(fields.get('order') ?? '999');
	if (!id || !label || !title || !summary) return undefined;
	return { id, label, title, summary, order };
}

interface PackageGuides {
	readonly name: string;
	readonly line: string;
	readonly pages: readonly DocPageSummary[];
}

async function readPages(directory: string): Promise<readonly DocPageSummary[]> {
	const pages: DocPageSummary[] = [];
	for (const file of (await readdir(directory)).filter((name) => name.endsWith('.md'))) {
		const meta = parseDocMeta(await readFile(join(directory, file), 'utf8'));
		if (meta !== undefined) pages.push(meta);
	}
	return pages.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id, 'en-US'));
}

const newestFirst = (a: string, b: string) => b.localeCompare(a, 'en', { numeric: true });

/** The newest guides of every other package, at the addresses the site gives them. */
async function packageGuides(): Promise<readonly PackageGuides[]> {
	return Promise.all(
		PACKAGES.filter(({ slug }) => slug !== 'core').map(async ({ slug, name }) => {
			const library = slug === 'core-rs' ? 'rust' : slug;
			const root = join(ROOT, 'src/lib/content/packages', library);
			const line = (await readdir(root)).sort(newestFirst)[0]!;
			return { name, line: `${library}/${line}`, pages: await readPages(join(root, line)) };
		})
	);
}

async function latestDocLine(): Promise<{
	readonly line: string;
	readonly coreVersion: string;
	readonly pages: readonly DocPageSummary[];
}> {
	const installedPkg = await readFile(
		join(ROOT, 'node_modules/@schemd/core/package.json'),
		'utf8'
	).catch(() => undefined);
	const coreVersion = installedPkg
		? (JSON.parse(installedPkg) as { version: string }).version
		: (
				JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8')) as {
					dependencies: Record<string, string>;
				}
			).dependencies['@schemd/core']!.replace(/^[^0-9]*/, '');
	const line = (await readdir(DOCS_ROOT))
		.filter((name) => /^\d+\.\d+$/.test(name))
		.sort(newestFirst)[0]!;
	return { line, coreVersion, pages: await readPages(join(DOCS_ROOT, line)) };
}

function formatOption(opt: SchematicOptionSchema): string {
	switch (opt.type) {
		case 'enum': {
			const byType =
				opt.valuesByType === undefined
					? ''
					: ` (${Object.entries(opt.valuesByType)
							.map(([type, values]) => `${type}: ${values.join('|')}`)
							.join('; ')})`;
			return `${opt.name}=${opt.values.join('|')}${opt.default === undefined ? '' : ` (default ${opt.default})`}${byType}`;
		}
		case 'integer':
		case 'number':
			return `${opt.name}:${opt.type}[${opt.min}..${opt.max}]${opt.default === undefined ? '' : ` (default ${opt.default})`}`;
		case 'text':
			return `${opt.name}:text`;
		case 'pins':
			return `${opt.name}:pins(csv,max ${opt.maxItems})`;
		case 'rows':
			return `${opt.name}:rows(semicolon,max ${opt.maxItems})`;
	}
}

function defaultPortsFor(kind: (typeof COMPONENT_KINDS)[number]): string {
	if (kind === 'ic') return 'declared pins (left/right/top/bottom)';
	return describeComponentPorts(kind).join(', ');
}

function renderFamilyTable(family: SchematicComponentFamily): string {
	const rows = COMPONENT_KINDS.filter((k) => SCHEMATIC_COMPONENT_SCHEMAS[k].family === family).map(
		(kind) => {
			const schema = SCHEMATIC_COMPONENT_SCHEMAS[kind];
			const opts = schema.options
				.filter((o) => o.name !== 'labels' && o.name !== 'label-pos')
				.map(formatOption)
				.join('; ');
			return `| \`${kind}\` | ${defaultPortsFor(kind)} | ${opts || 'none'} |`;
		}
	);
	return [
		'| Kind | Default ports | Options (plus `labels`, `label-pos` on non-UML) |',
		'| --- | --- | --- |',
		...rows
	].join('\n');
}

const EXAMPLE_RC = [
	'```schemd bounds="auto" title="RC low-pass filter"',
	'source:VIN "V_{in}" at (80, 140) #blue [type=voltage-ac]',
	'resistor:R1 "1 k\\Omega" right-of VIN by 160 #amber',
	'junction:VOUT "V_{out}" right-of R1 by 160 #cyan',
	'capacitor:C1 "100 nF" below VOUT by 120 #cyan [orientation=down label-pos=right]',
	'ground:GND below C1 by 80 #slate [label-pos=bottom]',
	'',
	'VIN.positive -> R1.in #blue [ortho]',
	'R1.out -> VOUT.node #amber [ortho]',
	'VOUT.node -> C1.in #cyan [ortho]',
	'C1.out -> GND.in #slate [ortho]',
	'VIN.negative -> GND.in #slate [ortho]',
	'```'
].join('\n');

const EXAMPLE_REFERENCES = [
	'```schemd bounds="auto" title="Divider with reference directions"',
	'source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]',
	'resistor:R1 "2.2 k\\Omega" at (290, 90) #amber',
	'resistor:R2 "1 k\\Omega" at (480, 200) #amber [orientation=down label-pos=left]',
	'ground:G1 at (290, 350) #slate [labels=none]',
	'',
	'V1.positive -> R1.in #blue [ortho]',
	'R1.out -> R2.in #cyan [ortho]',
	'R2.out -> G1.in #slate [ortho]',
	'V1.negative -> G1.in #slate [ortho]',
	'',
	'voltage "V_1" across R1.in -> R1.out',
	'voltage "V_2" across R2.in -> R2.out [style=signs]',
	'current "I" along V1.positive -> R1.in',
	'```'
].join('\n');

/** The options of each kind of reference, as the schema of the installed compiler lists them. */
const REFERENCE_SIDES = SCHEMATIC_ANNOTATION_SCHEMA.sides.join('|');
const REFERENCE_FORMS = [
	`voltage "optional label" across A.port -> B.port #color [side=${REFERENCE_SIDES} style=${SCHEMATIC_ANNOTATION_SCHEMA.styles.join('|')}]`,
	`current "optional label" along A.port -> B.port #color [side=${REFERENCE_SIDES} pos=${SCHEMATIC_ANNOTATION_SCHEMA.positions.join('|')}]`
];

const EXAMPLE_DRAFT = [
	'```schemd bounds="auto" title="Coordinate-free divider"',
	'source:V1 "5 V" #blue [type=battery]',
	'resistor:R1 "10 k\\Omega" #amber',
	'resistor:R2 "10 k\\Omega" #amber',
	'ground:G1 #slate [label-pos=bottom]',
	'',
	'V1.positive -> R1.in #blue [ortho]',
	'R1.out -> R2.in #amber [ortho]',
	'R2.out -> G1.in #slate [ortho]',
	'V1.negative -> G1.in #slate [ortho]',
	'```'
].join('\n');

const EXAMPLE_QUANTUM = [
	'```schemd bounds="auto" title="Bell state preparation"',
	'prepare:Q0 "|0\\rangle" at (80, 100) #purple',
	'prepare:Q1 "|0\\rangle" at (80, 200) #purple',
	'hadamard:H0 "H" right-of Q0 by 120 #purple',
	'cnot:CX "CNOT" at (440, 150) #purple [fit=wires]',
	'measure:M0 at (620, 100) #cyan',
	'measure:M1 at (620, 200) #cyan',
	'',
	'Q0.out -> H0.in #purple [line quantum]',
	'H0.out -> CX.in1 #purple [line quantum]',
	'Q1.out -> CX.in2 #purple [line quantum]',
	'CX.out1 -> M0.in #cyan [line quantum]',
	'CX.out2 -> M1.in #cyan [line quantum]',
	'```'
].join('\n');

const EXAMPLE_SUBCIRCUIT = [
	'```schemd bounds="auto" title="Reusable divider subcircuit"',
	'subcircuit divider [top="10 k\\Omega" bottom="10 k\\Omega"] {',
	'  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down label-pos=left]',
	'  resistor:RB "{{bottom}}" below RT by 60 #amber [orientation=down label-pos=left]',
	'  RT.out -> RB.in #amber [ortho]',
	'  expose in = RT.in',
	'  expose mid = RT.out',
	'  expose gnd = RB.out',
	'}',
	'source:V1 "12 V" at (80, 160) #blue [type=voltage-dc]',
	'divider:U1 at (260, 100) [top="22 k\\Omega" bottom="10 k\\Omega"]',
	'testpoint:TP "V_{mid}" at (440, 160) #emerald',
	'ground:G1 at (260, 420) #slate [label-pos=bottom]',
	'',
	'V1.positive -> U1.in #blue [ortho]',
	'U1.mid -> TP.node #emerald [ortho]',
	'U1.gnd -> G1.in #slate [ortho]',
	'V1.negative -> G1.in #slate [ortho]',
	'```'
].join('\n');

function buildLlmsTxt(
	line: string,
	coreVersion: string,
	pages: readonly DocPageSummary[],
	libraries: readonly PackageGuides[]
): string {
	const pageLines = pages.map((p) => `- [${p.label}](${SITE}/docs/${line}/${p.id}): ${p.summary}`);
	return [
		'# schemd',
		'',
		`> Zero-dependency, deterministic text-to-SVG compiler for electrical, digital, quantum, and UML diagrams (\`@schemd/core@${coreVersion}\`, ${COMPONENT_KINDS.length} component kinds, no DOM or font engine).`,
		'',
		'## AI reference files',
		'',
		`- [Full DSL & port reference](${SITE}/llms-full.txt): Complete schema-derived catalogue of all ${COMPONENT_KINDS.length} component kinds, default ports, options, all ${Object.keys(SCHEMATIC_MATH_COMMANDS).length} math commands, ${SCHEMATIC_DIAGNOSTIC_SUBCODES.length} diagnostic sub-codes, rules, and verified examples.`,
		`- [Agent skill (SKILL.md)](${SITE}/SKILL.md): Concise instructions and self-repair workflow for LLM coding and research agents.`,
		`- [Machine grammar explorer](${SITE}/grammar): Live EBNF, GBNF constrained-decoding grammar, Draft 2020-12 JSON IR schema, and descriptor (raw API: \`GET ${SITE}/api/grammar?format=ebnf|gbnf|json-schema|descriptor\`).`,
		'',
		'## Syntax at a glance',
		'',
		'```text',
		'kind:ID "optional label" at (x, y) #color [key=value ...]',
		'kind:ID "optional label" right-of REF by 160 #color [key=value ...]',
		'kind:ID "optional label" #color [key=value ...]              // coordinate-free draft',
		'SRC.port -> DST.port #color [ortho|line|bezier options...]',
		...REFERENCE_FORMS,
		'```',
		'',
		`- Semantic colors: ${SEMANTIC_COLORS.map((c) => `\`#${c}\``).join(', ')} (or hex, \`rgb()\`, \`hsl()\`).`,
		`- Orientations: ${SCHEMATIC_ORIENTATIONS.map((o) => `\`${o}\``).join(', ')}.`,
		`- Label visibility (\`labels=\`): ${SCHEMATIC_LABEL_MODES.map((m) => `\`${m}\``).join(', ')}; side (\`label-pos=\`): ${SCHEMATIC_LABEL_POSITIONS.map((p) => `\`${p}\``).join(', ')}.`,
		`- Drafting standards (\`standard=\`): ${SCHEMATIC_STANDARDS.map((s) => `\`${s}\``).join(', ')} (sheet-wide on the fence or per-component on \`resistor\`, fixed \`inductor\`, and classical logic gates).`,
		`- Fence header: \`schemd bounds="auto" title="..." labels="both" standard="ieee"\` (attributes accepted in any order; omit \`bounds\` or use \`"auto"\` to measure the sheet automatically).`,
		`- Self-contained SVG options: \`standalone: true\` (bare \`<svg>\`), \`description\` (custom \`<desc>\` up to 2,048 UTF-16 code units), and \`palette: ${Object.keys(
			SCHEMATIC_PALETTES
		)
			.map((p) => `'${p}'`)
			.join(' | ')} | Record<string, string>\` for strict \`style-src 'none'\` CSP output.`,
		'',
		'## Verified minimal example',
		'',
		EXAMPLE_RC,
		'',
		`## Documentation (v${line})`,
		'',
		...pageLines,
		'',
		...libraries.flatMap((library) => [
			`## Guides for \`${library.name}\` (v${library.line.split('/')[1]})`,
			'',
			...library.pages.map(
				(p) => `- [${p.label}](${SITE}/docs/${library.line}/${p.id}): ${p.summary}`
			),
			''
		]),
		'## Interactive tools',
		'',
		`- [Circuit guides](${SITE}/guides): Runnable examples for SVG, Markdown, SPICE, web applications and CI.`,
		...PACKAGES.map(
			({ slug, name, subject }) => `- [${name}](${SITE}${packageHref(slug)}): ${subject}.`
		),
		`- [Packages & pipeline](${SITE}/packages): Interactive multi-package directory, live CircuiTikZ → JSON IR → Layout → Core → SVG pipeline, peer compatibility solver, and release comparisons.`,
		`- [Playground](${SITE}/playground): Live browser compiler running \`@schemd/core\` in a Web Worker.`,
		`- [Inspector](${SITE}/inspector/${coreVersion}): Eight-stage inspector with AST, netlist, design rules, label-overlap auditing, structured diagnostics, canonical formatting, and source maps.`,
		`- [Machine grammar](${SITE}/grammar): Copy or download EBNF, GBNF, JSON IR Schema, and descriptor JSON.`,
		`- [HTTP APIs](${SITE}/docs/${line}/machine-interfaces#endpoints-and-companions): \`POST /api/verify\`, \`POST /api/format\`, \`GET /api/grammar\`, \`POST /api/compile\`.`,
		`- [Changelog](${SITE}/changelog): Versioned release history.`,
		'',
		'## Packages & ecosystem',
		'',
		'- `@schemd/core` (npm): Compiler, parser, netlist, structural linter, prose describer (`./describe`), geometry snapshotter (`./snapshot`), SVG decompiler (`./decompile`), component schema (`./schema`), plus opt-in machine subpaths: `./grammar`, `./diagnostics`, and `./format`.',
		'- Published companions (npm): `@schemd/layout` (deterministic auto-layout), `@schemd/json` (strict JSON IR bridge), `@schemd/mcp` (Model Context Protocol stdio server with 10 tools, 5 resources, 3 prompts), and `@schemd/circuitikz` (topology-verified CircuiTikZ LaTeX importer).',
		''
	].join('\n');
}

function buildLlmsFullTxt(line: string, coreVersion: string): string {
	const rules = SCHEMATIC_RULE_CODES.map(
		(code) => `- \`${code}\` (${SCHEMATIC_RULES[code].severity}): ${SCHEMATIC_RULES[code].summary}`
	);
	return [
		`# schemd: complete machine reference (\`@schemd/core@${coreVersion}\`, docs v${line})`,
		'',
		`Generated directly from \`@schemd/core/schema\`, \`@schemd/core/grammar\` (rev ${SCHEMATIC_GRAMMAR_VERSION}), and \`@schemd/core/diagnostics\`; every example fence is compile-tested and label-overlap checked.`,
		'',
		'## 1. Key invariants',
		'',
		'- Pure, deterministic, zero runtime dependencies, Node.js >= 24, browser & Web Worker safe.',
		'- Integer milli-unit geometry and built-in Arial glyph advances (no DOM or `getBBox()`).',
		'- Strict validation before SVG emission: invalid ports, options, bus widths, colors, overlaps, or unroutable wires fail with line- and column-accurate diagnostics.',
		'- `diagnoseSchematic(source, fence)` never throws and returns all diagnostics at once.',
		'',
		'## 2. JavaScript / TypeScript API',
		'',
		'```ts',
		"import { compileSchematic, diagnoseSchematic, buildNetlist, verifyNetlist, parseSchematicFence } from '@schemd/core';",
		"import { SCHEMATIC_COMPONENT_SCHEMAS, describeComponentPorts } from '@schemd/core/schema';",
		"import { describeSchematic } from '@schemd/core/describe';",
		"import { snapshotSchematic } from '@schemd/core/snapshot';",
		"import { parseSchematicSvg } from '@schemd/core/decompile';",
		"import { buildSchemdEbnf, buildSchemdGbnf, buildSchemdJsonSchema, SCHEMATIC_LANGUAGE_DESCRIPTOR } from '@schemd/core/grammar';",
		"import { auditSchematic, checkLabelOverlaps, diagnoseSchematicStructured } from '@schemd/core/diagnostics';",
		"import { formatSchematicDocument, materializePlacements, patchSchematicSource } from '@schemd/core/format';",
		'',
		'const fence = parseSchematicFence(\'schemd bounds="auto" title="Filter"\')!;',
		'const audit = auditSchematic(source, fence);',
		'if (audit.ok) {',
		'  const { svg, document, sheet, placements, routing, metrics } = compileSchematic(source, { ...fence, mode: "full" });',
		'  const canonical = formatSchematicDocument(document);',
		'} else {',
		'  // audit.diagnostics carries { code, subcode, line, column, endColumn, data, hint }',
		'}',
		'```',
		'',
		'For validation, routing, source maps or netlists without SVG, use `compileSchematic(source, { ...fence, render: false })` (core 1.8+). The result has `svg === ""` and `metrics.svgBytes === 0`. Call `renderSchematic(result.document, options)` to draw it later. Omit `render` from those renderer options.',
		'',
		'### Hosted HTTP endpoints',
		'',
		`- \`GET ${SITE}/api/grammar?format=ebnf|gbnf|json-schema|descriptor\` (add \`&download=1\` for attachment headers)`,
		`- \`POST ${SITE}/api/verify\` takes \`{ source, bounds?: "auto", width?, height?, title?, labels?, standard? }\` and returns rules, \`labelOverlaps\`, \`sheet\`, or 422 \`structuredDiagnostics\``,
		`- \`POST ${SITE}/api/format\` takes \`{ source, action: "canonical"|"materialize"|"patch", includeRelative?, edits?, bounds?, title?, labels?, standard? }\``,
		'',
		'## 3. DSL grammar summary',
		'',
		'- Comments start with `//` or `#`.',
		'- Component forms:',
		'  - Absolute: `kind:ID "label" at (x, y) #color [k=v ...]`',
		'  - Relative: `kind:ID "label" <relation>... #color [k=v ...]`',
		'  - Coordinate-free draft: `kind:ID "label" #color [k=v ...]` (omits coordinates; drafted deterministically from wires)',
		'  - Quoted label is optional (omitting it draws the designator alone).',
		`- Placement relations: ${SCHEMATIC_PLACEMENT_KINDS.map((r) => `\`${r}\``).join(', ')}. Directions accept optional \`by N\`; alignments take \`with REF[.port] [at ownPort]\`.`,
		`- Semantic colors: ${SEMANTIC_COLORS.map((c) => `\`#${c}\``).join(', ')}. Also \`#rgb\`, \`#rgba\`, \`#rrggbb\`, \`#rrggbbaa\`, \`rgb(...)\`, \`hsl(...)\`, or \`#alias\`.`,
		'- Connections: `SRC.port -> DST.port #color [options]`',
		'  - Curves: `line` (default), `bezier`, `ortho` (recommended for electrical/digital schematics; obstacle-avoiding with automatic junction dots and bridge arcs).',
		'  - Stroke: `solid`, `dashed`. Flags: `trunk`, `arrow`, `dot`.',
		`  - Signal domains (\`signal=\` or bare token): ${SCHEMATIC_SIGNAL_KINDS.map((s) => `\`${s}\``).join(', ')}.`,
		`  - Markers (\`marker-start=\`, \`marker-end=\`): ${SCHEMATIC_SIGNAL_MARKERS.map((m) => `\`${m}\``).join(', ')}.`,
		`  - UML relations (\`relation=\` or bare token): ${UML_RELATION_KINDS.map((u) => `\`${u}\``).join(', ')}.`,
		'  - Metadata: `label="..."` (1..256 chars), `net=NAME` (identifier), `width=N` (integer 1..256).',
		'- Voltage and current references (core 1.10+), which draw a mark and leave the netlist and the routes unchanged:',
		...REFERENCE_FORMS.map((form) => `  - \`${form}\``),
		'  - A voltage is positive at the first terminal, and its arrow points there. A current points toward the second terminal.',
		'  - The two terminals of a current are on one part, or exactly one connection joins them (declared in either order).',
		'  - Label and color are optional (default `#slate`). `side` must lie beside the path: `top`/`bottom` when it is horizontal, `left`/`right` when it is vertical.',
		'- Subcircuits:',
		'  - `subcircuit name [param="default"] { ... expose term = ID.port }`',
		'  - Instantiate as `name:ID at (x, y) [param="value"]` (no label or color on instance).',
		'- Micro-math inside labels: subscripts `x_1` / `x_{in}`, superscripts `2^n`, 49 Greek commands (`\\alpha`..`\\omega`, `\\Alpha`..`\\Omega`), 47 engineering/physics/quantum symbols (`\\Omega`, `\\ohm`, `\\mu`, `\\cdot`, `\\times`, `\\pm`, `\\leq`, `\\geq`, `\\neq`, `\\approx`, `\\langle`, `\\rangle`, `\\oplus`, `\\otimes`, `\\dagger`, `\\hbar`, `\\to`, etc.), upright wrappers (`\\text{...}`, `\\mathrm{...}`, `\\rm{...}`), and spacing (`\\,`, `\\;`, `\\:`, `\\ `).',
		`- Default resource limits: bounds ${SCHEMATIC_LIMITS.minimumBound}..${SCHEMATIC_LIMITS.maximumBound}, sourceChars ${SCHEMATIC_LIMITS.sourceCharacters}, wireCrossings ${SCHEMATIC_LIMITS.wireCrossings}, svgOutputBytes ${SCHEMATIC_LIMITS.svgOutputBytes}, placementDepth ${SCHEMATIC_LIMITS.placementDepth}, routingAttempts ${SCHEMATIC_LIMITS.routingAttempts}, maxAnnotations ${SCHEMATIC_LIMITS.maxAnnotations}.`,
		'',
		'## 4. Structural design rules (`verifyNetlist`) & diagnostic sub-codes',
		'',
		...rules,
		'',
		`Structured diagnostic sub-codes (\`@schemd/core/diagnostics\`, ${SCHEMATIC_DIAGNOSTIC_SUBCODES.length} total): ${SCHEMATIC_DIAGNOSTIC_SUBCODES.map((s) => `\`${s}\``).join(', ')}.`,
		'',
		`## 4b. Built-in math commands (${Object.keys(SCHEMATIC_MATH_COMMANDS).length} total)`,
		'',
		`Wrappers: ${SCHEMATIC_LANGUAGE_DESCRIPTOR.math.wrappers.map((w) => `\`\\${w}{...}\``).join(', ')}. Escapes: ${SCHEMATIC_LANGUAGE_DESCRIPTOR.math.escapes.map((e) => `\`${e}\``).join(', ')}.`,
		'',
		Object.entries(SCHEMATIC_MATH_COMMANDS)
			.map(([cmd, sym]) => `\`${cmd}\` (${sym})`)
			.join(' · '),
		'',
		'## 5. Verified examples',
		'',
		'### Electrical (relative placement)',
		'',
		EXAMPLE_RC,
		'',
		'### Voltage and current references',
		'',
		EXAMPLE_REFERENCES,
		'',
		'### Coordinate-free drafting',
		'',
		EXAMPLE_DRAFT,
		'',
		'### Quantum (`fit=wires`)',
		'',
		EXAMPLE_QUANTUM,
		'',
		'### Reusable subcircuit',
		'',
		EXAMPLE_SUBCIRCUIT,
		'',
		'## 6. Component catalogue (electrical)',
		'',
		renderFamilyTable('electrical'),
		'',
		'## 7. Component catalogue (digital)',
		'',
		renderFamilyTable('digital'),
		'',
		'## 8. Component catalogue (quantum)',
		'',
		renderFamilyTable('quantum'),
		'',
		'## 9. Component catalogue (UML)',
		'',
		renderFamilyTable('uml'),
		''
	].join('\n');
}

function buildSkillMd(line: string, coreVersion: string): string {
	return [
		'---',
		'name: schemd',
		`description: Write, layout, verify, and repair deterministic electrical, digital, quantum, and UML diagrams using @schemd/core (${coreVersion}).`,
		'---',
		'',
		'# schemd Authoring & Verification Skill',
		'',
		`Use this skill whenever generating or editing engineering diagrams targeting \`schemd\` (\`@schemd/core@${coreVersion}\`, docs v${line}).`,
		'',
		'## Authoring rules',
		'',
		'1. **Always prefer `bounds="auto"`** (or omit `bounds`) so the compiler sizes the sheet to hold every part, wire, and label.',
		'2. **Prefer `[ortho]` on electrical and digital wires** so the PathFinder router avoids obstacles, adds junction dots on multi-terminal nets, and inserts bridge arcs at crossings. Use `[line]` for straight quantum rails.',
		'3. **Do not invent pixel math when relations or drafting work.** Use `right-of`, `left-of`, `above`, `below` (with `by 140..180` for label room), `aligned-y with REF.port at ownPort`, `fit=wires` for multi-track blocks/CNOTs, or omit coordinates entirely to let the draft pass or `@schemd/layout` place them.',
		'4. **Check exact port names before wiring.** Passives use `in`/`out`; two-winding `transformer` uses `primary-in`/`primary-out`/`secondary-in`/`secondary-out`; diodes use `anode`/`cathode`; sources use `positive`/`negative`; grounds/power use `in`; junctions/testpoints use `node`; BJT transistors use `base`/`collector`/`emitter`; FETs use `gate`/`drain`/`source`; op-amps use `positive`/`negative`/`out`/`v+`/`v-`; ICs use their declared pin names.',
		'5. **Factor repeated blocks into `subcircuit ... { ... expose ... }`** so that no declaration is written twice.',
		'6. **Avoid label crowding.** Leave at least 140 units horizontally between labelled parts, or adjust with `label-pos=top|bottom|left|right` and `labels=value|id|none`.',
		'7. **Escape backslashes carefully** in JavaScript/JSON strings (`"1 k\\\\Omega"` in JS → `"1 k\\Omega"` in `.schemd`).',
		'',
		'## Verification & self-repair loop',
		'',
		'Never present an unverified schematic when `@schemd/core` or `@schemd/mcp` is available:',
		'',
		'1. Run `auditSchematic(source, { bounds: "auto", title })` from `@schemd/core/diagnostics` (or `POST /api/verify`, or `schemd_diagnose` via MCP).',
		'2. If any structured diagnostic fires, switch on `subcode` and fix the exact `line:column` reported:',
		'   - `invalid-port` → read `data.validPorts` (or call `describeComponentPorts(kind, options)`) and replace with a valid canonical port.',
		'   - `overlap` → move the colliding component using `patchSchematicSource` (`move-component`) or increase the `by` gap.',
		'   - `wire-no-route` / `wire-against-body` → increase spacing by 40–80 units or orient the part so pins face each other.',
		'   - `wire-route-intersects` → switch `[line]` to `[ortho]`.',
		'3. Once zero compiler diagnostics remain, inspect `audit.rules` and `audit.labelOverlaps`. For any overlap with `suggestedLabelPos`, apply `{ op: "set-option", id, key: "label-pos", value: suggestedLabelPos }` via `patchSchematicSource` (from `@schemd/core/format` or `POST /api/format`).',
		'4. Use `formatSchematicDocument` or `materializePlacements` when freezing drafted coordinates into explicit `at (x, y)` positions.',
		'5. Keep `verifyNetlist` free of `shorted-supply`, `width-mismatch`, `domain-mismatch`, and unintended `unconnected-component` warnings.',
		'',
		'## Canonical examples',
		'',
		EXAMPLE_RC,
		'',
		EXAMPLE_QUANTUM,
		'',
		'## Full reference',
		'',
		`- Compact index: ${SITE}/llms.txt`,
		`- Complete ${COMPONENT_KINDS.length}-kind table, math symbols & sub-codes: ${SITE}/llms-full.txt`,
		`- Live EBNF / GBNF / JSON Schema: ${SITE}/grammar (\`GET ${SITE}/api/grammar?format=ebnf|gbnf|json-schema|descriptor\`)`,
		`- Machine interfaces guide: ${SITE}/docs/${line}/machine-interfaces`,
		`- Docs: ${SITE}/docs/${line}/overview`,
		`- Guides for the JSON, layout, CircuiTikZ, MCP, SPICE, KiCad and Rust packages: listed in ${SITE}/llms.txt`,
		''
	].join('\n');
}

function verifyFences(filename: string, content: string): number {
	let count = 0;
	for (const [, info, body] of content.matchAll(FENCE_RE)) {
		count += 1;
		const fence = parseSchematicFence(info!);
		if (!fence) throw new Error(`${filename}: unparseable fence \`${info}\``);
		const result = compileSchematic(body!, fence);
		if (result.metrics.components === 0) {
			throw new Error(`${filename}: fence "${fence.title}" declared no components`);
		}
		const overlaps = checkLabelOverlaps(result.document, fence);
		if (overlaps.length > 0) {
			throw new Error(
				`${filename}: fence "${fence.title}" has ${overlaps.length} label overlap(s) (first: ${overlaps[0]!.subject.owner} vs ${overlaps[0]!.target.owner})`
			);
		}
	}
	return count;
}

const checkOnly = process.argv.includes('--check');
const { line, coreVersion, pages } = await latestDocLine();
const outputs: readonly [string, string][] = [
	['llms.txt', buildLlmsTxt(line, coreVersion, pages, await packageGuides())],
	['llms-full.txt', buildLlmsFullTxt(line, coreVersion)],
	['SKILL.md', buildSkillMd(line, coreVersion)]
];

if (!checkOnly) await mkdir(OUTPUT_ROOT, { recursive: true });
let totalFences = 0;
const drift: string[] = [];
for (const [name, expected] of outputs) {
	totalFences += verifyFences(`src/lib/server/ai-docs/${name}`, expected);
	const target = join(OUTPUT_ROOT, name);
	if (checkOnly) {
		const actual = await readFile(target, 'utf8').catch(() => undefined);
		if (actual !== expected) drift.push(`src/lib/server/ai-docs/${name}`);
	} else {
		await writeFile(target, expected, 'utf8');
	}
}

if (drift.length > 0) {
	console.error(
		`AI docs out of date (${drift.join(', ')}). Run \`bun run generate:ai-docs\` to regenerate.`
	);
	process.exit(1);
}

console.info(
	`${checkOnly ? 'Verified' : 'Generated'} ${outputs.length} AI reference files (${totalFences} compiled schemd fences) for @schemd/core@${coreVersion} (docs v${line}).`
);
