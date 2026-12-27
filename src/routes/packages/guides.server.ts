import { CIRCUITIKZ_PRESETS } from '#lib/circuitikz-presets.ts';
import type { SourceLanguage } from '#lib/source-tokens.ts';
import { CRATE_DOCS } from './crates.server';

type Topic = readonly [string, string];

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
	/** Of the signature, and of the example unless it has its own. TypeScript when left out. */
	readonly language?: SourceLanguage;
	readonly exampleLanguage?: SourceLanguage;
	readonly signature: string;
	readonly summary: string;
	readonly fields?: readonly ApiFieldRow[];
	readonly example?: string;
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

interface Guide {
	readonly summary: string;
	readonly apiDocs: readonly ApiDocEntry[];
	readonly subsetSections?: readonly SubsetTableSection[];
	readonly diagnosticDocs?: readonly DiagnosticDocEntry[];
	readonly capabilityGroups?: readonly GuideCapabilityGroup[];
	readonly subpaths?: readonly Topic[];
}

export const ladder = `port:IN "Input" #blue
resistor:R1 "1 k" #amber
port:OUT "Output" #emerald

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #amber [ortho]`;

export const circuit = `source:V1 "5 V" at (90, 200) #blue [type=battery orientation=down]
resistor:R1 "1 k" at (270, 100) #amber
diode:D1 "LED" at (450, 200) #emerald [type=led orientation=down]

V1.positive -> R1.in #blue [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> V1.negative #emerald [ortho]`;

