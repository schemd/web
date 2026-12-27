<!-- schemd-doc: id=getting-started; label=First drawing from JSON; title=Draw a circuit from JSON; summary=Install @schemd/json, describe a filter as a JSON object and compile it to SVG in one call.; category=Guides; order=10 -->

A program that builds circuits already has the parts in memory, and a language model with structured output returns JSON. In both cases an object is easier to produce than schemd text. `@schemd/json` takes that object, checks it, writes the schemd source and compiles the drawing.

<!-- schemd-section: id=install; title=Install the package -->

The package has no dependencies of its own. It uses the copy of `@schemd/core` in your project, so install both. Node.js 24 or later is required.

```sh
npm install @schemd/json @schemd/core
```

Any core release from 1.6.0 up to, but excluding, 2.0.0 is accepted. Use 1.7.0 or later if a sheet needs IEC symbols, because the `standard` field depends on it. Use 1.10.0 or later for `annotations`, which mark voltages and currents.

<!-- /schemd-section -->

<!-- schemd-section: id=compile; title=Compile the object -->

A document needs only `components`. Most also have `connections`, whose ends are written `ID.port`, and a `fence` that names the drawing. Save the program below as `filter.mts` and run it with `node filter.mts`.

```ts
import { compileSchemdJson, type SchemdJsonDocument } from '@schemd/json';
import { writeFileSync } from 'node:fs';

const filter: SchemdJsonDocument = {
	fence: { title: 'RC low-pass filter', bounds: 'auto' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{ kind: 'resistor', id: 'R1', label: '1 k\\Omega', at: { x: 240, y: 100 }, color: '#amber' },
		{ kind: 'port', id: 'OUT', label: 'Output', at: { x: 480, y: 100 }, color: '#emerald' },
		{
			kind: 'capacitor',
			id: 'C1',
			label: '100 nF',
			at: { x: 360, y: 200 },
			color: '#cyan',
			options: { orientation: 'down', 'label-pos': 'left' }
		},
		{ kind: 'ground', id: 'G1', at: { x: 360, y: 320 }, options: { 'label-pos': 'bottom' } }
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue', curve: 'ortho' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'R1.out', to: 'C1.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'C1.out', to: 'G1.in', curve: 'ortho' }
	]
};

const result = compileSchemdJson(filter);
if (!result.ok) {
	for (const { path, message } of result.issues) console.error(path, message);
	for (const { line, message } of result.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', result.svg);
process.stdout.write(result.source);
```

It writes `filter.svg` and prints the source the drawing came from:

<!-- schemd-output -->

```schemd bounds="auto" title="RC low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
port:OUT "Output" at (480, 100) #emerald
capacitor:C1 "100 nF" at (360, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (360, 320) #slate [label-pos=bottom]

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho net=VOUT]
R1.out -> C1.in #emerald [ortho net=VOUT]
C1.out -> G1.in #slate [ortho]
```

The ground has no colour in the object, so it received `#slate`, the default. Pass `defaultColor` to choose another one.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Two kinds of failure -->

`compileSchemdJson` does not throw when the document is wrong. It returns `ok: false`, and the reason is in one of two lists:

- `issues` has the faults in the JSON itself, such as an unknown property or a colour that cannot be read. Each one has a JSON Pointer to the field.
- `diagnostics` has the faults the compiler finds afterwards, such as a port the part does not have or two parts on top of each other. These carry a line and a column in the generated source, which is returned with them.

Only one list has entries at a time, because a document with issues is never compiled. [Validation](/docs/json/latest/validation) explains how to use both.

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=What a good result holds -->

Besides `svg` and `source`, the result carries what the compiler measured. `netlist` lists the nets, `rules` the design-rule findings and `labelOverlaps` the labels that sit on a wire or on another part. Check the last two before you publish a generated drawing, since neither of them stops the compilation.

Coordinates may also be left out. The compiler then places the parts itself, which is enough for a short chain. For a circuit with branches, pass `source` to [`@schemd/layout`](/docs/layout/latest/getting-started) and compile what it returns.

<!-- /schemd-section -->
