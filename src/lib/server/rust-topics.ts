/** The Rust guides: address, title, opening paragraph and what follows the example. */
export const RUST_GUIDES = [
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
	],
	[
		'kicad',
		'KiCad schematics',
		'The schemd-kicad crate reads a schematic saved by KiCad 6, 7, 8 or 9 and writes a KiCad netlist. Each part keeps its position on the sheet unless you ask for a new arrangement. The crate then compiles its own result and compares the connections with those in the schematic.',
		'Resistors, transistors, op amps and other common symbols become schemd parts, while any other chip becomes an ic with its pins on the sides. Set strict to true in ImportOptions to refuse sub-sheets and unknown symbols. The crate does not write .kicad_sch files.'
	],
	[
		'spice',
		'SPICE netlists',
		'The schemd-spice crate exports a drawing as a netlist for ngspice or LTspice. Ground becomes node 0, and a label such as 4k7 becomes a value. It also reads a netlist you already have and writes the circuit as schemd text.',
		'With strict set to true, a part with no value stops the export and the error gives its line. A netlist holds no positions, so the compiler places the parts when it draws the text. Simulation needs ngspice or LTspice, since the crate only writes the file.'
	]
] as const;
