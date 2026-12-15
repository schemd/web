import { buildNetlist, compileSchematic } from '@schemd/core';
import { connectivityOf, convertCircuitikz } from '@schemd/circuitikz';
import { jsonToSchemd } from '@schemd/json';
import { layoutSchematic } from '@schemd/layout';
import { CIRCUITIKZ_PRESETS } from '#lib/circuitikz-presets.ts';
import { playgroundHref, playgroundTexHref } from '#lib/state-uri.ts';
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
	readonly liveInput?: string;
	readonly texLink?: string;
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
	readonly playgroundLink: string;
	readonly texLink: string;
	readonly sourceMap: readonly {
		readonly schemdLine: number;
		readonly line: number;
		readonly column: number;
		readonly endColumn: number;
	}[];
	readonly connectivity: readonly (readonly string[])[];
	readonly diagnostics: readonly {
		readonly code: string;
		readonly severity: 'error' | 'warning';
		readonly message: string;
		readonly line: number;
		readonly column: number;
		readonly endColumn: number;
	}[];
}

interface Guide {
	readonly summary: string;
	readonly highlights: readonly string[];
	readonly peerNote?: string;
	readonly topics: Topic[];
	readonly code: string;
	readonly language?: string;
	readonly source?: string;
	readonly standard?: 'ieee' | 'iec';
	readonly extraVariants?: readonly {
		readonly id: string;
		readonly label: string;
		readonly code: string;
		readonly source?: string;
		readonly standard?: 'ieee' | 'iec';
		readonly standaloneCsp?: boolean;
		readonly fromJson?: Record<string, unknown>;
		readonly fromLayout?: string;
		readonly fromCircuitikz?: string;
		readonly presetTitle?: string;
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
const zenerTex = CIRCUITIKZ_PRESETS[1]!.tex;
const groundTex = CIRCUITIKZ_PRESETS[2]!.tex;
const exeTex = CIRCUITIKZ_PRESETS[3]!.tex;

const CORE_SUMMARY = 'Compile a text schematic into SVG and inspect its connections.';

export const guides = new Map<string, Guide>([
	[
		'layout',
		{
			summary: 'Turn connections into a drawing with explicit component positions.',
			highlights: [
				'Deterministic topological placement',
				'Label-aware spacing & collision checks',
				'IEEE & IEC 60617 extent measurement'
			],
			code: `import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(\`${ladder}\`);
if (result.ok) console.log(result.source);`,
			extraVariants: [
				{
					id: 'iec-layout',
					label: 'IEC standard',
					fromLayout: iecLadder,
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
			highlights: [
				'Draft 2020-12 JSON Schema export',
				'JSON Pointer error diagnostics',
				'Lossless IEEE override preservation'
			],
			code: `import { jsonToSchemd } from '@schemd/json';

const result = jsonToSchemd({
  components: [
    ${documentIR.components.map((part) => JSON.stringify(part)).join(',\n    ')}
  ],
  connections: ${JSON.stringify(documentIR.connections)}
});
if (result.ok) console.log(result.source);`,
			extraVariants: [
				{
					id: 'iec-json',
					label: 'IEC fence IR',
					fromJson: iecDocumentIR,
					standard: 'iec',
					code: `import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson(${JSON.stringify(iecDocumentIR, null, 2)});
// Validates fence.standard and lowers directly to IEC 60617 SVG on core 1.7+.`
				}
			],
			apiDocs: [
				{
					id: 'jsonToSchemd',
					name: 'jsonToSchemd',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function jsonToSchemd(
  input: unknown,
  options?: JsonBridgeOptions
): JsonToSchemdResult`,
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
					signature: `function validateSchemdJson(input: unknown): JsonValidationResult`,
					summary:
						'Checks structured LLM or API payloads without compiling, returning deterministic JSON Pointer paths for every invalid field.',
					example: `import { validateSchemdJson, getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
const check = validateSchemdJson(payload);
if (!check.ok) console.error(check.issues);`
				},
				{
					id: 'compileSchemdJson',
					name: 'compileSchemdJson',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function compileSchemdJson(
  input: unknown,
  options?: CompileJsonOptions
): CompileJsonResult`,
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
			highlights: [
				'Topology-verified netlist oracle',
				'Exact TeX line:column diagnostics & source map',
				'Zero runtime deps · 10.4 KiB gzip · Worker-safe'
			],
			peerNote: 'Requires @schemd/core ^1.5.0 as a peer dependency; tested on 1.5.0 and 1.7.1.',
			code: `import { convertCircuitikz } from '@schemd/circuitikz';
import { compileSchematic } from '@schemd/core';

const tex = String.raw\`${tex}\`;
const result = convertCircuitikz(tex, { title: 'Series circuit' });
if (result.ok) {
  const { svg, sheet } = compileSchematic(result.source, result.fence);
}`,
			extraVariants: [
				{
					id: 'zener',
					label: 'Zener & junctions',
					fromCircuitikz: zenerTex,
					presetTitle: 'Zener regulator',
					code: `import { convertCircuitikz } from '@schemd/circuitikz';

const result = convertCircuitikz(String.raw\`${zenerTex}\`, {
  title: 'Zener regulator'
});
// Preserves diode polarity, invert flags, and 3-way junctions.`
				},
				{
					id: 'rc-ground',
					label: 'Switch & ground',
					fromCircuitikz: groundTex,
					presetTitle: 'Switched RC stage',
					code: `import { convertCircuitikz } from '@schemd/circuitikz';

const result = convertCircuitikz(String.raw\`${groundTex}\`, {
  title: 'Switched RC stage'
});
// Emits node[ground]{} as earth ground with label-pos=right.`
				},
				{
					id: 'exelearning',
					label: 'Math & voltage dir',
					fromCircuitikz: exeTex,
					presetTitle: 'Phase & temperature stage',
					code: `import { convertCircuitikz } from '@schemd/circuitikz';

const result = convertCircuitikz(String.raw\`${exeTex}\`, {
  title: 'Phase & temperature stage'
});
// Honours [voltage dir=RP] and all 96 core 1.5 math commands + \\surd.`
				}
			],
			apiDocs: [
				{
					id: 'convertCircuitikz',
					name: 'convertCircuitikz',
					kind: 'function',
					importFrom: '@schemd/circuitikz',
					presetId: 'series',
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

const result = convertCircuitikz(tex, { title: 'RC filter', strict: true });
if (result.ok) {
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
					presetId: 'zener',
					signature: `function connectivityOf(netlist: SchematicNetlist): CircuitConnectivity`,
					summary:
						'Projects a compiled @schemd/core netlist into canonical sorted terminal groups (ID.port), omitting junction parts and listing every unconnected terminal as a singleton net.',
					example: `import { connectivityOf } from '@schemd/circuitikz';
import { buildNetlist, compileSchematic } from '@schemd/core';

const { document } = compileSchematic(result.source, result.fence);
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
						['R, resistor, american resistor, european resistor', 'resistor (#amber)', 'in → out'],
						['C, capacitor', 'capacitor (#cyan)', 'in → out'],
						['L, inductor, american/cute/european inductor', 'inductor (#purple)', 'in → out'],
						[
							'battery, battery1, battery2',
							'source [type=battery] (#blue)',
							'positive → negative (flipped by voltage dir=RP|EF)'
						],
						['D, diode, empty diode, full diode', 'diode (#rose)', 'anode → cathode'],
						['zD', 'diode [type=zener] (#rose)', 'anode → cathode'],
						['leD', 'diode [type=led] (#rose)', 'anode → cathode'],
						[
							'nos, normal open switch, ospst, opening switch, cspst, closing switch, switch, spst',
							'switch [type=spst] (#emerald)',
							'in → out'
						],
						['short', 'orthogonal wire', '—'],
						[
							'node[ground]{} (right after a point)',
							'ground [style=earth label-pos=right] (#slate)',
							'in (0.84 units below point)'
						]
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
						['Math spaces', 'Normalized to single space', '\\, · \\; · \\: · \\ '],
						[
							'Text & Unicode symbols',
							'Accepted directly in text/math',
							"Letters, digits, .,-+/():' and °×÷±∓·≤≥≠≈∞√∝∠→←↔⇒"
						],
						[
							'Label keys',
							'Extracted verbatim (no auto-units)',
							'NAME=text, l=text (clean); l_=, l^=, a=, a_=, a^= (warning)'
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
						[
							'Presentation values',
							'color=..., line width=..., l_=, l^=, a=, a_=, a^=',
							'Ignored with warning; positioned labels keep text'
						],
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
						'Valid CircuiTikZ outside the 0.1.0 subset (such as ncs, V/I sources, v=/i=, \\node statements), or presentation keys (warning unless strict: true).',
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
					'R · C · L · battery · D · zD · leD · nos · ospst · cspst · ground · short',
					'Supports passives, batteries (battery, battery1, battery2 with voltage dir), diodes, open switches, node[ground]{}, core 1.5 math labels and wires.'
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
			highlights: [
				'10 tools · 5 reference resources · 3 prompts',
				'Stdio transport for Claude, Cursor & VS Code',
				'Bounded host limits & structured JSON repair'
			],
			language: 'JSON',
			code: JSON.stringify(
				{ mcpServers: { schemd: { command: 'npx', args: ['-y', '@schemd/mcp'] } } },
				null,
				2
			),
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
	standard?: 'ieee' | 'iec',
	standaloneCsp?: boolean
) {
	const title = '@schemd/' + slug;
	const compiled = compileSchematic(source, {
		title,
		bounds: 'auto',
		...(standard && standard !== 'ieee' ? { standard } : {}),
		...(standaloneCsp ? { mode: 'default', standalone: true, palette: 'light' } : {}),
		idPrefix: `package-${slug}-${idSuffix}`
	});
	return {
		html: compiled.svg,
		link: playgroundHref(version, { source, title, standard }),
		source
	};
}

function buildCircuitikzPreview(version: string): CircuitikzInitialPreview {
	const preset = CIRCUITIKZ_PRESETS[0]!;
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
		playgroundLink: playgroundHref(version, { source: converted.source, title: preset.title }),
		texLink: playgroundTexHref(version, { tex: preset.tex, title: preset.title }),
		sourceMap: converted.sourceMap,
		connectivity,
		diagnostics: converted.diagnostics
	};
}

export function packageSummary(slug: string, fallback: string): string {
	if (slug === 'core') return CORE_SUMMARY;
	return guides.get(slug)?.summary ?? fallback;
}

export function example(slug: string, version: string) {
	const guide = guides.get(slug);
	if (!guide) return;
	let source = guide.source;
	let defaultLiveInput: string | undefined;
	if (slug === 'json') {
		const result = jsonToSchemd(documentIR);
		if (!result.ok) throw new Error('Invalid package example for json');
		source = result.source;
		defaultLiveInput = JSON.stringify(documentIR, null, 2);
	} else if (slug === 'layout') {
		const result = layoutSchematic(ladder);
		if (!result.ok) throw new Error('Invalid package example for layout');
		source = result.source;
		defaultLiveInput = ladder;
	} else if (slug === 'circuitikz') {
		const result = convertCircuitikz(tex, { title: '@schemd/circuitikz' });
		if (!result.ok || !result.source) throw new Error('Invalid package example for circuitikz');
		source = result.source;
		defaultLiveInput = tex;
	}

	const defaultDrawing = source
		? renderDrawing(source, slug, version, 'default', guide.standard)
		: undefined;

	const variants: GuideVariant[] = [
		{
			id: 'default',
			label:
				slug === 'layout'
					? 'Auto-layout'
					: slug === 'circuitikz'
						? 'Series battery'
						: 'JSON → schemd',
			code: guide.code,
			language: guide.language ?? 'JavaScript',
			highlighted: highlightCodeHtml(guide.code, slug === 'mcp' ? 'json' : 'js'),
			drawing: defaultDrawing,
			liveInput: defaultLiveInput,
			...(slug === 'circuitikz'
				? { texLink: playgroundTexHref(version, { tex, title: 'Series battery loop' }) }
				: {})
		}
	];

	for (const extra of guide.extraVariants ?? []) {
		let extraSource = extra.source;
		let extraLiveInput: string | undefined;
		let extraTexLink: string | undefined;
		if (extra.fromJson) {
			const res = jsonToSchemd(extra.fromJson);
			if (res.ok) extraSource = res.source;
			extraLiveInput = JSON.stringify(extra.fromJson, null, 2);
		} else if (extra.fromLayout) {
			const res = layoutSchematic(extra.fromLayout, {
				fence: {
					title: '@schemd/' + slug,
					bounds: 'auto',
					...(extra.standard ? { standard: extra.standard } : {})
				}
			});
			if (res.ok) extraSource = res.source;
			extraLiveInput = extra.fromLayout;
		} else if (extra.fromCircuitikz) {
			const res = convertCircuitikz(extra.fromCircuitikz, {
				title: extra.presetTitle ?? '@schemd/circuitikz'
			});
			if (res.ok && res.source) extraSource = res.source;
			extraLiveInput = extra.fromCircuitikz;
			extraTexLink = playgroundTexHref(version, {
				tex: extra.fromCircuitikz,
				title: extra.presetTitle
			});
		}
		variants.push({
			id: extra.id,
			label: extra.label,
			code: extra.code,
			language: guide.language ?? 'JavaScript',
			highlighted: highlightCodeHtml(extra.code, 'js'),
			drawing: extraSource
				? renderDrawing(extraSource, slug, version, extra.id, extra.standard, extra.standaloneCsp)
				: undefined,
			liveInput: extraLiveInput,
			texLink: extraTexLink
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
		highlights: guide.highlights,
		peerNote: guide.peerNote,
		topics: guide.topics,
		code: guide.code,
		language: guide.language ?? 'JavaScript',
		highlighted: highlightCodeHtml(guide.code, slug === 'mcp' ? 'json' : 'js'),
		drawing: defaultDrawing,
		variants: variants.length > 1 ? variants : undefined,
		apiDocs,
		subsetSections: guide.subsetSections,
		diagnosticDocs: guide.diagnosticDocs,
		capabilityGroups: guide.capabilityGroups,
		subpaths: guide.subpaths,
		circuitikzPreview: slug === 'circuitikz' ? buildCircuitikzPreview(version) : undefined
	};
}

export { circuit, ladder, documentIR };
