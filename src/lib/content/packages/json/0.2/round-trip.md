<!-- schemd-doc: id=round-trip; label=From schemd to JSON and back; title=Convert schemd to JSON and back; summary=What schemdToJson keeps, which details of the source it cannot keep, and how to confirm that both forms draw the same circuit.; category=Guides; order=40 -->

`schemdToJson` reads schemd source and returns the same circuit as a document. Another program can then change a value or list the parts without a parser of its own. `jsonToSchemd` writes the result back as source.

<!-- schemd-section: id=convert; title=Convert in both directions -->

```ts
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const source = `// Feedback network
resistor:RF "47 k\\Omega" at (120, 100) #amber
resistor:RG "10 k\\Omega" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho net=FB]`;

const document = schemdToJson(source, { title: 'Feedback network', bounds: 'auto' });
console.log(JSON.stringify(document.components[1]));

const back = jsonToSchemd(document);
if (back.ok) process.stdout.write(back.source);
```

<!-- schemd-output -->

```text
{"kind":"resistor","id":"RG","label":"10 k\\Omega","at":{"x":332,"y":100},"color":"#amber"}
resistor:RF "47 k\Omega" at (120, 100) #amber
resistor:RG "10 k\Omega" at (332, 100) #amber

RF.out -> RG.in #cyan [ortho net=FB]
```

Unlike the other functions, `schemdToJson` throws. It needs source that compiles, and a mistake in it raises the compiler's `SchematicSyntaxError` with a line number.

<!-- /schemd-section -->

<!-- schemd-section: id=lost; title=What is not kept -->

The document describes the circuit after the compiler has read it. As the example shows, the comment is missing and `right-of RF by 120` has become a pair of coordinates. These details of the source are lost:

- Comments, blank lines and spacing.
- Relative positions and parts with no position. Both are returned as `at`.
- Subcircuit definitions. Each instance is returned as its separate parts, with names such as `U1_RT`.
- An option that has its default value, and the order in which options were written.
- The difference between a `net` that was written and one that follows from the wires. Only written names are returned.

Everything that affects the drawing remains: labels, colours, options, wire styles, net names, bus widths and the settings of the fence. Keep the original file if people edit it by hand, and treat the JSON as something made from it.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Sheets with IEC symbols -->

On a sheet with `standard: 'iec'`, a single part may still ask for its IEEE symbol. That choice is kept in `options`, so the part looks the same after a round trip.

```ts
import { schemdToJson } from '@schemd/json';

const { fence, components } = schemdToJson(
	`resistor:R1 "1 k" at (100, 100) #amber
resistor:R2 "1 k" at (260, 100) #amber [standard=ieee]`,
	{ title: 'Two symbols', bounds: 'auto', standard: 'iec' }
);
console.log(
	fence?.standard,
	components.map(({ id, options }) => [id, options])
);
```

<!-- schemd-output -->

```text
iec [ [ 'R1', undefined ], [ 'R2', { standard: 'ieee' } ] ]
```

With a core older than 1.7.0 the call throws, because that release would drop the choice.

<!-- /schemd-section -->

<!-- schemd-section: id=confirm; title=Confirm that nothing changed -->

Compare the drawings and leave the text aside, since the source is expected to differ. A snapshot from `@schemd/core` lists every position and route as text, without colours or markup.

```ts
import { parseSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const fence = { title: 'Feedback network', bounds: 'auto' } as const;
const source = `resistor:RF "47 k" at (120, 100) #amber
resistor:RG "10 k" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho]`;

const back = jsonToSchemd(schemdToJson(source, fence));
if (!back.ok) throw new Error(back.issues[0]!.message);

const snapshot = (text: string) => snapshotSchematic(parseSchematic(text, fence), fence);
console.log(snapshot(back.source) === snapshot(source));
```

<!-- schemd-output -->

```text
true
```

<!-- /schemd-section -->
