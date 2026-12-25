/**
 * What each package reads, writes and can be asked to do.
 *
 * `/packages/<slug>` renders one page per entry, so a new package is an entry here and a branch
 * in `run.ts`. Sentences are message keys: the pages pass them through `t()`.
 */
import type { Notation } from '../circuits.ts';

export interface PackageFunction {
	readonly id: string;
	/** The call as a reader would write it. */
	readonly signature: string;
	readonly what: string;
	/** Set when it reads something other than schemd. */
	readonly needs?: Notation;
}

export interface PackageEntry {
	readonly slug: string;
	readonly name: string;
	readonly subject: string;
	readonly registry: 'npm' | 'crates.io';
	/** What a person wants when this is the package they need. */
	readonly task: string;
	readonly lead: string;
	readonly reads: string;
	readonly writes: string;
	/** What really runs on the page, and what does not. */
	readonly live: string;
	readonly limits: string;
	/** Ids from `circuits.ts`; the first is shown to a visitor with no circuit of their own. */
	readonly examples: readonly [string, ...string[]];
	readonly functions: readonly [PackageFunction, ...PackageFunction[]];
	readonly commands?: readonly string[];
	readonly notes?: readonly string[];
}

const tool = (id: string, what: string): PackageFunction => ({ id, signature: id, what });

