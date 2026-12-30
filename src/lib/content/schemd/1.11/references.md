<!-- schemd-doc: id=references; label=Voltages and currents; title=Mark voltages and currents on a drawing; summary=Add voltage polarity and current direction to a schematic, choose where each mark goes, and read what the compiler rejects.; category=Author diagrams; order=24 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

An analysis starts with chosen directions: this voltage is positive here, that current flows this way. Since 1.10 both choices can be written in the source as references. A reference is a mark on the drawing. It changes neither the netlist nor the routes.

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

Each reference takes one line, beside the parts and the connections. The label and the colour may be left out, and so may the options. A reference with no label shows only its arrow or its signs, and the default colour is `#slate`.

<!-- schemd-section: id=voltage; eyebrow=01 / Voltage; title=Give a voltage its positive end; example-title=Divider with its voltages and current; example-summary=The arrow of each voltage points at its positive terminal, and the current points along the wire. -->

`voltage across A.port -> B.port` states that the first terminal is the positive one. The mark therefore stands for V(A) − V(B). By default it is an arrow whose head is at the positive terminal, and `style=signs` draws a plus and a minus in its place.

```schemd bounds="auto" title="Divider with its voltages and current"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "2.2 k\Omega" at (290, 90) #amber
resistor:R2 "1 k\Omega" at (480, 200) #amber [orientation=down label-pos=left]
ground:G1 at (290, 350) #slate [labels=none]

V1.positive -> R1.in #purple [ortho]
R1.out -> R2.in #cyan [ortho]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]

voltage "V_1" across R1.in -> R1.out
voltage "V_2" across R2.in -> R2.out
current "I" along V1.positive -> R1.in
```

The two terminals may belong to one part or to two different parts, and no wire has to join them. They only have to be at different points of the sheet.

A reference records a convention. It does not say which way a source is built. In the figure below, the plus of `V_A` is at the negative pole of the battery, so a measurement of `V_A` gives −1.5 V. The battery and its wires stay as they were.

```schemd bounds="auto" title="Two conventions on one loop"
source:VB "1.5 V" at (120, 200) #blue [type=battery orientation=up label-pos=left]
load:LP "lamp" at (420, 200) #emerald [type=lamp orientation=down label-pos=right]

VB.positive -> LP.in #purple [ortho]
LP.out -> VB.negative #slate [ortho]

voltage "V_A" across VB.negative -> VB.positive #rose [side=right style=signs]
voltage "V_B" across LP.in -> LP.out #blue [side=left style=signs]
current "I_A" along LP.in -> VB.positive #rose
```

<!-- /schemd-section -->

<!-- schemd-section: id=current; eyebrow=02 / Current; title=Point a current along a wire or through a part; example-title=Currents at a node; example-summary=Three currents follow wires, and the fourth goes through a resistor. -->

`current along A.port -> B.port` points from the first terminal to the second. Its path must exist in the circuit, so the two terminals are either on one part or joined by one connection. That connection can be declared in the opposite order.

```schemd bounds="auto" title="Currents at a node"
port:IN at (90, 160) #blue
junction:N1 at (330, 160) #cyan [labels=none]
resistor:RA "470 \Omega" at (560, 160) #amber
resistor:RB "1 k\Omega" at (330, 310) #amber [orientation=down label-pos=right]
port:OUT at (760, 160) #emerald
ground:G2 at (330, 440) #slate [labels=none]

IN.out -> N1.node #purple [ortho]
N1.node -> RA.in #cyan [ortho]
N1.node -> RB.in #cyan [ortho]
RA.out -> OUT.in #emerald [ortho]
RB.out -> G2.in #slate [ortho]

current "I_1" along IN.out -> N1.node
current "I_2" along N1.node -> RA.in
current "I_3" along N1.node -> RB.in [side=left]
current "I_4" along RA.in -> RA.out [side=top pos=after]
```

At `N1`, Kirchhoff's current law gives

$$
I_1 = I_2 + I_3
$$

and the drawing now shows the signs that the equation assumes. If the solution returns a negative value, the real current flows against the arrow.

Two terminals joined by two connections leave the path in doubt, and the compiler reports it. Keep one connection between them, or point the current through a part.

<!-- /schemd-section -->

<!-- schemd-section: id=position; eyebrow=03 / Position; title=Choose where the mark goes; example-title=Inverting amplifier with its input current; example-summary=One current flows through both resistors, because almost none enters the amplifier. -->

| Option  | Belongs to | Values                                     | Default |
| ------- | ---------- | ------------------------------------------ | ------- |
| `side`  | both       | `auto`, `top`, `bottom`, `left` or `right` | `auto`  |
| `style` | `voltage`  | `arrow` or `signs`                         | `arrow` |
| `pos`   | `current`  | `before`, `mid` or `after`                 | `mid`   |

`side` refers to the sheet, whatever the orientation of the part. A mark along a horizontal path takes `top` or `bottom`, while one along a vertical path takes `left` or `right`. `pos` moves a current to a quarter, a half or three quarters of its path.

