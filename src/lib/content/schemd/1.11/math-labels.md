<!-- schemd-doc: id=math-labels; label=Math labels; title=Keep engineering labels crisp; summary=Control label visibility and placement, and render 96 built-in math commands with upright text and spacing without a browser text-measurement pass.; category=Author diagrams; order=30 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples demonstrate label typography and placement, not connectivity. -->

<!-- schemd-section: id=scripts; eyebrow=01 / Text; title=Compose scripts and symbols without baseline drift; example-title=Math that stays upright -->

schemd has no TeX runtime, and its labels still read like engineering notation. Grouped `_` and `^` scripts nest. In 1.5.0, the built-in symbol table grows from 23 to 96 commands: all 49 Greek commands (25 lowercase including `\varsigma` and 24 uppercase, skipping unassigned `U+03A2`, generated from Unicode code-point offsets) plus 35 additional engineering, physics, quantum and logic commands including `\varepsilon`, `\varphi`, `\ohm`, `\div`, `\mp`, `\circ`, `\degree`, `\leq`, `\geq`, `\ne`, `\approx`, `\propto`, `\equiv`, `\sim`, `\otimes`, `\dagger`, `\angle`, `\parallel`, `\perp`, `\partial`, `\nabla`, `\sum`, `\int`, `\prod`, `\neg`, `\land`, `\lor`, `\hbar`, `\ell`, `\to`, `\leftarrow`, `\leftrightarrow`, `\Rightarrow`, `\dots` and `\ldots`.

Upright text wrappers (`\text{...}`, `\mathrm{...}` and `\rm{...}`) strip their command name inline and directly after `_` or `^` (such as `V_\text{in}` and `R_{\mathrm{th}}`). Math spacing escapes (`\,`, `\;`, `\:`, and `\ `) expand to spaces. Each generated `tspan` carries an explicit baseline correction, so text that follows a nested script returns to the parent baseline and never drifts. Rotation stops at the vector. The label sits outside the rotated group and stays upright.

```schemd bounds="940x340" title="Math that stays upright"
source:V9 "V_\text{in}\,\varepsilon" at (110, 150) #cyan [type=current-dc]
resistor:R9 "4.7\,\text{k}\ohm" at (350, 150) #amber [orientation=down]
qgate:Q9 "R_{\mathrm{th}}" at (590, 150) #purple [parameter="\hbar\omega" phase="e^{-i\varphi t}"]
port:O9 "\langle\psi\otimes\phi\rangle" at (820, 150) #emerald
```

Width is measured from a table and never from a browser, and no font is loaded at any point. The compiler carries the advance widths of Arial, which Helvetica, Liberation Sans and Arimo share, and it names that stack as the SVG's default font. In 1.5.0, the packed symbol-advance table expands from 19 to 38 wide and narrow glyphs stored as one-byte ASCII offsets (`charCode - 24`). Text is compressed with `textLength` only when it would overflow its space, and it is never stretched. A long label grows the component's bounds before placement is checked, which is why the whole scheme works without `getBBox()`, a call that server rendering cannot make. A page whose CSS sets a wider face on the SVG will see labels overrun the space measured for them.

<!-- /schemd-section -->

<!-- schemd-section: id=label-control; eyebrow=02 / Labels; title=Control visibility and placement per sheet or part; example-title=Selective visibility and side anchors -->

A label may still be left out altogether so the part draws its designator alone. In 1.5.0, authors can also set `labels` on the fence (`schemd ... labels="value"`, or `labels` in compiler options) and override `labels` and `label-pos` on any non-UML component:

- `labels=both|value|id|none` controls whether both the designator and value, only the value, only the designator, or neither are drawn.
- `label-pos=auto|top|bottom|left|right` keeps the default split (`auto`) or places the visible text stack above, below, left-anchored (`text-anchor:end`) or right-anchored (`text-anchor:start`).

UML kinds reject both options. Both runtime value tuples (`SCHEMATIC_LABEL_MODES`, `SCHEMATIC_LABEL_POSITIONS`) and TypeScript types (`SchematicLabelMode`, `SchematicLabelPosition`) are exported from `@schemd/core` and `@schemd/core/types`, and `@schemd/core/schema` lists both options on every non-UML kind. Hidden texts skip width measurement, reserve zero router obstacle clearance, tighten `bounds="auto"` sheets and emit no `<text>` elements.

```schemd title="Selective visibility and side anchors" labels="value"
resistor:RL1 "4.7\,\text{k}\ohm" at (140, 150) #emerald [labels=both label-pos=top]
capacitor:CL1 "33\,nF" at (360, 150) #cyan [label-pos=bottom]
inductor:LL1 "10\,\mu H" at (590, 150) #purple [labels=id label-pos=left]
diode:DL1 "1N914" at (800, 150) #rose [labels=none]
```

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=03 / Quantum; title=Use polished custom gate rows; example-title=A custom gate that carries its matrix -->

`qgate` is the escape hatch, and it shares the exact shell of `hadamard`: the same stub lengths, corner radius, focus treatment and ports. Its `parameter`, `phase` and `matrix` rows grow the body by fixed amounts. A custom operator can therefore carry its own definition and remain the same kind of object.

```schemd bounds="860x320" title="A custom gate that carries its matrix"
prepare:PH "|1\rangle" at (80, 130) #blue
rz:RZ9 "R_z" at (270, 130) #cyan [parameter="\theta"]
qgate:UH "U^\dagger" at (480, 130) #purple [parameter="\lambda,\,\varphi" matrix="[p,q;r,s]"]
measure:MH "M_{Z0}" at (700, 130) #emerald

PH.out -> RZ9.in #amber [quantum line]
RZ9.out -> UH.in #amber [quantum line]
UH.out -> MH.in #purple [quantum line]
```

<!-- /schemd-section -->
