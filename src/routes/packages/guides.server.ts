import { buildNetlist, compileSchematic } from '@schemd/core';
import { connectivityOf, convertCircuitikz, type CircuitikzConversion } from '@schemd/circuitikz';
import { workflow, layoutScript } from '#lib/server/package-workflows.ts';
import { jsonToSchemd } from '@schemd/json';
import { layoutSchematic } from '@schemd/layout';
import { CIRCUITIKZ_PRESETS } from '#lib/circuitikz-presets.ts';
import { jsonPatch, type StudioPatch } from '#lib/json-studio.ts';
import { playgroundHref } from '#lib/state-uri.ts';
import { highlightCodeHtml } from '#lib/server/code-highlight.ts';

type Topic = readonly [string, string];

export interface GuideVariant {
	readonly id: string;
	readonly label: string;
	readonly code: string;
	readonly language?: string;
	readonly highlighted?: string;
	readonly drawing?: {
		readonly html: string;
		readonly link: string;
		readonly source: string;
	};
	readonly patch?: StudioPatch;
}

export interface GuideCapabilityGroup {
	readonly id: string;
	readonly label: string;
	readonly items: readonly Topic[];
}

export interface ApiFieldRow {
	readonly name: string;
	readonly type: string;
	readonly defaultValue?: string;
	readonly description: string;
}

export interface ApiDocEntry {
	readonly id: string;
	readonly name: string;
	readonly kind: 'function' | 'type' | 'subpath';
	readonly importFrom: string;
	readonly signature: string;
	readonly signatureHtml?: string;
	readonly summary: string;
	readonly fields?: readonly ApiFieldRow[];
	readonly example: string;
	readonly exampleHtml?: string;
	readonly presetId?: string;
}

export interface SubsetTableSection {
	readonly id: string;
	readonly label: string;
	readonly intro: string;
	readonly columns: readonly string[];
	readonly rows: readonly (readonly string[])[];
}

export interface DiagnosticDocEntry {
	readonly code: string;
	readonly severity: 'error' | 'warning' | 'error / warning';
	readonly summary: string;
	readonly remedy: string;
}

export interface CircuitikzInitialPreview {
	readonly presetId: string;
	readonly tex: string;
	readonly title: string;
	readonly source: string;
	readonly svg: string;
	readonly sourceMap: CircuitikzConversion['sourceMap'];
	readonly connectivity: readonly (readonly string[])[];
	readonly diagnostics: CircuitikzConversion['diagnostics'];
}

interface Guide {
	readonly summary: string;
	readonly topics: Topic[];
	readonly language?: string;
	readonly layouts?: readonly {
		id: string;
		label: string;
		input: string;
		code: string;
		standard?: 'ieee' | 'iec';
	}[];
	readonly apiDocs: readonly ApiDocEntry[];
	readonly subsetSections?: readonly SubsetTableSection[];
	readonly diagnosticDocs?: readonly DiagnosticDocEntry[];
	readonly capabilityGroups?: readonly GuideCapabilityGroup[];
	readonly subpaths?: readonly Topic[];
}

const ladder = `port:IN "Input" #blue
resistor:R1 "1 k" #amber
port:OUT "Output" #emerald

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #amber [ortho]`;

const iecLadder = `source:VS "12 V" #blue [type=battery]
resistor:R1 "4.7 k\\Omega" #amber
switch:SW1 "Stop" #rose [type=pushbutton-nc]
ground:GND #slate

VS.positive -> R1.in #blue [ortho]
R1.out -> SW1.in #amber [ortho]
SW1.out -> GND.in #rose [ortho]
VS.negative -> GND.in #slate [ortho]`;

const circuit = `source:V1 "5 V" at (90, 200) #blue [type=battery orientation=down]
resistor:R1 "1 k" at (270, 100) #amber
diode:D1 "LED" at (450, 200) #emerald [type=led orientation=down]

V1.positive -> R1.in #blue [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> V1.negative #emerald [ortho]`;

const documentIR = {
	components: [
		{ kind: 'resistor', id: 'R1', label: '1 k', color: '#amber' },
		{ kind: 'capacitor', id: 'C1', label: '10 nF', color: '#cyan' }
	],
	connections: [{ from: 'R1.out', to: 'C1.in', color: '#cyan' }]
};