```schemd bounds="auto" title="Inverting amplifier with its input current"
port:VI "V_{in}" at (80, 180) #blue
resistor:R1 "10 k\Omega" at (240, 180) #amber
junction:NX at (380, 180) #cyan [labels=none]
resistor:RF "100 k\Omega" at (560, 60) #amber
amplifier:U1 at (560, 200) #purple [type=opamp labels=none]
junction:NO at (720, 200) #purple [labels=none]
port:VO "V_{out}" at (860, 200) #emerald
ground:G3 at (440, 330) #slate [labels=none]

VI.out -> R1.in #rose [ortho]
R1.out -> NX.node #amber [ortho]
NX.node -> U1.negative #cyan [ortho]
NX.node -> RF.in #cyan [ortho]
RF.out -> NO.node #purple [ortho]
U1.out -> NO.node #purple [ortho]
NO.node -> VO.in #emerald [ortho]
U1.positive -> G3.in #slate [ortho]

current "I" along R1.in -> R1.out [side=bottom]
current "I" along RF.in -> RF.out [side=bottom]
voltage "V_{RF}" across RF.in -> RF.out [side=top]
```

With `side=auto` the compiler looks for a place that covers no part, wire or text. It moves away from the path in steps of 15 units, up to 90, and tries both sides at each step. When every place covers something, it uses the one that covers least. References never overlap each other.

[`checkLabelOverlaps`](/docs/1.11/diagnostics#structured) lists what a mark still covers, with the role `annotation`. A longer wire or a different `side` usually solves it. On a sheet of fixed size a mark can also reach the edge, which is an error. `bounds="auto"` makes room for it.

<!-- /schemd-section -->

<!-- schemd-section: id=blocks; eyebrow=04 / Blocks; title=Write references inside a sub-circuit; example-title=Two sense resistors from one block; example-summary=Each instance gives its own number to the current and the voltage. -->

A [sub-circuit](/docs/1.11/subcircuits) can contain references, and each instance draws its own copy. Parameters work in their labels.

```schemd bounds="auto" title="Two sense resistors from one block"
subcircuit sense [n value="0.1 \Omega"] {
  resistor:RS "{{value}}" at (0, 0) #amber
  current "I_{{n}}" along RS.in -> RS.out [side=top]
  voltage "V_{{n}}" across RS.in -> RS.out [side=bottom style=signs]
  expose in = RS.in
  expose out = RS.out
}

port:P1 at (80, 110) #blue
port:P2 at (80, 300) #blue
sense:S1 at (260, 110) [n=1]
sense:S2 at (260, 300) [n=2 value="0.05 \Omega"]
port:Q1 at (440, 110) #emerald
port:Q2 at (440, 300) #emerald

P1.out -> S1.in #purple [ortho]
P2.out -> S2.in #purple [ortho]
S1.out -> Q1.in #emerald [ortho]
S2.out -> Q2.in #emerald [ortho]
```

Outside the block, a reference can use an exposed terminal such as `S1.in`. The compiler resolves it to the part within.

<!-- /schemd-section -->

<!-- schemd-section: id=tools; eyebrow=05 / Tools; title=Read and edit references from code -->

The compiled document lists the references in source order, and the source map gives the line of each one. Both arrays are absent when the source has no reference.

```ts
import { compileSchematic } from '@schemd/core';

const { document, sourceMap } = compileSchematic(source, fence);
document.annotations?.[0];
// { quantity: 'voltage', label: 'V_1', from: { componentId: 'R1', port: 'in' }, … }
sourceMap.annotations?.[0];
```

- [`formatSchematicDocument`](/docs/1.11/machine-interfaces) writes them after the connections, and [`parseSchematicSvg`](/docs/1.11/reading-back) recovers them from a drawing made in `full` mode.
- When `patchSchematicSource` removes a connection, it also removes the currents that follow that connection.
- `limits.maxAnnotations` sets how many references a document may hold. The default is 512, counted after sub-circuits are expanded.
- [`@schemd/json`](/docs/json/latest/document-format#annotations) 0.2.0 and later has a matching `annotations` array.

<!-- /schemd-section -->

<!-- schemd-section: id=errors; eyebrow=06 / Errors; title=What the compiler rejects -->

| Sub-code                   | Meaning                                                              | Correction                                        |
| -------------------------- | -------------------------------------------------------------------- | ------------------------------------------------- |
| `self-annotation`          | Both ends are the same terminal                                      | Name two terminals                                |
| `missing-current-branch`   | No connection joins the two ends of a current                        | Follow one wire at a time, or cross a single part |
| `ambiguous-current-branch` | Several connections join them                                        | Keep one of the connections                       |
| `competing-annotation`     | Two references of the same kind ask for the same place on one path   | Change `side` or `pos`, or remove one             |
| `annotation-limit`         | The document has more references than `limits.maxAnnotations` allows | Remove some, or raise the limit                   |

A `side` that lies along the path is a `geometry` error, and its message names the two sides that fit.

<!-- /schemd-section -->