export const PACKAGES: readonly PackageEntry[] = [
	{
		slug: 'core',
		subject: 'TypeScript circuit diagram compiler',
		name: '@schemd/core',
		registry: 'npm',
		task: 'Turn text into an SVG',
		lead: 'Compiles a few lines of text into an SVG schematic. It has no dependencies and needs no browser, so it runs in a build step, a server or a worker.',
		reads: 'schemd text, and its own SVG when written in full mode',
		writes: 'SVG, a netlist and a description',
		live: 'The npm package runs in this page.',
		limits: 'An SVG written in another mode has no source inside it and cannot be read back.',
		examples: ['divider', 'sallen-key', 'ladder', 'ghz', 'adder'],
		functions: [
			{
				id: 'compile',
				signature: 'compileSchematic(source, options)',
				what: 'Text in, SVG out, with positions, routes and a source map.'
			},
			{
				id: 'diagnose',
				signature: 'diagnoseSchematicStructured(source, fence)',
				what: 'Every mistake at once, with line, column and a suggested fix. Shown on this circuit with one letter removed.'
			},
			{
				id: 'audit',
				signature: 'auditSchematic(source, fence)',
				what: 'Checks wiring rules and finds labels that sit on wires, with a better position for each.'
			},
			{
				id: 'netlist',
				signature: 'buildNetlist(document)',
				what: 'The connections without the drawing: every wire and the net it belongs to.'
			},
			{
				id: 'describe',
				signature: 'describeSchematic(document)',
				what: 'A plain description for alt text, search or a screen reader.'
			},
			{
				id: 'decompile',
				signature: 'parseSchematicSvg(svg)',
				what: 'Reads a full-mode SVG back into parts and connections, so a published drawing keeps its source.'
			},
			{
				id: 'format',
				signature: 'formatSchematicDocument(document)',
				what: 'Prints the one canonical spelling of a circuit.'
			}
		]
	},
	{
		slug: 'layout',
		subject: 'Automatic circuit layout',
		name: '@schemd/layout',
		registry: 'npm',
		task: 'Place the parts for me',
		lead: 'Places the parts for you. Write what connects to what, leave out every coordinate, and get back source with positions that is ready to compile.',
		reads: 'schemd text without positions',
		writes: 'schemd text with positions',
		live: 'The npm package runs in this page.',
		limits: 'It places every part itself, so positions you wrote are replaced.',
		examples: ['sallen-key', 'divider', 'ladder', 'adder'],
		functions: [
			{
				id: 'layout',
				signature: 'layoutSchematic(source, options)',
				what: 'Sources go left, loads right, rails above and grounds below. The same input always gives the same drawing.'
			},
			{
				id: 'places',
				signature: 'result.placements',
				what: 'The layer and row each part was given, so you can see why it went there.'
			},
			{
				id: 'labels',
				signature: 'result.labelAdjustments',
				what: 'Labels it moved after routing, because they landed on a wire.'
			}
		]
	},
	{
		slug: 'json',
		subject: 'JSON Schema for circuit diagrams',
		name: '@schemd/json',
		registry: 'npm',
		task: 'Read or write JSON',
		lead: 'A strict JSON form of the language, for models that return structured output and programs that generate circuits.',
		reads: 'JSON and schemd text',
		writes: 'schemd text and JSON',
		live: 'The npm package runs in this page.',
		limits: 'Comments and spacing are not part of the JSON form.',
		examples: ['ghz', 'divider', 'sallen-key'],
		functions: [
			{
				id: 'to',
				signature: 'schemdToJson(source, fence)',
				what: 'The circuit as JSON.'
			},
			{
				id: 'from',
				signature: 'jsonToSchemd(document)',
				what: 'JSON back to source. An invalid document returns issues and no source.'
			},
			{
				id: 'validate',
				signature: 'validateSchemdJson(document)',
				what: 'Each problem comes with a JSON Pointer, so a model can correct one field and keep the rest. Shown with a wrong kind and a port that does not exist.'
			},
			{
				id: 'schema',
				signature: 'getSchemdJsonSchema()',
				what: 'The JSON Schema to pass to a structured-output API.'
			}
		]
	},
	{
		slug: 'circuitikz',
		subject: 'CircuiTikZ to schemd converter',
		name: '@schemd/circuitikz',
		registry: 'npm',
		task: 'Convert CircuiTikZ from LaTeX',
		lead: 'Turns a CircuiTikZ figure into schemd. It checks its own result against the connections in the TeX, and refuses any part it does not know.',
		reads: 'CircuiTikZ',
		writes: 'schemd text',
		live: 'The npm package runs in this page.',
		limits: 'It never writes TeX, and it refuses a symbol it does not know.',
		examples: ['bridge'],
		functions: [
			{
				id: 'convert',
				signature: 'convertCircuitikz(tex, options)',
				what: 'Source, fence and a map from each TeX range to a schemd line.',
				needs: 'tex'
			},
			{
				id: 'map',
				signature: 'result.sourceMap',
				what: 'Which part of the TeX produced each schemd line.',
				needs: 'tex'
			},
			{
				id: 'connect',
				signature: 'connectivityOf(netlist)',
				what: 'Which pins are tied together, in one sorted form that can be compared across tools.',
				needs: 'tex'
			},
			{
				id: 'refuse',
				signature: 'result.diagnostics',
				what: 'A refusal names the exact characters. Here one resistor became an unsupported part.',
				needs: 'tex'
			}
		]
	},
	{
		slug: 'mcp',
		subject: 'MCP server for circuit diagrams',
		name: '@schemd/mcp',
		registry: 'npm',
		task: 'Let an AI agent check circuits',
		lead: 'Gives an AI client the compiler as ten tools, so it can check a circuit before it answers. The calls beside this text are answered in your browser.',
		reads: 'Tool calls from an AI client',
		writes: 'JSON answers and SVG',
		live: "The server's own code answers the calls in this page. No AI model is involved.",
		limits: 'Connecting a client happens outside this page and is only described here.',
		examples: ['divider', 'sallen-key', 'ghz'],
		functions: [
			tool('schemd_compile', 'Compile source to SVG, with layout if asked.'),
			tool(
				'schemd_diagnose',
				'List mistakes and label collisions. Sent here with one letter missing.'
			),
			tool('schemd_inspect', 'Netlist, wiring rules, routes and positions in one call.'),
			tool('schemd_describe', 'Say in words what the circuit contains.'),
			tool('schemd_layout', 'Give every part a position.'),
			tool('schemd_from_json', 'Compile the JSON form.'),
			tool(
				'schemd_patch',
				'Change parts and wires without resending everything. Every edit is checked before the first one is made.'
			),
			tool('schemd_snapshot', 'A stable text form for comparing versions.'),
			tool('schemd_decompile', 'Recover the circuit from a published SVG.'),
			tool('schemd_schema', 'Read one part: its options and ports.')
		]
	},
	{
		slug: 'core-rs',
		subject: 'Rust circuit diagram compiler',
		name: 'schemd-core',
		registry: 'crates.io',
		task: 'Compile from Rust',
		lead: 'The same compiler in Rust, with no dependencies and no unsafe code. Its SVG is compared byte for byte with the one @schemd/core writes.',
		reads: 'schemd text',
		writes: 'SVG, JSON and a text snapshot',
		live: 'The published WebAssembly build runs in this page.',
		limits:
			'The command line, Typst and mdBook tools are separate programs. They are described here, not run.',
		examples: ['divider', 'sallen-key', 'ladder', 'ghz', 'adder'],
		functions: [
			{
				id: 'compile',
				signature: 'Compiler::default().compile(source)',
				what: 'Compiles this circuit with the Rust build and compares its SVG with the TypeScript one.'
			},
			{
				id: 'builder',
				signature: 'SchematicBuilder::new()',
				what: 'Build the circuit in Rust, with no text to parse. This is the same circuit written that way.'
			},
			{
				id: 'snapshot',
				signature: 'doc.snapshot()',
				what: 'A stable text form, the same one the TypeScript package writes.'
			}
		],
		commands: [
			'cargo install schemd-core --features cli',
			'schemd --check --warn-overlaps circuit.schemd',
			'schemd --emit json circuit.schemd'
		]
	},
	{
		slug: 'spice',
		subject: 'SPICE netlist import and export',
		name: 'schemd-spice',
		registry: 'crates.io',
		task: 'Export a SPICE netlist',
		lead: 'Exports a drawing as a SPICE netlist you can simulate, and draws a netlist you already have.',
		reads: 'SPICE netlists and schemd text',
		writes: 'SPICE netlists for ngspice and LTspice, and schemd text',
		live: 'The crate runs in this page as WebAssembly. No simulator does.',
		limits:
			'A netlist has no positions, colours, ports or junction dots. An op amp becomes the generic model SCHEMD_OPAMP. Quantum, logic and UML parts are refused.',
		examples: ['ladder', 'divider', 'sallen-key', 'rc', 'rl'],
		functions: [
			{
				id: 'export',
				signature: 'export_source(source, &options)',
				what: 'Ground becomes node 0 and labels such as 4k7 become values. Strict mode refuses a part with no value, or with a unit that does not fit it.'
			},
			{
				id: 'ltspice',
				signature: 'SpiceDialect::LtSpice',
				what: 'The same export for LTspice.'
			},
			{
				id: 'nodes',
				signature: 'out.node_map',
				what: 'Which pins each SPICE node stands for. SPICE ignores case, so a net named mid beside MID becomes mid_2.'
			},
			{
				id: 'import',
				signature: 'import_spice(deck, &options)',
				what: 'Draws the netlist, compiles it, and confirms that the pins are still connected the same way. Its warnings name what a drawing cannot hold, such as the frequency of a SIN source.'
			}
		],
		commands: [
			'cargo install schemd-spice --features cli',
			'schemd-spice export circuit.schemd --strict -o circuit.cir',
			'schemd-spice import circuit.cir --strict -o circuit.schemd'
		]
	},
	{
		slug: 'kicad',
		subject: 'KiCad schematic import and netlist export',
		name: 'schemd-kicad',
		registry: 'crates.io',
		task: 'Read or write KiCad files',
		lead: 'Reads a KiCad 6 to 9 schematic and writes a KiCad netlist, so a board and its documentation can share one circuit.',
		reads: 'KiCad schematics (.kicad_sch, versions 6 to 9)',
		writes: 'KiCad netlists (.net) and schemd text',
		live: 'The crate runs in this page as WebAssembly. KiCad does not.',
		limits:
			'It does not write schematics. Strict mode refuses sub-sheets and symbols it has no part for.',
		examples: ['board'],
		functions: [
			{
				id: 'import',
				signature: 'import_kicad_sch(sheet, &options)',
				what: 'Keeps the positions from the sheet, scaled, and checks the connections against it.',
				needs: 'kicad'
			},
			{
				id: 'arrange',
				signature: 'LayoutMode::Auto',
				what: 'Ignores the sheet positions and lets schemd place the parts.',
				needs: 'kicad'
			},
			{
				id: 'netlist',
				signature: 'export_kicad_netlist(source)',
				what: 'A .net file for a PCB or for inspection.'
			}
		],
		commands: [
			'cargo install schemd-kicad --features cli',
			'schemd-kicad import board.kicad_sch -o board.schemd',
			'schemd-kicad export-netlist circuit.schemd -o circuit.net'
		],
		notes: [
			'Common symbols from Device, power, Transistor, Amplifier_Operational, Switch and Simulation_SPICE become schemd parts.',
			'Any other chip becomes an ic with its pins on the sides.',
			'Two wires that cross without a junction stay separate.',
			'Strict mode refuses sub-sheets and symbols it has no part for.'
		]
	}
];

