import { packageEntry } from '#lib/packages/catalog.ts';

export const recipes = [
	{
		slug: 'typescript-circuit-diagrams',
		pkg: 'core',
		example: 'divider',
		topic: 'overview',
		title: 'Draw a circuit diagram with TypeScript',
		intro:
			'Compile a voltage divider to SVG with @schemd/core and Node.js 24 or later. Save both files in the same directory.',
		check:
			'Open diagram.svg and trace the output to the junction between R1 and R2. Changing a resistor redraws its label. Recalculate the output voltage separately.'
	},
	{
		slug: 'rust-schematics',
		pkg: 'core-rs',
		example: 'rc',
		topic: 'rust/latest/getting-started',
		title: 'Generate electrical schematics in Rust',
		intro:
			'Build a standalone SVG of an RC filter with schemd-core. Start a binary project with Rust 1.85 or later, then save the files inside it.',
		check:
			'The compiler reads diagram.schemd at build time. Run Cargo again after editing the circuit. The light palette gives diagram.svg explicit colors for rasterizers.'
	},
	{
		slug: 'markdown-circuit-diagrams',
		pkg: 'core',
		example: 'adder',
		topic: 'markdown-adapters',
		title: 'Render circuit diagrams in Markdown',
		intro:
			'Publish a half adder in a README without a Markdown plugin. Generate the SVG alongside the Markdown file with Node.js 24 or later.',
		check:
			'Commit the SVG with the README so relative links work in a fresh checkout. The image description should explain what the two outputs mean.'
	},
	{
		slug: 'circuitikz-to-svg',
		pkg: 'circuitikz',
		example: 'bridge',
		topic: 'netlist',
		title: 'Convert CircuiTikZ to SVG',
		intro:
			'Convert a LaTeX bridge circuit with @schemd/circuitikz, then render the checked connections with @schemd/core in Node.js 24 or later.',
		check:
			'Check the 1 kΩ link between the two branches. Layout can change. Unsupported TeX stops conversion before an incomplete drawing is saved.'
	},
	{
		slug: 'spice-netlists',
		pkg: 'spice',
		example: 'divider',
		topic: 'spice/latest/getting-started',
		title: 'Generate a SPICE netlist from code',
		intro:
			'Export the voltage divider with the schemd-spice CLI in strict mode. Save the source and compare the resulting deck with the drawing.',
		check:
			'Ground is node 0. Check that both resistors share the output node, then add an operating point analysis in your simulator to check the 3 V output.'
	},
	{
		slug: 'quantum-circuits',
		pkg: 'json',
		example: 'ghz',
		topic: 'machine-interfaces',
		title: 'Draw a quantum circuit from JSON',
		intro:
			'Use @schemd/json to validate three qubits, a Hadamard gate and two controlled gates. Generate the GHZ circuit as SVG with Node.js 24 or later.',
		check:
			'Follow the middle wire through both controlled gates. The drawing shows gate order. Use a quantum simulator for measurement probabilities.'
	},
	{
		slug: 'circuit-diagrams-ci',
		pkg: 'core',
		example: 'rc',
		topic: 'diagnostics',
		title: 'Check circuit diagrams in CI',
		intro:
			'Fail a build when a schematic is invalid or its SVG is stale. Run the setup once with Node.js 24 or later and commit the input, script, SVG and npm manifests.',
		check:
			'Run these checks in a clean checkout. A compiler error stops the script. A changed SVG produces a Git diff for review.'
	},
	{
		slug: 'circuit-diagrams-web',
		pkg: 'core',
		example: 'divider',
		topic: 'framework-adapters',
		title: 'Use circuit SVGs in React, SvelteKit, Astro and Next.js',
		intro:
			'Build the diagram once with Node.js 24 or later. Serve the SVG as an image so the compiler stays out of the browser bundle.',
		check:
			'Copy diagram.svg to static/ for SvelteKit or public/ for Vite React, Astro and Next.js. Use the image tag inside your component. Adjust the URL if the app runs under a subpath.'
	}
] as const;

export function guideLinks(pkg?: string) {
	return recipes
		.filter((r) => !pkg || r.pkg === pkg)
		.map(({ slug, title, pkg }) => ({ slug, title, name: packageEntry(pkg)!.name }));
}
