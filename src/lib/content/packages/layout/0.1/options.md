<!-- schemd-doc: id=options; label=Options and result; title=Layout options and result; summary=Every option of layoutSchematic with its default, the fields of a good and a failed result, and the limits to know about.; category=Guides; order=30 -->

`layoutSchematic(source, options)` takes the text and one object. All the options have defaults, and most sheets need only `fence`.

<!-- schemd-section: id=options; title=Options -->

| Option           | Default                 | Meaning                                                         |
| ---------------- | ----------------------- | --------------------------------------------------------------- |
| `fence`          | `Schematic`, `auto`     | Title, bounds, labels, standard and limits, as for the compiler |
| `origin`         | `{ x: 100, y: 120 }`    | Where the first column and row begin                            |
| `columnGap`      | `80`                    | Clear space between two columns                                 |
| `rowGap`         | `70`                    | Clear space between two rows                                    |
| `groupGap`       | `110`                   | Space between circuits that share no wire                       |
| `snap`           | `10`                    | Coordinates are multiples of this number                        |
| `crossingSweeps` | `4`                     | How often the rows are reordered to reduce crossings            |
| `autoOrient`     | `true`                  | Turn passive parts wired to ground                              |
| `resolveLabels`  | `true`                  | Move a covered label to a free side                             |
| `relaxScales`    | `[1, 1.35, 1.75, 2.25]` | Gap multipliers to try, in order                                |

Pass the same `fence` that you compile with. The size of a label depends on `labels`, and that of some symbols on `standard`, so a different fence can give a sheet that no longer fits.

Values are not checked. With a negative gap, for example, the parts overlap and the result fails.

<!-- /schemd-section -->

<!-- schemd-section: id=spacing; title=Change the spacing -->

The gaps are measured between the edges of the parts with their labels. A wider `columnGap` leaves room for net names on the wires.

```ts
import { layoutSchematic } from '@schemd/layout';

const source = `port:IN "In" #blue
resistor:R1 "1 k" #amber
port:OUT "Out" #emerald
IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho]`;

for (const columnGap of [40, 80, 160]) {
	const result = layoutSchematic(source, { columnGap });
	if (result.ok)
		console.log(
			columnGap,
			result.sheet.width,
			result.placements.map(({ x }) => x)
		);
}
```

<!-- schemd-output -->

```text
40 400 [ 150, 280, 410 ]
80 480 [ 150, 320, 490 ]
160 640 [ 150, 400, 650 ]
```

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Read the result -->

Test `ok` first. A good result has these fields:

| Field              | Contents                                                             |
| ------------------ | -------------------------------------------------------------------- |
| `source`, `fence`  | What to pass to `compileSchematic`                                   |
| `placements`       | `id`, `x`, `y`, `layer`, `row`, `role` and, if turned, `orientation` |
| `relaxationStep`   | Index of the gap multiplier that worked                              |
| `labelAdjustments` | Labels that were moved, with their new side                          |
| `labelOverlaps`    | Labels that are still covered                                        |
| `sheet`            | Position and size of the drawing                                     |
| `netlist`, `rules` | The nets and the design-rule findings                                |
| `routing`          | The compiler's report on the wires                                   |

`labelOverlaps` is the one to check, since a sheet with a covered label is still a good result. Move such a label with `label-pos`, or shorten it.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=When it fails -->

A failed result has `diagnostics`, each with a line and a message from the compiler. If the text itself is wrong, `source` is your own text and nothing was placed. When no multiplier gave a sheet that fits, `source` and `placements` hold the last attempt, which you can draw to see where the space is missing.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`resistor:R1 #amber
resistor:R2 #amber
R1.gate -> R2.in #amber [ortho]`);

if (!result.ok)
	for (const { line, subcode, message, hint } of result.diagnostics)
		console.log(line, subcode, message, hint);
```

<!-- schemd-output -->

```text
3 invalid-port Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

One case throws an error in version 0.1. If parts that already have coordinates overlap each other or a subcircuit instance, a `SchematicSyntaxError` is raised before the layout begins. Remove the old coordinates first, or catch the error.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limits on input -->

The compiler's limits apply, and `fence.limits` lowers them. Set them when the source comes from outside your program. Large circuits take longer because each attempt compiles the whole sheet, so run the layout in a worker if a page must stay responsive.

<!-- /schemd-section -->
