<!-- schemd-doc: id=diagnostics; label=Diagnostics; title=See every problem at once; summary=diagnoseSchematic reports every problem in a document in one call, each with its line, its column range, and a stable code.; category=Author diagrams; order=47 -->

<!-- schemd-section: id=all-at-once; eyebrow=01 / Report; title=Every problem, in source order; example-title=The corrected high-pass filter; example-summary=The document below, once both diagnostics are fixed. -->

`compileSchematic` stops at the first problem, because a compiler that has found one mistake cannot draw the document. An editor needs every mistake at once, each pointing at the exact characters to underline. `diagnoseSchematic` provides that.

```ts
import { diagnoseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="760x420" title="Filter"')!;
const diagnostics = diagnoseSchematic(source, fence);
// [{ code, message, line, column, endColumn, severity }, …]
```

It throws only for arguments that are not a document. For anything wrong inside the document it returns a list in source order, and an empty list means the document compiles. Given this source:

```text
source:VAC "V_{ac}" at (90, 170) #blue [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan [rating=50V]
resistor:R4 "10 k\Omega" below C9 by 80 #amber [orientation=down]
```

both problems come back together, each with the columns of the token at fault:

```text
2:37–55  option     Option rating is not supported.
3:32–34  placement  R4 is placed relative to C9, which the document never declares.
                    Declare C9 anywhere in the document, or place R4 with at (x, y).
```

Columns are one-based and `endColumn` is exclusive. Hence `line.slice(column - 1, endColumn - 1)` is exactly the offending text. On line 2 it is the declaration's tail, `#cyan [rating=50V]`, where the bad option sits, and on line 3 it is `C9`. Every message says how to fix what it reports, in addition to what is wrong.

```schemd bounds="760x600" title="The corrected high-pass filter"
source:VAC "V_{ac}" at (90, 170) #emerald [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan
resistor:R4 "10 k\Omega" below C4 by 80 #amber [orientation=down]
ground:G4 "0 V" below R4 by 20 aligned-x with R4 #slate

VAC.positive -> C4.in #purple [ortho]
C4.out -> R4.in #purple [ortho]
R4.out -> G4.in #slate [ortho]
VAC.negative -> G4.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=codes; eyebrow=02 / Codes; title=A stable code for every kind of problem; example-title=A sound document; example-summary=Declarations, references and topology all pass, so placement, geometry and routing run. -->

Each diagnostic carries a `code` that a host can switch on without parsing prose. `SCHEMATIC_DIAGNOSTIC_CODES` lists the codes in the order the compiler meets them:

| Code        | Raised by                                                                   |
| ----------- | --------------------------------------------------------------------------- |
| `syntax`    | a line that is not a declaration, a connection, or block syntax             |
| `option`    | an unknown, duplicated, or ill-typed option for the kind we named           |
| `limit`     | a document past one of its [resource budgets](/docs/1.12/limits)            |
| `reference` | a connection to a part or terminal that does not exist                      |
| `topology`  | conflicting nets at one terminal, or a bus width that does not match        |
| `placement` | a relation to nothing, a cycle, a negative distance, or too long a chain    |
| `geometry`  | a part outside the fence, bodies that overlap, or a fit that cannot be made |
| `routing`   | a wire the router could not place, with what to move                        |

Two rules keep the list honest. First, a declaration that fails does not cascade. Its ID is set aside, so a mistyped kind on one line does not reappear as an unknown part on every line that wires to it. Second, geometry and routing run only on a document whose declarations are sound. A drawing of a document with a broken declaration would show something the author never wrote.

References are treated differently. The name of a terminal depends on its part's kind and never on where the part sits. A broken relative placement therefore does not hide a mistyped terminal elsewhere, and every connection is still checked.

```schemd bounds="760x440" title="A sound document"
port:ACK2 at (100, 120) #emerald
xnor:G9 "XNOR" right-of ACK2 by 160 #purple [inputs=2]
port:SAME right-of G9 by 160 #emerald
clock:STB "CLK_EN" below G9 by 110 aligned-x with G9 #amber

