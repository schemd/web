<!-- schemd-doc: id=getting-started; label=First layout; title=Place the parts of a circuit; summary=Install @schemd/layout, give it a circuit without coordinates and compile the source it returns.; category=Guides; order=10 -->

`@schemd/layout` chooses a position for every part and writes it into the source as `at (x, y)`. The result is ordinary schemd text. You can read it, change a coordinate by hand and commit it with the rest of your files.

<!-- schemd-section: id=install; title=Install the package -->

The package works on the copy of `@schemd/core` in your project, from version 1.6.0 up to, but excluding, 2.0.0. It has no other dependency and needs Node.js 24 or later. It also runs in a browser.

```sh
npm install @schemd/layout @schemd/core
```

<!-- /schemd-section -->

<!-- schemd-section: id=place; title=Lay out a circuit -->

Write the parts and wires and leave the coordinates out. Use `[ortho]` on the wires, so that each one can be routed around the parts. Save this program as `place.mts` and run it with `node place.mts`.

```ts
import { compileSchematic } from '@schemd/core';
import { layoutSchematic } from '@schemd/layout';
import { writeFileSync } from 'node:fs';

const source = `source:VIN "5 V" #blue [type=voltage-dc]
resistor:R1 "1 k\\Omega" #amber
capacitor:C1 "100 nF" #cyan
load:RL "Load" #emerald
ground:GND #slate

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]`;

const placed = layoutSchematic(source, { fence: { bounds: 'auto', title: 'Filter with a load' } });
if (!placed.ok) {
	for (const { line, message } of placed.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', compileSchematic(placed.source, placed.fence).svg);
console.log(placed.source);
```

It writes the drawing to `filter.svg` and prints the new source:

<!-- schemd-output -->

```schemd bounds="auto" title="Filter with a load"
source:VIN "5 V" at (150, 180) #blue [type=voltage-dc]
resistor:R1 "1 k\Omega" at (320, 180) #amber
capacitor:C1 "100 nF" at (320, 370) #cyan [orientation=down label-pos=left]
load:RL "Load" at (490, 180) #emerald
ground:GND at (320, 570) #slate [label-pos=bottom]

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Three things changed. Each part has a coordinate, the capacitor points down to the ground, and two labels were moved to a side where nothing covers them.

<!-- /schemd-section -->

<!-- schemd-section: id=keep; title=Keep the result -->

The same source and options always give the same coordinates. For a diagram that people will edit, lay it out once and save the result in place of the original. A tool that generates a new circuit each time can call `layoutSchematic` just before it compiles.

Running it again on a placed sheet replaces every coordinate, including those you changed by hand. Hence move parts by hand only after the last run.

<!-- /schemd-section -->

<!-- schemd-section: id=when; title=When you need it -->

The compiler also places parts that have no coordinates, in a simpler way that suits a short chain. Use this package when a circuit has branches, feedback or a ground shared by several parts. [`@schemd/json`](/docs/json/latest/getting-started) and netlist imports often produce such circuits.

[How positions are chosen](/docs/layout/latest/placement) explains the rules, and [Options and result](/docs/layout/latest/options) lists every setting.

<!-- /schemd-section -->