const iecDocumentIR = {
	fence: { title: 'IEC RC stage', bounds: 'auto', standard: 'iec' },
	components: [
		{ kind: 'resistor', id: 'R1', label: '4.7 k\\Omega', color: '#amber' },
		{ kind: 'capacitor', id: 'C1', label: '100 nF', color: '#cyan' }
	],
	connections: [{ from: 'R1.out', to: 'C1.in', color: '#cyan', curve: 'ortho' }]
};

const tex = CIRCUITIKZ_PRESETS[0]!.tex;
const labelExample = CIRCUITIKZ_PRESETS.find((preset) => preset.id === 'label-sides')!;

const CORE_SUMMARY = 'Compile a text schematic into SVG and inspect its connections.';

export const guides = new Map<string, Guide>([
	[
		'layout',
		{
			summary: 'Turn connections into a drawing with explicit component positions.',
			layouts: [
				{
					id: 'default',
					label: 'Auto-layout',
					input: ladder,
					code: `import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(\`${ladder}\`);
if (result.ok) console.log(result.source);`
				},
				{
					id: 'iec-layout',
					label: 'IEC standard',
					input: iecLadder,
					standard: 'iec',
					code: `import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(\`${iecLadder}\`, {
  fence: { title: 'IEC safety loop', bounds: 'auto', standard: 'iec' }
});
// Preserves fence.standard and measures IEC extents with @schemd/core 1.7+.`
				}
			],
			apiDocs: [
				{
					id: 'layoutSchematic',
					name: 'layoutSchematic',
					kind: 'function',
					importFrom: '@schemd/layout',
					signature: `function layoutSchematic(
  source: string,
  options?: LayoutSchematicOptions
): LayoutSchematicResult`,
					summary:
						'Assigns deterministic grid coordinates to unplaced declarations while accounting for label widths, wire crossings, and drafting standard extents.',
					fields: [
						{
							name: 'options.fence',
							type: 'SchematicFence',
							defaultValue: "{ bounds: 'auto', title: 'Schematic' }",
							description: 'Sheet metadata forwarded to @schemd/core, including standard: "iec".'
						},
						{
							name: 'options.columnGap',
							type: 'number',
							defaultValue: '80',
							description: 'Horizontal spacing between placed rank columns in drawing units.'
						},
						{
							name: 'options.rowGap',
							type: 'number',
							defaultValue: '70',
							description: 'Vertical spacing between sibling components in the same rank.'
						}
					],
					example: `import { layoutSchematic } from '@schemd/layout';
import { compileSchematic } from '@schemd/core';

const placed = layoutSchematic(\`${ladder}\`, {
  columnGap: 100,
  fence: { bounds: 'auto', title: 'Attenuator' }
});
if (placed.ok) {
  const { svg } = compileSchematic(placed.source, placed.fence);
}`
				}
			],
			topics: [
				[
					'layoutSchematic',
					'Declare components and wires without coordinates. The layout engine groups connected parts and chooses positions for them.'
				],
				[
					'fence.standard',
					'Preserves sheet-level IEEE/IEC standards and forwards them to component measurement and audit checks.'
				],
				[
					'result.source',
					'On success, copy the generated coordinates into your document. The preview opens with those same positions.'
				],
				[
					'result.diagnostics',
					'If placement fails, inspect the diagnostics before compiling the result.'
				]
			]
		}
	],
	[
		'json',
		{
			summary: 'Validate structured data and convert between JSON and schemd source.',
			apiDocs: [
				{
					id: 'jsonToSchemd',
					name: 'jsonToSchemd',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function jsonToSchemd(
  input: unknown,
  options?: JsonToSchemdOptions
): SchemdJsonConversion`,
					summary:
						'Validates an untrusted JSON IR object against the installed core schema and lowers it into canonical schemd source plus a normalized fence.',
					example: `import { jsonToSchemd } from '@schemd/json';

const res = jsonToSchemd({
  fence: { title: 'RC filter', bounds: 'auto', standard: 'iec' },
  components: [
    { kind: 'resistor', id: 'R1', label: '1 k\\\\Omega', color: '#amber' },
    { kind: 'capacitor', id: 'C1', label: '100 nF', color: '#cyan' }
  ],
  connections: [{ from: 'R1.out', to: 'C1.in', color: '#cyan', curve: 'ortho' }]
});`
				},
				{
					id: 'schemdToJson',
					name: 'schemdToJson',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function schemdToJson(
  source: string,
  fence?: SchematicFence
): SchemdJsonDocument`,
					summary:
						'Parses schemd text into a normalized JSON IR record while preserving explicit per-part IEEE overrides on IEC sheets.',
					example: `import { schemdToJson } from '@schemd/json';

const ir = schemdToJson('resistor:R1 "1 k" at (120, 100) #amber', {
  bounds: 'auto',
  title: 'Exported IR'
});`
				},
				{
					id: 'validateSchemdJson',
					name: 'validateSchemdJson',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function validateSchemdJson(input: unknown): readonly SchemdJsonIssue[]`,
					summary:
						'Checks structured LLM or API payloads without compiling, returning deterministic JSON Pointer paths for every invalid field.',
					example: `import { validateSchemdJson, getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
const issues = validateSchemdJson({ components: [{ id: 'R1' }] });
for (const { path, message } of issues) console.error(path, message);`
				},
				{
					id: 'compileSchemdJson',
					name: 'compileSchemdJson',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function compileSchemdJson(
  input: unknown,
  options?: JsonToSchemdOptions & Pick<CompileSchematicOptions,
    'idPrefix' | 'mode' | 'semanticHooks' | 'limits'>
): SchemdJsonCompilation`,
					summary:
						'Runs JSON validation, canonical lowering, auto-layout when coordinates are omitted, and @schemd/core SVG compilation in one call.',
					example: `import { compileSchemdJson } from '@schemd/json';

const compiled = compileSchemdJson(${JSON.stringify(iecDocumentIR, null, 2)});
if (compiled.ok) console.log(compiled.svg);`
				}
			],
			topics: [
				['getSchemdJsonSchema', 'Use the JSON Schema to constrain a generator or editor.'],
				['validateSchemdJson', 'Find invalid fields by their JSON Pointer paths.'],
				[
					'schemdToJson',
					'Parse a schematic into structured data while preserving explicit IEEE overrides under IEC fences.'
				],
				[
					'compileSchemdJson',
					'Validate and render a document in one call. Check the result before using its SVG.'
				]
			]
		}
	],
	[
		'circuitikz',
		{
			summary: 'Convert a CircuiTikZ environment into schemd while preserving connectivity.',
			apiDocs: [
				{
					id: 'convertCircuitikz',
					name: 'convertCircuitikz',
					kind: 'function',
					importFrom: '@schemd/circuitikz',
					presetId: labelExample.id,
					signature: `function convertCircuitikz(
  source: string,
  options?: ConvertCircuitikzOptions
): CircuitikzConversion`,
					summary:
						'Converts a single \\begin{circuitikz}...\\end{circuitikz} environment into schemd source, an auto-bounds fence, and a line-for-line source map. Every ok result is compiled with @schemd/core and verified against the TeX netlist before returning.',
					fields: [
						{
							name: 'options.title',
							type: 'string (1..120)',
							defaultValue: "'Converted CircuiTikZ circuit'",
							description: 'Accessible title written onto the emitted fence.'
						},
						{
							name: 'options.labels',
							type: "'both' | 'value' | 'id' | 'none'",
							defaultValue: "'both'",
							description:
								'Choose which labels to draw. The fence records non-default modes. The source keeps every value.'
						},
						{
							name: 'options.strict',
							type: 'boolean',
							defaultValue: 'false',
							description:
								'Promotes presentation-only key warnings (thick, color, mirror...) to errors.'
						},
						{
							name: 'options.maxSourceLength',
							type: 'integer (1..1_000_000)',
							defaultValue: '100_000',
							description:
								'Maximum TeX input length in UTF-16 code units before a limit diagnostic.'
						},
						{
							name: 'return.ok',
							type: 'boolean',
							description:
								'True iff diagnostics contain zero errors. When false, source and fence are undefined.'
						},
						{
							name: 'return.sourceMap',
							type: 'readonly CircuitikzMapping[]',
							description:
								'Maps each non-blank schemd line back to its originating TeX line:column..endColumn span.'
						}
					],
					example: `import { convertCircuitikz } from '@schemd/circuitikz';
import { compileSchematic } from '@schemd/core';

const tex = String.raw\`${labelExample.tex}\`;
const result = convertCircuitikz(tex, { title: '${labelExample.title}', labels: 'value', strict: true });
if (result.ok && result.source !== undefined && result.fence !== undefined) {
  const { svg, sheet } = compileSchematic(result.source, result.fence);
  console.log(sheet, result.sourceMap);
} else {
  for (const d of result.diagnostics) {
    console.error(\`\${d.line}:\${d.column} [\${d.code}] \${d.message}\`);
  }
}`
				},
				{
					id: 'connectivityOf',
					name: 'connectivityOf',
					kind: 'function',
					importFrom: '@schemd/circuitikz',
					presetId: 'series',
					signature: `function connectivityOf(netlist: SchematicNetlist): CircuitConnectivity`,
					summary:
						'Projects a compiled @schemd/core netlist into canonical sorted terminal groups (ID.port), omitting junction parts and listing every unconnected terminal as a singleton net.',
					example: `import { connectivityOf, convertCircuitikz } from '@schemd/circuitikz';
import { buildNetlist, compileSchematic } from '@schemd/core';

const result = convertCircuitikz(String.raw\`${tex}\`);
if (!result.source || !result.fence) throw new Error('Conversion failed');
const { document } = compileSchematic(result.source, { ...result.fence, render: false });
const nets = connectivityOf(buildNetlist(document));
// [['B1.negative', 'R1.in'], ['B1.positive', 'R2.out'], ['R1.out', 'R2.in']]`
				},
				{
					id: 'connectivityDifference',
					name: 'connectivityDifference',
					kind: 'function',
					importFrom: '@schemd/circuitikz',
					signature: `function connectivityDifference(
  expected: CircuitConnectivity,
  actual: CircuitConnectivity
): string | undefined`,
					summary:
						'Compares two canonical connectivities independent of wire routing and returns the first mismatch as a plain sentence, or undefined when they match exactly.',
					example: `import { canonical, connectivityDifference } from '@schemd/circuitikz';

const expected = canonical([['B1.negative', 'R1.in'], ['R1.out', 'B1.positive']]);
const actual = canonical([['R1.in', 'B1.negative'], ['B1.positive', 'R1.out']]);
const mismatch = connectivityDifference(expected, actual);
if (mismatch) throw new Error(mismatch);`
				},
				{
					id: 'canonical',
					name: 'canonical',
					kind: 'function',
					importFrom: '@schemd/circuitikz',
					signature: `function canonical(nets: readonly (readonly string[])[]): CircuitConnectivity`,
					summary:
						'Sorts and deduplicates terminal keys within each net and orders nets deterministically by UTF-16 code unit.',
					example: `import { canonical } from '@schemd/circuitikz';

const normalized = canonical([['R2.in', 'R1.out', 'R1.out'], ['B1.positive', 'R2.out']]);`
				},
				{
					id: 'types-subpath',
					name: '@schemd/circuitikz/types',
					kind: 'subpath',
					importFrom: '@schemd/circuitikz/types',
					signature: `import type {
  CircuitConnectivity,
  CircuitikzConversion,
  CircuitikzDiagnostic,
  CircuitikzDiagnosticCode,
  CircuitikzMapping,
  ConvertCircuitikzOptions
} from '@schemd/circuitikz/types';`,
					summary:
						'Zero-runtime type-only entry point exposing the full public TypeScript contract for hosts, linters, and IDE integrations.',
					example: `import type { CircuitikzDiagnostic } from '@schemd/circuitikz/types';

function formatDiagnostic(d: CircuitikzDiagnostic): string {
  return \`\${d.line}:\${d.column}-\${d.endColumn} [\${d.severity}/\${d.code}] \${d.message}\`;
}`
				}
			],
			subsetSections: [
				{
					id: 'components',
					label: 'Components',
					intro:
						'Every recognized CircuiTikZ shape preserves electrical terminal polarity and maps to its fixed schemd kind and semantic colour.',
					columns: ['CircuiTikZ syntax', 'schemd emission', 'Terminals (start → end)'],
					rows: [
						[
							'R, resistor',
							'resistor (#amber) · [standard=iec] with european resistors',
							'in → out'
						],
						['american resistor', 'resistor (#amber)', 'in → out'],
						['european resistor', 'resistor [standard=iec] (#amber)', 'in → out'],
						['C, capacitor', 'capacitor (#cyan)', 'in → out'],
						['L, inductor, american/cute/european inductor', 'inductor (#purple)', 'in → out'],
						[
							'battery, battery1, battery2',
							'source [type=battery] (#blue)',
							'positive → negative (reversed by RP or EF)'
						],
						[
							'V, vsource, voltage source, european voltage source',
							'source [type=voltage-dc] (#blue)',
							'positive → negative (reversed by old or RP)'
						],
						[
							'sV, vsourcesin, sinusoidal voltage source',
							'source [type=voltage-ac] (#blue)',
							'positive → negative (reversed by old or RP)'
						],
						[
							'I, isource, current source, european current source',
							'source [type=current-dc] (#blue)',
							'positive → negative'
						],
						[
							'sI, isourcesin, sinusoidal current source',
							'source [type=current-ac] (#blue)',
							'positive → negative'
						],
						['D, diode, empty diode, full diode', 'diode (#rose)', 'anode → cathode'],
						['zD', 'diode [type=zener] (#rose)', 'anode → cathode'],
						['leD', 'diode [type=led] (#rose)', 'anode → cathode'],
						[
							'nos, normal open switch, ospst, opening switch, cspst, closing switch, switch, spst',
							'switch [type=spst] (#emerald)',
							'in → out'
						],
						['ncs, normal closed switch', 'switch [type=spst-closed] (#emerald)', 'in → out'],
						[
							'push button, nopb, normally open push button',
							'switch [type=pushbutton] (#emerald)',
							'in → out'
						],
						[
							'ncpb, normally closed push button',
							'switch [type=pushbutton-nc] (#emerald)',
							'in → out'
						],
						['lamp, bulb', 'load [type=lamp] (#amber)', 'in → out'],
						['fuse', 'protection [type=fuse] (#rose)', 'in → out'],
						['ammeter, rmeter with t=A', 'meter [type=ammeter] (#slate)', 'in → out'],
						['voltmeter, rmeter with t=V', 'meter [type=voltmeter] (#slate)', 'in → out'],
						['short', 'orthogonal wire', '—'],
						['open', 'No connection', '—'],
						['node[sground]{}', 'ground [style=signal label-pos=right] (#slate)', 'in'],
						['node[cground]{}', 'ground [style=chassis label-pos=right] (#slate)', 'in'],
						[
							'node[ground]{} (right after a point)',
							'ground [style=earth label-pos=right] (#slate)',
							'in (0.84 units below point)'
						]
					]
				},
				{
					id: 'conventions',
					label: 'Source polarity',
					intro:
						'The default is noold. The last voltage dir option sets the positive terminal for each source. Use invert to swap one part’s terminals.',
					columns: ['voltage dir', 'V, sV', 'I, sI', 'battery, battery1, battery2'],
					rows: [
						['noold', 'Start', 'Start', 'Start'],
						['old', 'End', 'Start', 'Start'],
						['RP', 'End', 'Start', 'End'],
						['EF', 'Start', 'Start', 'End']
					]
				},
				{
					id: 'paths',
					label: 'Coordinates & Paths',
					intro:
						'Coordinates parse digit-by-digit into exact 1/100 TikZ integers (1 TikZ unit = 100 schemd units, y flipped, origin shifted to 80,80).',
					columns: ['Form', 'Meaning', 'Rules'],
					rows: [
						[
							'(x,y) · (xcm,ycm)',
							'Absolute coordinate',
							'At most 2 decimal places; other units rejected'
						],
						[
							'+(dx,dy) · ++(dx,dy)',
							'Relative coordinate',
							'++ updates reference point; + leaves it unchanged'
						],
						[
							'(name) · coordinate (name)',
							'Named coordinate',
							'Must be defined once before use (\\coordinate or inline)'
						],
						[
							'-- · |- · -| · to[...]',
							'Path operations',
							'Corners contracted; 3+ meeting edges emit a junction'
						],
						['to[open]', 'Leave a gap', 'Omit labels and invert'],
						[
							'european resistors, american resistors',
							'Set the shape of R and resistor',
							'The last style wins. Explicit part names override it.'
						],
						['cycle', 'Close subpath', 'Allowed after wire segments only, never after to[...]'],
						[
							'Component segments',
							'Geometry guard',
							'Horizontal or vertical only; length ≥ 0.84 TikZ units'
						]
					]
				},
				{
					id: 'labels',
					label: 'Labels & Math',
					intro:
						'Aligned with @schemd/core 1.5.0: all 96 math commands, eXeLearning normalizer commands, and direct Unicode math symbols convert cleanly.',
					columns: ['Construct', 'Treatment', 'Examples'],
					rows: [
						[
							'96 core 1.5 math commands',
							'Kept in $...$, {$...$}, \\ensuremath{...}',
							'\\Omega, \\mu, \\tau, \\leq, \\geq, \\approx, \\circ, \\degree, \\Rightarrow'
						],
						[
							'\\surd',
							'Rewritten to \\sqrt in math mode',
							'\\ensuremath{\\surd}2 → \\sqrt{}2 → √2'
						],
						[
							'\\mathrm · \\ensuremath{...}',
							'Unwrapped (core draws upright text)',
							'{$1\\,\\mathrm{k}\\Omega$}, 45\\ensuremath{^\\circ}, 25 \\ensuremath{^\\circ}C'
						],
						[
							'V=$E$, I=$J$',
							'Keep text without an arrow',
							'For inverted sources use V, invert, l=$E$ or I, invert, l=$J$'
						],
						['Math spaces', 'Normalized to single space', '\\, · \\; · \\: · \\ '],
						[
							'Text & Unicode symbols',
							'Accepted directly in text/math',
							"Letters, digits, .,-+/():' and °×÷±∓·≤≥≠≈∞√∝∠→←↔⇒"
						],
						[
							'l^=, a^=',
							'Left of the path as drawn',
							'Above a rightward path, right of a downward path'
						],
						[
							'l_=, a=, a_=',
							'Right of the path as drawn',
							'Below a rightward path, left of a downward path'
						],
						[
							'Label keys',
							'Extracted verbatim (no auto-units)',
							'NAME=text, l=text (default placement)'
						]
					]
				},
				{
					id: 'limits',
					label: 'Warnings & Limits',
					intro:
						'Presentation-only keys emit warnings (errors under strict: true). Resource ceilings guard linear-time safety on untrusted inputs.',
					columns: ['Category', 'Items / Ceiling', 'Behaviour'],
					rows: [
						[
							'Presentation flags',
							'mirror, thick, thin, dashed, -*, *-, *-*, -o, o-, o-o',
							'Ignored with warning (error when strict: true)'
						],
						['Presentation values', 'color=..., line width=...', 'Ignored with warning'],
						['Source length', '100,000 chars default (max 1,000,000)', 'limit error before lexing'],
						[
							'Statements / path elements',
							'1,024 statements · 4,096 elements/statement',
							'limit error before graph construction'
						],
						[
							'Components / junctions',
							'512 components (incl. grounds) · 512 junctions',
							'limit error before emission'
						],
						[
							'Directions / brace depth',
							'64 segment directions · 32 brace nesting levels',
							'limit error preventing quadratic blowup'
						]
					]
				}
			],
			diagnosticDocs: [
				{
					code: 'syntax',
					severity: 'error',
					summary:
						'Malformed TeX/TikZ grammar, missing semicolon or braces, >2 decimal places, blank line inside a construct, or duplicate kind/label key.',
					remedy:
						'Fix the underlined token span; the parser recovers at the next semicolon to report every problem in one pass.'
				},
				{
					code: 'unsupported',
					severity: 'error / warning',
					summary:
						'Unsupported constructs include v= and i= arrows, standalone \\node statements and the broad european option. Presentation keys warn unless strict mode is enabled.',
					remedy:
						'Use a supported equivalent from the subset table or pass strict: false to keep presentation keys as non-fatal warnings.'
				},
				{
					code: 'geometry',
					severity: 'error',
					summary:
						'Diagonal or <0.84-unit component, overlapping segments, interior T-endpoint, or components too tightly spaced for @schemd/core to route.',
					remedy:
						'Split T-junctions at explicit shared coordinates or widen spacing by the TikZ distance reported in the message.'
				},
				{
					code: 'reference',
					severity: 'error',
					summary: 'Named coordinate (A) used before definition, never defined, or defined twice.',
					remedy:
						'Declare each named coordinate once with \\coordinate (A) at (x,y); or inline coordinate (A) before referencing it.'
				},
				{
					code: 'limit',
					severity: 'error',
					summary:
						'Input exceeds a resource budget, exact integer coordinate range, or @schemd/core’s 10,485.76-unit maximum sheet span.',
					remedy:
						'Split oversized circuits, shrink extreme coordinates, or raise maxSourceLength up to 1,000,000.'
				},
				{
					code: 'internal',
					severity: 'error',
					summary:
						'The emitted schemd was unexpectedly refused by @schemd/core or its compiled netlist differed from the TeX topology.',
					remedy:
						'Always a converter bug, never a TeX error — report the input on schemd/circuitikz.'
				}
			],
			topics: [
				[
					'convertCircuitikz',
					'Pass one circuitikz environment. The result contains schemd source, sheet settings and a source map. One TikZ unit maps to 100 drawing units.'
				],
				[
					'V · sV · I · sI · battery · R · C · L · lamp · fuse · rmeter · open',
					'Convert AC and DC sources, passives, diodes, switches, lamps, fuses and meters. Choose resistor styles and earth, signal or chassis grounds.'
				],
				[
					'connectivityOf',
					'Compare terminal groups independently of routing. Junctions are omitted and open terminals form individual groups.'
				],
				[
					'syntax · reference · unsupported',
					'Check the reported TeX line and column for malformed input, unresolved coordinates or unsupported constructs.'
				],
				[
					'geometry · limit · internal',
					'Increase spacing for geometry errors and shorten oversized input. Report internal errors with the original TeX.'
				],
				[
					'strict',
					'Set strict to true to treat warnings about ignored presentation keys as errors.'
				]
			],
			subpaths: [
				[
					'@schemd/circuitikz/types',
					'Type-only export of CircuitikzConversion, CircuitikzDiagnostic, CircuitikzMapping and ConvertCircuitikzOptions.'
				]
			]
		}
	],
	[
		'mcp',
		{
			summary: 'Give an MCP client tools to compile, inspect and repair schematics.',
			language: 'JSON',
			apiDocs: [
				{
					id: 'mcp-stdio',
					name: 'npx -y @schemd/mcp',
					kind: 'subpath',
					importFrom: '@schemd/mcp',
					signature: `npx -y @schemd/mcp`,
					summary:
						'Starts the zero-dependency Model Context Protocol server over stdio, wiring @schemd/core, @schemd/layout, and @schemd/json with bounded compilation limits.',
					example: `{
  "mcpServers": {
    "schemd": {
      "command": "npx",
      "args": ["-y", "@schemd/mcp"]
    }
  }
}`
				}
			],
			topics: [
				[
					'schemd_compile',
					'Pass source and sheet options (including standard: "iec") to render an SVG.'
				],
				['schemd_diagnose', 'Inspect compiler diagnostics before proposing a source edit.'],
				[
					'schemd_layout · schemd_from_json',
					'Place a circuit or turn structured tool output into a schematic.'
				],
				[
					'schemd://reference/schema.json',
					'Read the schema from the server to generate valid component records.'
				]
			],
			capabilityGroups: [
				{
					id: 'tools',
					label: '10 Tools',
					items: [
						['schemd_schema', 'Query component schemas, options, variants and valid ports.'],
						[
							'schemd_compile',
							'Compile schemd source to SVG with bounded host limits and IEEE/IEC standards.'
						],
						[
							'schemd_diagnose',
							'Run structured diagnostics, design rules and label-overlap audits.'
						],
						['schemd_inspect', 'Return netlist topology, nodes, nets, edges and placement data.'],
						['schemd_describe', 'Generate deterministic plain-English connectivity descriptions.'],
						['schemd_snapshot', 'Produce canonical text geometry snapshots for diffing.'],
						['schemd_decompile', 'Recover schemd source declarations from full-mode SVG output.'],
						['schemd_from_json', 'Validate JSON IR and lower it to canonical schemd and SVG.'],
						['schemd_layout', 'Auto-place coordinate-free diagrams with deterministic spacing.'],
						['schemd_patch', 'Apply structured semantic edits without fragile string replacement.']
					]
				},
				{
					id: 'resources',
					label: '5 Resources',
					items: [
						[
							'schemd://reference/grammar.ebnf',
							'Human- and parser-readable EBNF grammar for the installed core.'
						],
						[
							'schemd://reference/grammar.gbnf',
							'Constrained-decoding GBNF grammar for local LLM runtimes.'
						],
						[
							'schemd://reference/schema.json',
							'Draft 2020-12 JSON Schema for strict structured tool outputs.'
						],
						[
							'schemd://reference/descriptor.json',
							'Complete machine descriptor of kinds, options and 96 math symbols.'
						],
						['ui://schemd/preview.html', 'Interactive HTML preview resource for MCP-capable hosts.']
					]
				},
				{
					id: 'prompts',
					label: '3 Prompts',
					items: [
						[
							'design_circuit',
							'Guided circuit authoring workflow with schema lookup and audit loop.'
						],
						[
							'repair_schematic',
							'Iterative structured-diagnostic and label-overlap repair prompt.'
						],
						['explain_svg', 'Decompile and explain an existing full-mode schemd SVG.']
					]
				}
			]
		}
	]
]);

function renderDrawing(
	source: string,
	slug: string,
	version: string,
	idSuffix: string,
	standard?: 'ieee' | 'iec'
) {
	const title = '@schemd/' + slug;
	const compiled = compileSchematic(source, {
		title,
		bounds: 'auto',
		...(standard && standard !== 'ieee' ? { standard } : {}),
		idPrefix: `package-${slug}-${idSuffix}`
	});
	return {
		html: compiled.svg,
		link: playgroundHref(version, { source, title, standard }),
		source
	};
}

function buildCircuitikzPreview(
	preset: { title: string; id: string; tex: string } = CIRCUITIKZ_PRESETS[0]!
): CircuitikzInitialPreview {
	const converted = convertCircuitikz(preset.tex, { title: preset.title });
	if (!converted.ok || !converted.source || !converted.fence) {
		throw new Error('Default CircuiTikZ preset failed conversion.');
	}
	const compiled = compileSchematic(converted.source, {
		...converted.fence,
		idPrefix: 'package-circuitikz-studio'
	});
	const connectivity = connectivityOf(buildNetlist(compiled.document));
	return {
		presetId: preset.id,
		tex: preset.tex,
		title: preset.title,
		source: converted.source,
		svg: compiled.svg,
		sourceMap: converted.sourceMap,
		connectivity,
		diagnostics: converted.diagnostics
	};
}

export function packageSummary(slug: string, fallback: string): string {
	if (slug === 'core') return CORE_SUMMARY;
	return guides.get(slug)?.summary ?? fallback;
}

export function example(slug: string, version: string, id?: string | null) {
	const guide = guides.get(slug);
	if (!guide) return;
	// Convert each preset once. Editing switches from its verified SVG to a live preview.
	const variants: GuideVariant[] = [];
	const demo =
		id && ['json', 'layout', 'circuitikz'].includes(slug) ? workflow(slug, version, id) : undefined;
	if (demo && slug === 'layout') {
		const code = layoutScript(demo.code);
		variants.push({
			id: 'default',
			label: demo.title,
			code,
			highlighted: highlightCodeHtml(code, 'js'),
			drawing: { html: demo.svg, source: demo.source, link: demo.play }
		});
	}
	if (slug === 'json') {
		for (const [id, label, document] of [
			['default', demo?.title ?? 'JSON → schemd', demo ? JSON.parse(demo.code) : documentIR],
			['iec-json', 'IEC fence IR', iecDocumentIR]
		] as const) {
			const result = jsonToSchemd(document);
			if (!result.ok) throw new Error('Invalid JSON example ' + id);
			const { source, fence } = result;
			const compiled = compileSchematic(source, { ...fence, idPrefix: 'package-json-' + id });
			variants.push({
				id,
				label,
				code: JSON.stringify(document, null, 2),
				patch: jsonPatch(result),
				drawing: { html: compiled.svg, source, link: playgroundHref(version, { source, ...fence }) }
			});
		}
	}
	for (const { id, label, code, input, standard } of guide.layouts ?? []) {
		if (demo && id === 'default') continue;
		const result = layoutSchematic(input, {
			fence: { title: '@schemd/layout', bounds: 'auto', ...(standard ? { standard } : {}) }
		});
		if (!result.ok) throw new Error('Invalid layout example ' + id);
		variants.push({
			id,
			label,
			code,
			highlighted: highlightCodeHtml(code, 'js'),
			drawing: renderDrawing(result.source, slug, version, id, standard)
		});
	}

	const apiDocs: ApiDocEntry[] = guide.apiDocs.map((entry) => ({
		...entry,
		signatureHtml: highlightCodeHtml(
			entry.signature,
			entry.kind === 'subpath' && slug === 'mcp' ? 'bash' : 'ts'
		),
		exampleHtml: highlightCodeHtml(entry.example, slug === 'mcp' ? 'json' : 'ts')
	}));

	return {
		topics: guide.topics,
		language: guide.language ?? 'JavaScript',
		variants,
		apiDocs,
		subsetSections: guide.subsetSections,
		diagnosticDocs: guide.diagnosticDocs,
		capabilityGroups: guide.capabilityGroups,
		subpaths: guide.subpaths,
		circuitikzPreview:
			slug === 'circuitikz'
				? buildCircuitikzPreview(
						demo ? { title: demo.title, id: demo.id, tex: demo.code } : undefined
					)
				: undefined
	};
}

export { circuit, ladder, documentIR };