ACK2.out -> G9.in1 #purple [ortho digital]
STB.out -> G9.in2 #cyan [ortho digital]
G9.out1 -> SAME.in #emerald [ortho digital]
```

<!-- /schemd-section -->

<!-- schemd-section: id=editors; eyebrow=03 / Editors; title=Underline it where it was typed; example-title=Live in the playground; example-summary=The playground underlines exactly these columns as you type. -->

A thrown error carries the same fields. `SchematicSyntaxError` has `line`, `column`, `endColumn` and `code`, so a host that compiles directly can underline the one problem it was given without calling the diagnostics API at all:

```ts
try {
	compileSchematic(source, fence);
} catch (error) {
	if (error instanceof SchematicSyntaxError) {
		underline(error.line, error.column, error.endColumn, error.message);
	}
}
```

A line rewritten by a [sub-circuit](/docs/1.12/subcircuits) parameter carries no column, since its columns would point at text the author never wrote. Its line still points at the declaration.

The [playground](/playground/1.3.0) does exactly this during typing. It underlines every reported range and lists the problems beside the source. Until the document is sound again, the last drawing that compiled stays on screen, dimmed.

```schemd bounds="760x340" title="Live in the playground"
port:AUD "A" at (100, 150) #rose
capacitor:CC9 "47 \mu F" right-of AUD by 150 #slate [type=polarized]
load:SPK "speaker" right-of CC9 by 150 #emerald [type=speaker]

AUD.out -> CC9.in #amber [ortho]
CC9.out -> SPK.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=structured; eyebrow=04 / Structured; title=Sub-codes, repair hints and label-overlap audits; example-title=Clear labels after audit; example-summary=Moving a shunt capacitor's value label to the right avoids crossing adjacent traces. -->

Since **1.6.0**, hosts that repair diagrams programmatically can import `@schemd/core/diagnostics` without adding a byte to the compile bundle. It classifies every diagnostic into one of 41 stable sub-codes (`SCHEMATIC_DIAGNOSTIC_SUBCODES`), extracts typed `data` (such as offending IDs, distances or `validPorts`), attaches a repair `hint`, and audits pure-geometry label collisions without rendering SVG:

```ts
import {
	auditSchematic,
	checkLabelOverlaps,
	diagnoseSchematicStructured
} from '@schemd/core/diagnostics';

const audit = auditSchematic(source, { bounds: 'auto', title: 'RC notch' });
if (!audit.ok) {
	// audit.diagnostics: [{ code, subcode, message, line, column, endColumn, data, hint }]
} else {
	// audit.labelOverlaps: [{ kind, subject, target, suggestedLabelPos }]
}
```

`checkLabelOverlaps` checks `label-label`, `label-component` and `label-wire` intersections against the same packed Arial metrics and routed trace geometry the renderer uses. When a non-UML label collides, `suggestedLabelPos` reports the first clear side (`top`, `bottom`, `left` or `right`) that avoids neighboring bodies and wires. Both `POST /api/verify` and the [inspector](/inspector/1.6.0) run these checks directly.

Release 1.10 added the five sub-codes for [voltage and current references](/docs/1.12/references#errors). `checkLabelOverlaps` reports a reference that covers something with the role `annotation`.

```schemd title="Clear labels after audit" labels="value"
port:IN6 "V_\text{in}" at (90, 140) #cyan [label-pos=left]
resistor:RA6 "8.2\,\text{k}\ohm" at (260, 140) #amber [label-pos=top]
junction:JN6 at (420, 140) #cyan [labels=none]
capacitor:CA6 "47\,\text{nF}" at (420, 280) #cyan [orientation=down label-pos=right]
port:OUT6 "V_\text{out}" at (590, 140) #emerald [label-pos=right]
ground:GN6 at (420, 410) #blue [labels=none]

IN6.out -> RA6.in #purple [ortho]
RA6.out -> JN6.node #purple [ortho]
JN6.node -> CA6.in #cyan [ortho]
JN6.node -> OUT6.in #emerald [ortho marker-end=arrow]
CA6.out -> GN6.in #slate [ortho]
```

<!-- /schemd-section -->