export const documentIR = {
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
			apiDocs: [
				{
					id: 'layoutSchematic',
					name: 'layoutSchematic',
					kind: 'function',
					importFrom: '@schemd/layout',
					signature: `function layoutSchematic(
  source: string,
  options?: LayoutSchematicOptions
): LayoutSchematicResult

interface LayoutSchematicOptions {
  readonly fence?: SchematicFence & { readonly standard?: 'ieee' | 'iec' };
  readonly origin?: { readonly x: number; readonly y: number };
  readonly columnGap?: number;
  readonly rowGap?: number;
  readonly groupGap?: number;
  readonly snap?: number;
  readonly crossingSweeps?: number;
  readonly autoOrient?: boolean;
  readonly resolveLabels?: boolean;
  readonly relaxScales?: readonly number[];
}`,
					summary:
						'Gives grid coordinates to every part without a position. It allows for label widths, wire crossings and the size of the symbols, and the same input gives the same result.',
					fields: [
						{
							name: 'options.fence',
							type: 'SchematicFence',
							defaultValue: "{ bounds: 'auto', title: 'Schematic' }",
							description: 'Sheet settings passed to @schemd/core, including standard: "iec".'
						},
						{
							name: 'options.columnGap',
							type: 'number',
							defaultValue: '80',
							description: 'Horizontal distance between columns, in drawing units.'
						},
						{
							name: 'options.rowGap',
							type: 'number',
							defaultValue: '70',
							description: 'Vertical distance between parts in the same column.'
						},
						{
							name: 'options.groupGap',
							type: 'number',
							defaultValue: '110',
							description: 'Vertical distance between circuits that share no wire.'
						},
						{
							name: 'options.origin',
							type: '{ x: number; y: number }',
							defaultValue: '{ x: 100, y: 120 }',
							description: 'Where the first part is placed.'
						},
						{
							name: 'options.snap',
							type: 'number',
							defaultValue: '10',
							description: 'Coordinates are multiples of this number.'
						},
						{
							name: 'options.crossingSweeps',
							type: 'number',
							defaultValue: '4',
							description: 'How often the order of the rows is improved to avoid crossings.'
						},
						{
							name: 'options.autoOrient',
							type: 'boolean',
							defaultValue: 'true',
							description: 'Turns two-pin parts that are wired to ground so that they point down.'
						},
						{
							name: 'options.resolveLabels',
							type: 'boolean',
							defaultValue: 'true',
							description: 'Moves labels that would lie on something else.'
						},
						{
							name: 'options.relaxScales',
							type: 'readonly number[]',
							defaultValue: '[1, 1.35, 1.75, 2.25]',
							description: 'Factors for the gaps, tried in this order until all wires fit.'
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
				},
				{
					id: 'LayoutSchematicResult',
					name: 'LayoutSchematicResult',
					kind: 'type',
					importFrom: '@schemd/layout',
					signature: String.raw`type LayoutSchematicResult =
  | {
      readonly ok: false;
      readonly source: string;
      readonly diagnostics: readonly ClassifiedSchematicDiagnostic[];
      readonly placements: readonly LayoutPlacement[];
      readonly relaxationStep: number;
      readonly labelAdjustments: readonly { readonly id: string; readonly labelPos: string }[];
      readonly labelOverlaps: readonly [];
    }
  | {
      readonly ok: true;
      readonly source: string;
      readonly fence: SchematicFence;
      readonly placements: readonly LayoutPlacement[];
      readonly relaxationStep: number;
      readonly labelAdjustments: readonly { readonly id: string; readonly labelPos: string }[];
      readonly sheet: SchematicSheet;
      readonly netlist: SchematicNetlist;
      readonly rules: readonly SchematicDiagnostic[];
      readonly labelOverlaps: readonly LabelOverlap[];
      readonly routing: SchematicRoutingReport;
      readonly diagnostics: readonly [];
    };
interface LayoutPlacement {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly layer: number;
  readonly row: number;
  readonly role: 'main' | 'power' | 'ground';
  readonly orientation?: 'down';
}`,
					summary:
						'source has the new coordinates when ok is true. relaxationStep is the index of the factor in relaxScales that was used.'
				}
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
						'Checks an untrusted JSON object against the schema of the installed compiler, then writes it as schemd source with a fence.',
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
						'Reads schemd text into JSON. On an IEC sheet, a part that asks for its IEEE symbol keeps that choice.',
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
						'Checks JSON from a model or an API without compiling it. Each invalid field comes back with its JSON Pointer.',
					example: `import { validateSchemdJson } from '@schemd/json';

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
						'Checks the JSON, writes the source and compiles the SVG in one call. Parts without coordinates are placed first.',
					example: `import { compileSchemdJson } from '@schemd/json';

const compiled = compileSchemdJson(${JSON.stringify(iecDocumentIR, null, 2)});
if (compiled.ok) console.log(compiled.svg);`
				},
				{
					id: 'getSchemdJsonSchema',
					name: 'getSchemdJsonSchema',
					kind: 'function',
					importFrom: '@schemd/json',
					signature: `function getSchemdJsonSchema(): Readonly<Record<string, unknown>>`,
					summary:
						'Returns the JSON Schema (draft 2020-12) of the document. Give it to a model that can write structured output.',
					example: `import { getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
console.log(JSON.stringify(schema));`
				},
				{
					id: 'SchemdJsonDocument',
					name: 'SchemdJsonDocument',
					kind: 'type',
					importFrom: '@schemd/json',
					signature: String.raw`interface SchemdJsonDocument {
  readonly fence?: SchemdJsonFence;
  readonly subcircuits?: readonly SchemdJsonSubcircuit[];
  readonly components: readonly SchemdJsonComponent[];
  readonly connections?: readonly SchemdJsonConnection[];
  readonly annotations?: readonly SchemdJsonAnnotation[];
}
interface SchemdJsonFence {
  readonly title?: string;
  readonly bounds?: 'auto' | SchematicBounds;
  readonly labels?: SchematicLabelMode;
  readonly standard?: SchemdJsonStandard;
}
interface SchemdJsonComponent {
  readonly kind: string;
  readonly id: string;
  readonly label?: string;
  readonly at?: { readonly x: number; readonly y: number };
  readonly placement?: readonly SchemdJsonRelation[];
  readonly color?: string;
  readonly options?: Readonly<Record<string, string | number>>;
}
interface SchemdJsonRelation {
  readonly kind: SchematicPlacementKind;
  readonly ref: string;
  readonly port?: string;
  readonly gap?: number;
  readonly at?: string;
}
interface SchemdJsonConnection {
  readonly from: string;
  readonly to: string;
  readonly color?: string;
  readonly curve?: SchemdJsonCurve;
  readonly dashed?: boolean;
  readonly signal?: SchematicSignalKind;
  readonly relation?: UmlRelationKind;
  readonly markerStart?: SchematicSignalMarker;
  readonly markerEnd?: SchematicSignalMarker;
  readonly net?: string;
  readonly width?: number;
  readonly trunk?: boolean;
  readonly label?: string;
}
type SchemdJsonAnnotation = {
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly color?: string;
  readonly side?: 'auto' | 'top' | 'bottom' | 'left' | 'right';
} & (
  | { readonly quantity: 'voltage'; readonly style?: 'arrow' | 'signs' }
  | { readonly quantity: 'current'; readonly pos?: 'before' | 'mid' | 'after' }
);
interface SchemdJsonSubcircuit {
  readonly name: string;
  readonly params?: Readonly<Record<string, string | null>>;
  readonly components: readonly SchemdJsonComponent[];
  readonly connections?: readonly SchemdJsonConnection[];
  readonly annotations?: readonly SchemdJsonAnnotation[];
  readonly expose?: Readonly<Record<string, string>>;
}
type SchemdJsonStandard = 'ieee' | 'iec';
type SchemdJsonCurve = 'line' | 'ortho' | 'bezier';`,
					summary:
						'The shape of a circuit in JSON. Types that start with Schematic or Uml come from @schemd/core.'
				},
				{
					id: 'JsonToSchemdOptions',
					name: 'JsonToSchemdOptions',
					kind: 'type',
					importFrom: '@schemd/json',
					signature: String.raw`interface JsonToSchemdOptions {
  readonly defaultColor?: string;
  readonly defaultTitle?: string;
}`,
					summary: 'Values for a document that leaves out its colors or its title.',
					fields: [
						{
							name: 'defaultColor',
							type: 'string',
							defaultValue: "'#slate'",
							description: 'Color of parts and wires that have none.'
						},
						{
							name: 'defaultTitle',
							type: 'string',
							defaultValue: "'Schematic'",
							description: 'Title when the fence has none.'
						}
					]
				},
				{
					id: 'SchemdJsonCompilation',
					name: 'SchemdJsonCompilation',
					kind: 'type',
					importFrom: '@schemd/json',
					signature: String.raw`interface SchemdJsonIssue {
  readonly path: string;
  readonly message: string;
}
type SchemdJsonConversion =
  | { readonly ok: false; readonly issues: readonly SchemdJsonIssue[] }
  | {
      readonly ok: true;
      readonly source: string;
      readonly fence: SchematicFence;
      readonly issues: readonly [];
    };
type SchemdJsonCompilation =
  | {
      readonly ok: false;
      readonly source?: string;
      readonly fence?: SchematicFence;
      readonly issues: readonly SchemdJsonIssue[];
      readonly diagnostics: readonly ClassifiedSchematicDiagnostic[];
    }
  | {
      readonly ok: true;
      readonly source: string;
      readonly fence: SchematicFence;
      readonly svg: string;
      readonly sheet: SchematicSheet;
      readonly netlist: SchematicNetlist;
      readonly rules: readonly SchematicDiagnostic[];
      readonly labelOverlaps: readonly LabelOverlap[];
      readonly routing: SchematicRoutingReport;
      readonly placements: readonly SchematicPlacement[];
      readonly metrics: SchematicCompilation['metrics'];
      readonly issues: readonly [];
      readonly diagnostics: readonly [];
    };`,
					summary:
						'What a conversion and a compilation return. Check ok first. issues are faults in the JSON, and diagnostics are errors from the compiler.'
				}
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
					signature: `function convertCircuitikz(
  source: string,
  options?: ConvertCircuitikzOptions
): CircuitikzConversion`,
					summary:
						'Converts one \\begin{circuitikz}...\\end{circuitikz} environment into schemd source with a fence and a line-by-line source map. A result marked ok has been compiled with @schemd/core and its connections match those in the TeX.',
					fields: [
						{
							name: 'options.title',
							type: 'string (1..120)',
							defaultValue: "'Converted CircuiTikZ circuit'",
							description: 'Accessible title for the fence.'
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
								'Turns warnings about presentation keys (thick, color, mirror...) into errors.'
						},
						{
							name: 'options.maxSourceLength',
							type: 'integer (1..1_000_000)',
							defaultValue: '100_000',
							description:
								'Longest TeX input, in UTF-16 code units. A longer one returns a limit error.'
						},
						{
							name: 'return.ok',
							type: 'boolean',
							description:
								'True when there are no errors. When it is false, source and fence are undefined.'
						},
						{
							name: 'return.sourceMap',
							type: 'readonly CircuitikzMapping[]',
							description: 'Gives the TeX line and columns that each schemd line came from.'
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
					signature: `function connectivityOf(netlist: SchematicNetlist): CircuitConnectivity`,
					summary:
						'Turns a compiled netlist into sorted groups of pins (ID.port). Junctions are left out, and an unconnected pin is listed as a net of its own.',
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
						'Compares the connections of two circuits and ignores how the wires are drawn. It returns the first difference as a sentence, or undefined when they match.',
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
						'Sorts the pins in each net, removes repeats and puts the nets in a fixed order.',
					example: `import { canonical } from '@schemd/circuitikz';

const normalized = canonical([['R2.in', 'R1.out', 'R1.out'], ['B1.positive', 'R2.out']]);`
				},
				{
					id: 'CircuitikzConversion',
					name: 'CircuitikzConversion',
					kind: 'type',
					importFrom: '@schemd/circuitikz',
					signature: String.raw`interface CircuitikzConversion {
  readonly ok: boolean;
  readonly source: string | undefined;
  readonly fence: SchematicFence | undefined;
  readonly diagnostics: readonly CircuitikzDiagnostic[];
  readonly sourceMap: readonly CircuitikzMapping[];
}
interface CircuitikzDiagnostic {
  readonly code: CircuitikzDiagnosticCode;
  readonly message: string;
  readonly line: number;
  readonly column: number;
  readonly endColumn: number;
  readonly severity: 'error' | 'warning';
}
type CircuitikzDiagnosticCode =
  | 'syntax'
  | 'unsupported'
  | 'geometry'
  | 'reference'
  | 'limit'
  | 'internal';
interface CircuitikzMapping {
  readonly schemdLine: number;
  readonly line: number;
  readonly column: number;
  readonly endColumn: number;
}
interface ConvertCircuitikzOptions {
  readonly title?: string;
  readonly strict?: boolean;
  readonly maxSourceLength?: number;
  readonly labels?: SchematicLabelMode;
}
type CircuitConnectivity = readonly (readonly string[])[];`,
					summary:
						'The types of a conversion. Lines and columns count from 1, and endColumn is the column after the last character.'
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
						'The public TypeScript types and nothing else. This entry adds no code to a bundle.',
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
						'Each CircuiTikZ shape it knows becomes one schemd kind with a fixed colour and keeps its polarity.',
					columns: ['CircuiTikZ syntax', 'What schemd receives', 'Terminals (start, then end)'],
					rows: [
						[
							'R, resistor',
							'resistor (#amber) · [standard=iec] with european resistors',
							'in → out'
						],
						['american resistor', 'resistor (#amber)', 'in → out'],
						['european resistor', 'resistor [standard=iec] (#amber)', 'in → out'],
						['C, capacitor', 'capacitor (#cyan)', 'in → out'],
						[
							'L, inductor',
							'inductor (#purple) · [standard=iec] with european inductors',
							'in → out'
						],
						['american inductor, cute inductor', 'inductor (#purple)', 'in → out'],
						['european inductor', 'inductor [standard=iec] (#purple)', 'in → out'],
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
						"The default is noold. The last voltage dir option sets the positive terminal for each source. Use invert to swap one part's terminals.",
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
						'One TikZ unit is 100 schemd units. Coordinates stay exact to 1/100 of a TikZ unit, y is flipped and the origin moves to 80,80.',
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
							'Corners are merged; 3 or more wires that meet get a junction'
						],
						['to[open]', 'Leave a gap', 'Omit labels and invert'],
						[
							'european resistors, american resistors',
							'Set the shape of R and resistor',
							'The last style wins. Explicit part names override it.'
						],
						[
							'european inductors, american inductors, cute inductors',
							'Set the shape of L and inductor',
							'The last style wins. Explicit part names override it.'
						],
						['cycle', 'Close subpath', 'Allowed after wire segments only, never after to[...]'],
						[
							'Component segments',
							'Geometry limit',
							'Horizontal or vertical only; length ≥ 0.84 TikZ units'
						]
					]
				},
				{
					id: 'labels',
					label: 'Labels & Math',
					intro:
						'Matches @schemd/core 1.5.0. All 96 math commands convert, as do the eXeLearning normalizer commands and Unicode math symbols.',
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
							'Removed, since the compiler draws upright text',
							'{$1\\,\\mathrm{k}\\Omega$}, 45\\ensuremath{^\\circ}, 25 \\ensuremath{^\\circ}C'
						],
						[
							'V=$E$, I=$J$',
							'Keep text without an arrow',
							'For inverted sources use V, invert, l=$E$ or I, invert, l=$J$'
						],
						['Math spaces', 'Becomes a single space', '\\, · \\; · \\: · \\ '],
						[
							'Text and Unicode symbols',
							'Accepted in text and in math',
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
							'Copied as written, with no unit added',
							'NAME=text, l=text (default placement)'
						]
					]
				},
				{
					id: 'limits',
					label: 'Warnings & Limits',
					intro:
						'Keys that only change the look give warnings, or errors under strict: true. Size limits keep the time bounded on untrusted input.',
					columns: ['Category', 'Item and limit', 'Behaviour'],
					rows: [
						[
							'Presentation flags',
							'mirror, thick, thin, dashed, -*, *-, *-*, -o, o-, o-o',
							'Ignored with warning (error when strict: true)'
						],
						['Presentation values', 'color=..., line width=...', 'Ignored with warning'],
						[
							'Source length',
							'100,000 characters by default, 1,000,000 at most',
							'limit error before lexing'
						],
						[
							'Statements and path elements',
							'1,024 statements, with 4,096 elements in each',
							'limit error before graph construction'
						],
						[
							'Components and junctions',
							'512 components, grounds included, and 512 junctions',
							'limit error before emission'
						],
						[
							'Directions and brace depth',
							'64 segment directions and 32 levels of braces',
							'limit error, so that the time does not grow quadratically'
						]
					]
				}
			],
			diagnosticDocs: [
				{
					code: 'syntax',
					severity: 'error',
					summary:
						'TeX that cannot be read: a missing semicolon or brace, more than 2 decimal places, a blank line inside a command, or a repeated kind or label.',
					remedy:
						'Fix the underlined text. Reading resumes at the next semicolon, so every problem is reported at once.'
				},
				{
					code: 'unsupported',
					severity: 'error / warning',
					summary:
						'Unsupported constructs include v= and i= arrows, standalone \\node statements and the broad european option. Presentation keys give a warning, or an error in strict mode.',
					remedy:
						'Use an equivalent from the table above, or pass strict: false so that presentation keys give warnings.'
				},
				{
					code: 'geometry',
					severity: 'error',
					summary:
						'A part that is diagonal or shorter than 0.84 units, segments that overlap, a wire that ends in the middle of another, or parts too close together to route.',
					remedy:
						'Divide the wire at the shared coordinate, or widen the spacing by the distance in the message.'
				},
				{
					code: 'reference',
					severity: 'error',
					summary:
						'A named coordinate that is used before it is defined, never defined, or defined twice.',
					remedy:
						'Declare each named coordinate once, with \\coordinate (A) at (x,y); or an inline coordinate (A), before you use it.'
				},
				{
					code: 'limit',
					severity: 'error',
					summary:
						'The input is larger than a size limit, or a coordinate falls outside the 10,485.76 units a sheet can span.',
					remedy:
						'Divide a large circuit, use smaller coordinates, or raise maxSourceLength to at most 1,000,000.'
				},
				{
					code: 'internal',
					severity: 'error',
					summary:
						'@schemd/core refused the result, or its connections differ from those in the TeX.',
					remedy:
						'This is always a bug in the converter and never a TeX error. Please report the input on schemd/circuitikz.'
				}
			],
			subpaths: [
				[
					'@schemd/circuitikz/types',
					'The types CircuitikzConversion, CircuitikzDiagnostic, CircuitikzMapping and ConvertCircuitikzOptions.'
				]
			]
		}
	],
	[
		'mcp',
		{
			summary: 'Give an MCP client tools to compile, inspect and repair schematics.',
			apiDocs: [
				{
					id: 'mcp-stdio',
					name: 'npx -y @schemd/mcp',
					kind: 'subpath',
					importFrom: '@schemd/mcp',
					language: 'shell',
					exampleLanguage: 'json',
					signature: `npx -y @schemd/mcp`,
					summary:
						'Starts a Model Context Protocol server over standard input and output. It uses @schemd/core, @schemd/layout and @schemd/json, and limits how much one request can compile.',
					example: `{
  "mcpServers": {
    "schemd": {
      "command": "npx",
      "args": ["-y", "@schemd/mcp"]
    }
  }
}`
				},
				{
					id: 'createSchemdMcpServer',
					name: 'createSchemdMcpServer',
					kind: 'function',
					importFrom: '@schemd/mcp',
					signature: `function createSchemdMcpServer(serverOptions?: SchemdMcpServerOptions): SchemdMcpServer`,
					summary:
						'Creates the server without a connection. Call its tools directly, or pass it the messages from a transport of your own.',
					fields: [
						{
							name: 'serverOptions.limits',
							type: 'SchematicLimitOptions',
							defaultValue: 'DEFAULT_MCP_LIMITS',
							description:
								'Upper bounds for one drawing. Values that you leave out keep their default.'
						}
					],
					example: `import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer({ limits: { components: 200 } });
const result = server.callTool('schemd_compile', {
  source: 'resistor:R1 "10 k" at (120, 100) #amber'
});
console.log(result.isError ?? false, Object.keys(result.structuredContent));`
				},
				{
					id: 'attachStdioTransport',
					name: 'attachStdioTransport',
					kind: 'function',
					importFrom: '@schemd/mcp',
					signature: `function attachStdioTransport(
  server: SchemdMcpServer,
  input: LineReadable,
  output: LineWritable
): void`,
					summary:
						'Connects a server to two streams with one JSON message on each line. The schemd-mcp program does this with standard input and output.',
					example: `import { attachStdioTransport, createSchemdMcpServer } from '@schemd/mcp';

attachStdioTransport(createSchemdMcpServer(), process.stdin, process.stdout);`
				},
				{
					id: 'SchemdMcpServer',
					name: 'SchemdMcpServer',
					kind: 'type',
					importFrom: '@schemd/mcp',
					signature: String.raw`interface SchemdMcpServer {
  readonly tools: readonly McpToolDefinition[];
  readonly resources: readonly McpResourceDefinition[];
  readonly prompts: readonly McpPromptDefinition[];
  callTool(name: string, args?: Readonly<Record<string, unknown>>): McpToolResult;
  handleMessage(raw: unknown): JsonRpcResponse | undefined;
  handleLine(line: string): string | undefined;
}
interface SchemdMcpServerOptions {
  readonly limits?: SchematicLimitOptions;
}`,
					summary:
						'handleMessage takes a parsed message and handleLine takes its text. Both return undefined for a notification, which has no answer.'
				},
				{
					id: 'McpToolResult',
					name: 'McpToolResult',
					kind: 'type',
					importFrom: '@schemd/mcp',
					signature: String.raw`interface McpToolResult {
  readonly content: readonly { readonly type: 'text'; readonly text: string }[];
  readonly structuredContent: Readonly<Record<string, unknown>>;
  readonly isError?: boolean;
}
interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Readonly<Record<string, unknown>>;
}
interface McpResourceDefinition {
  readonly uri: string;
  readonly name: string;
  readonly description: string;
  readonly mimeType: string;
}
interface McpPromptDefinition {
  readonly name: string;
  readonly description: string;
  readonly arguments: readonly {
    readonly name: string;
    readonly description: string;
    readonly required?: boolean;
  }[];
}`,
					summary: 'The answer of a tool, and the entries that the server lists for a client.'
				},
				{
					id: 'JsonRpcRequest',
					name: 'JsonRpcRequest',
					kind: 'type',
					importFrom: '@schemd/mcp',
					signature: String.raw`interface JsonRpcRequest {
  readonly jsonrpc: '2.0';
  readonly id?: string | number | null;
  readonly method: string;
  readonly params?: Readonly<Record<string, unknown>>;
}
interface JsonRpcResponse {
  readonly jsonrpc: '2.0';
  readonly id: string | number | null;
  readonly result?: unknown;
  readonly error?: { readonly code: number; readonly message: string };
}
interface LineReadable {
  on(event: 'data', listener: (chunk: string | Uint8Array) => void): unknown;
  on(event: 'end', listener: () => void): unknown;
}
interface LineWritable {
  write(chunk: string): unknown;
}`,
					summary: 'Messages of the protocol, and the two streams that a transport needs.'
				},
				{
					id: 'mcp-constants',
					name: 'DEFAULT_MCP_LIMITS',
					kind: 'type',
					importFrom: '@schemd/mcp',
					signature: String.raw`const DEFAULT_MCP_LIMITS: SchematicLimitOptions;
const SUPPORTED_PROTOCOL_VERSIONS: readonly ['2025-03-26', '2024-11-05'];
const SERVER_INFO: Readonly<{ name: '@schemd/mcp'; version: string }>;
const PREVIEW_HTML: string;`,
					summary:
						'The limits for one drawing, the versions of the protocol, the name of the server and the page of the preview resource.',
					example: `import { DEFAULT_MCP_LIMITS, SERVER_INFO, SUPPORTED_PROTOCOL_VERSIONS } from '@schemd/mcp';

console.log(SERVER_INFO.version, SUPPORTED_PROTOCOL_VERSIONS[0], DEFAULT_MCP_LIMITS);`
				}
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
						['schemd_patch', 'Apply structured edits to the source.']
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

export function packageSummary(slug: string, fallback: string): string {
	if (slug === 'core') return CORE_SUMMARY;
	return guides.get(slug)?.summary ?? fallback;
}

/** What sits below a package's functions: its API, its rules and its messages. */
export function reference(slug: string) {
	const crate = CRATE_DOCS[slug];
	const guide = guides.get(slug) ?? (crate && { summary: '', apiDocs: crate });
	if (!guide) return;
	return {
		apiDocs: guide.apiDocs,
		subsetSections: guide.subsetSections,
		diagnosticDocs: guide.diagnosticDocs,
		capabilityGroups: guide.capabilityGroups,
		subpaths: guide.subpaths
	};
}
