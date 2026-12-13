import { compileSchematic } from '@schemd/core';
import { jsonToSchemd } from '@schemd/json';
import { layoutSchematic } from '@schemd/layout';
import { playgroundHref } from '#lib/state-uri.ts';
import { highlightCodeHtml } from '#lib/server/code-highlight.ts';

type Topic = readonly [string, string];
interface Guide {
	summary: string;
	topics: Topic[];
	code: string;
	language?: string;
	source?: string;
}

const ladder = `port:IN "Input" #blue
resistor:R1 "1 k" #amber
port:OUT "Output" #emerald

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #amber [ortho]`;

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
			topics: [
				[
					'compileSchematic',
					'Pass source text and a title. Automatic bounds fit the entire drawing, including labels.'
				],
				[
					'@schemd/core/diagnostics',
					'Use auditSchematic to inspect connectivity, routing and overlapping labels.'
				],
				[
					'@schemd/core/format',
					'Use patchSchematicSource to edit a declaration while preserving the surrounding text.'
				]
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
			topics: [
				[
					'layoutSchematic',
					'Declare components and wires without coordinates. The layout engine groups connected parts and chooses positions for them.'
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
			topics: [
				['getSchemdJsonSchema', 'Use the JSON Schema to constrain a generator or editor.'],
				['validateSchemdJson', 'Find invalid fields by their JSON Pointer paths.'],
				[
					'schemdToJson',
					'Parse a schematic into structured data. Converting back produces canonical source.'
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
				['schemd_compile', 'Pass source and sheet options to render an SVG.'],
				['schemd_diagnose', 'Inspect compiler diagnostics before proposing a source edit.'],
				[
					'schemd_layout · schemd_from_json',
					'Place a circuit or turn structured tool output into a schematic.'
				],
				[
					'schemd://reference/schema.json',
					'Read the schema from the server to generate valid component records.'
				]
			]
		}
	]
]);

export function example(slug: string, version: string) {
	const guide = guides.get(slug);
	if (!guide) return;
	let source = guide.source;
	if (slug === 'json' || slug === 'layout') {
		const result = slug === 'json' ? jsonToSchemd(documentIR) : layoutSchematic(ladder);
		if (!result.ok) throw new Error('Invalid package example for ' + slug);
		source = result.source;
	}
	const title = '@schemd/' + slug;
	return {
		topics: guide.topics,
		code: guide.code,
		language: guide.language ?? 'JavaScript',
		highlighted: highlightCodeHtml(guide.code, 'js'),
		drawing: source
			? {
					html: compileSchematic(source, { title, bounds: 'auto', idPrefix: 'package-' + slug })
						.svg,
					link: playgroundHref(version, { source, title })
				}
			: undefined
	};
}

export { circuit, ladder, documentIR };