export const packageEntry = (slug: string | null | undefined): PackageEntry | undefined =>
	PACKAGES.find((entry) => entry.slug === slug);

export interface FormatRow {
	readonly name: string;
	readonly slug: string;
	readonly reads: readonly string[];
	readonly writes: readonly string[];
}

/** Which package reads and writes each format. An empty list means none does. */
export const FORMATS: readonly FormatRow[] = [
	{
		name: 'schemd',
		slug: 'core',
		reads: ['@schemd/core', 'schemd-core'],
		writes: ['@schemd/core']
	},
	{ name: 'CircuiTikZ', slug: 'circuitikz', reads: ['@schemd/circuitikz'], writes: [] },
	{ name: 'JSON', slug: 'json', reads: ['@schemd/json'], writes: ['@schemd/json'] },
	{ name: 'SPICE netlist', slug: 'spice', reads: ['schemd-spice'], writes: ['schemd-spice'] },
	{ name: 'KiCad schematic', slug: 'kicad', reads: ['schemd-kicad'], writes: [] },
	{ name: 'KiCad netlist', slug: 'kicad', reads: [], writes: ['schemd-kicad'] },
	{ name: 'SVG', slug: 'core', reads: ['@schemd/core'], writes: ['@schemd/core', 'schemd-core'] },
	{ name: 'Description', slug: 'core', reads: [], writes: ['@schemd/core'] }
];
