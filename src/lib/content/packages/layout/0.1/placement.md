<!-- schemd-doc: id=placement; label=How positions are chosen; title=How the layout chooses positions; summary=The rules for columns, rails, rows and part direction, what is kept from your source, and what happens when a sheet is too crowded.; category=Guides; order=20 -->

The layout follows fixed rules and uses no random numbers. Knowing them helps when a part lands in a place you did not expect, because the order and direction of your declarations are the main things it reads.

<!-- schemd-section: id=columns; title=Columns follow the signal -->

Each wire is read from its first end to its second. A part goes one column to the right of the part that feeds it, and the longest path decides when there are several. Write `VIN.positive -> R1.in` and the source stands to the left of the resistor. Reverse the wire and the order is reversed too.

A loop has no beginning, so one of its wires is ignored for this purpose. It is still drawn. Sources, clocks and logic inputs that nothing feeds are kept on the left, while loads and meters go to the right.

<!-- /schemd-section -->

<!-- schemd-section: id=rails; title=Supplies above and grounds below -->

`power` parts are placed above the circuit and `ground` parts below it. They take no column of their own. A supply with `[type=vss]` or `[type=negative]` goes below with the grounds.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`power:VCC "5 V" #rose
resistor:R1 "330 \\Omega" #amber
diode:D1 "LED" #emerald [type=led]
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> GND.in #slate [ortho]`);

if (result.ok) {
	for (const { id, role, x, y } of result.placements) console.log(id, role, x, y);
}
```

<!-- schemd-output -->

```text
R1 main 150 310
D1 main 150 490
VCC power 150 160
GND ground 150 690
```

The `role` in each placement is `main`, `power` or `ground`.

<!-- /schemd-section -->

<!-- schemd-section: id=rows; title=Rows and separate circuits -->

Within a column, parts are ordered to reduce the number of crossing wires. The columns are swept from left to right and back, four times by default. When two orders are equally good, the part you declared first goes on top.

Circuits that share no wire are stacked one below another, in the order of the source. In a quantum circuit, the gates on one qubit stay on one horizontal track.

<!-- /schemd-section -->

<!-- schemd-section: id=direction; title=Parts that turn towards ground -->

A resistor, capacitor, inductor or diode wired directly to a ground is turned to point down. To keep a part in its own direction, write `orientation` in its options, for example `[orientation=right]`. An orientation in the source is never changed. Pass `autoOrient: false` to turn the rule off for the whole sheet.

<!-- /schemd-section -->

<!-- schemd-section: id=kept; title=What is kept -->

Only positions and two options are written. Comments, blank lines, labels, colours and every other option stay as they are, and so does the order of the lines.

| In the source                  | After the layout                                          |
| ------------------------------ | --------------------------------------------------------- |
| No position, or a relative one | `at (x, y)`                                               |
| `at (x, y)`                    | Replaced                                                  |
| `orientation`                  | Kept, or added as `down` for a part wired to ground       |
| `label-pos`                    | Changed when the label is covered and a clear side exists |
| Subcircuit definition          | Unchanged                                                 |
| Subcircuit instance            | Keeps its own position                                    |

Because an instance does not move, another part can be placed on top of it. Give the instance a position well away from the circuit, such as `at (100, 1200)`, or write its parts out.

<!-- /schemd-section -->

<!-- schemd-section: id=crowded; title=When the sheet is crowded -->

After the parts are placed, the compiler draws the sheet as a test. If a part overlaps another or a wire finds no way through, all gaps are widened and the sheet is tried again, at 1.35, 1.75 and 2.25 times the original gap. `relaxationStep` in the result tells which attempt worked, with `0` for the first.

Labels come last. When one lies on a wire, the compiler suggests a free side and the layout writes it as `label-pos`. The change is dropped if the sheet no longer compiles with it.

<!-- /schemd-section -->
