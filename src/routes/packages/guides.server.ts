import { compileSchematic } from '@schemd/core';
import { jsonToSchemd } from '@schemd/json';
import { layoutSchematic } from '@schemd/layout';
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
	};
}

export interface GuideCapabilityGroup {
	readonly id: string;
	readonly label: string;
	readonly items: readonly Topic[];
}

interface Guide {
	readonly summary: string;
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
	}[];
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

const iecCircuit = `source:V1 "24 V" at (80, 170) #blue [type=voltage-dc]
switch:ES "E-Stop" at (240, 100) #rose [type=pushbutton-nc]
switch:SW "Door" at (410, 100) #emerald [type=spst-closed]
resistor:R1 "4.7 k\\Omega" at (590, 100) #amber
ground:G1 at (590, 240) #slate [label-pos=bottom]

V1.positive -> ES.in #blue [ortho]
ES.out -> SW.in #rose [ortho]
SW.out -> R1.in #emerald [ortho]
R1.out -> G1.in #amber [ortho]
V1.negative -> G1.in #slate [ortho]`;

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

// Converted with schemd/circuitikz at 43dc6b5 from the README input. Keep the
// preview reproducible even before an npm build is available.
const tex = `\\begin{circuitikz}
\\draw (0,0) to[battery1] (0,2)
  to[R=100] (2,2)
  to[R=200] (4,2)
  -- (4,0) -- (0,0);
\\end{circuitikz}`;

export const guides = new Map<string, Guide>([
	[
		'core',
		{
			summary: 'Compile a text schematic into SVG and inspect its connections.',
			source: circuit,
			code: `import { compileSchematic } from '@schemd/core';

const source = \`${circuit}\`;
const { svg } = compileSchematic(source, {
  bounds: 'auto', title: 'LED circuit'
});
console.log(svg);`,
			extraVariants: [
				{
					id: 'iec',
					label: 'IEC 60617',
					source: iecCircuit,
					standard: 'iec',
					code: `import { compileSchematic } from '@schemd/core';

const source = \`${iecCircuit}\`;
const { svg } = compileSchematic(source, {
  bounds: 'auto',
  title: 'IEC interlock',
  standard: 'iec'
});`
				},
				{
					id: 'csp',
					label: 'CSP standalone',
					source: circuit,
					standaloneCsp: true,
					code: `import { compileSchematic } from '@schemd/core';

const { svg } = compileSchematic(source, {
  bounds: 'auto',
  title: 'LED circuit',
  standalone: true,
  palette: 'light',
  description: '5 V battery driving an LED through a 1 k resistor.'
});
// Starts with <svg ...>, zero <style> tags, safe under style-src 'none'.`
				}
			],
			topics: [
				[
					'compileSchematic',
					'Pass source text, title, optional standard ("ieee" | "iec"), standalone, description and palette.'
				],
				[
					'@schemd/core/diagnostics',
					'Use auditSchematic and diagnoseSchematicStructured to inspect connectivity, routing and overlapping labels.'
				],
				[
					'@schemd/core/format',
					'Use patchSchematicSource and formatSchematicDocument to edit declarations while preserving surrounding text and IEC/IEEE overrides.'
				],
				[
					'@schemd/core/grammar',
					'Export live EBNF, GBNF constrained-decoding grammar, Draft 2020-12 JSON Schema and the 96-command math descriptor.'
				]
			],
			subpaths: [
				['@schemd/core/schema', 'Typed schemas and describeComponentPorts() for all 114 kinds.'],
				['@schemd/core/grammar', 'EBNF, GBNF, JSON IR Schema and language descriptor.'],
				[
					'@schemd/core/diagnostics',
					'36 structured sub-codes, hints, overlap audit and auditSchematic().'
				],
				[
					'@schemd/core/format',
					'Canonical formatter, coordinate materialization and semantic patching.'
				],
				[
					'@schemd/core/netlist',
					'Standalone netlist builder and structural design rules without layout.'
				],
				[
					'@schemd/core/decompile',
					'Linear full-mode SVG recovery back into canonical schemd source.'
				],
				['@schemd/core/describe', 'Deterministic plain-English circuit connectivity summaries.'],
				['@schemd/core/snapshot', 'Canonical text geometry digests for snapshot regression tests.']
			]
		}
	],
	[
		'layout',
		{
			summary: 'Turn connections into a drawing with explicit component positions.',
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
			source: `source:B1 at (80, 180) #blue [type=battery orientation=down]
resistor:R1 "100" at (180, 80) #amber
resistor:R2 "200" at (380, 80) #amber

B1.negative -> R1.in #blue [ortho]
R1.out -> R2.in #amber [ortho]
R2.out -> B1.positive #amber [ortho]`,
			code: `import { convertCircuitikz } from '@schemd/circuitikz';

const tex = String.raw\`${tex}\`;
const result = convertCircuitikz(tex);
console.log(result.ok ? result.source : result.diagnostics);`,
			topics: [
				[
					'convertCircuitikz',
					'Pass one circuitikz environment. The result contains schemd source, sheet settings and a source map. One TikZ unit maps to 100 drawing units.'
				],
				[
					'R · C · L · battery1 · D · zD · leD · nos · ospst · short',
					'The preview supports passives, a single cell, diodes, open switches and wires. Other battery forms and ground nodes are pending.'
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
			]
		}
	],
	[
		'mcp',
		{
			summary: 'Give an MCP client tools to compile, inspect and repair schematics.',
			language: 'JSON',
			code: JSON.stringify(
				{ mcpServers: { schemd: { command: 'npx', args: ['-y', '@schemd/mcp'] } } },
				null,
				2
			),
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
		link: playgroundHref(version, { source, title, standard })
	};
}

export function example(slug: string, version: string) {
	const guide = guides.get(slug);
	if (!guide) return;
	let source = guide.source;
	if (slug === 'json' || slug === 'layout') {
		const result = slug === 'json' ? jsonToSchemd(documentIR) : layoutSchematic(ladder);
		if (!result.ok) throw new Error('Invalid package example for ' + slug);
		source = result.source;
	}
	const defaultDrawing = source
		? renderDrawing(source, slug, version, 'default', guide.standard)
		: undefined;

	const variants: GuideVariant[] = [
		{
			id: 'default',
			label: slug === 'core' ? 'IEEE circuit' : slug === 'layout' ? 'Auto-layout' : 'JSON → schemd',
			code: guide.code,
			language: guide.language ?? 'JavaScript',
			highlighted: highlightCodeHtml(guide.code, 'js'),
			drawing: defaultDrawing
		}
	];

	for (const extra of guide.extraVariants ?? []) {
		let extraSource = extra.source;
		if (extra.fromJson) {
			const res = jsonToSchemd(extra.fromJson);
			if (res.ok) extraSource = res.source;
		} else if (extra.fromLayout) {
			const res = layoutSchematic(extra.fromLayout, {
				fence: {
					title: '@schemd/' + slug,
					bounds: 'auto',
					...(extra.standard ? { standard: extra.standard } : {})
				}
			});
			if (res.ok) extraSource = res.source;
		}
		variants.push({
			id: extra.id,
			label: extra.label,
			code: extra.code,
			language: guide.language ?? 'JavaScript',
			highlighted: highlightCodeHtml(extra.code, 'js'),
			drawing: extraSource
				? renderDrawing(extraSource, slug, version, extra.id, extra.standard, extra.standaloneCsp)
				: undefined
		});
	}

	return {
		topics: guide.topics,
		code: guide.code,
		language: guide.language ?? 'JavaScript',
		highlighted: highlightCodeHtml(guide.code, 'js'),
		drawing: defaultDrawing,
		variants: variants.length > 1 ? variants : undefined,
		capabilityGroups: guide.capabilityGroups,
		subpaths: guide.subpaths
	};
}

export { circuit, ladder, documentIR };
