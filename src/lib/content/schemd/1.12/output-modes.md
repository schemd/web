<!-- schemd-doc: id=output-modes; label=Output modes; title=Choose the smallest truthful SVG mode; summary=Static output, embedded theme CSS, and full semantic hooks share identical geometry.; category=Ship output; order=60 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples demonstrate emitted markup, not connectivity. -->

<!-- schemd-section: id=modes; eyebrow=01 / Output; title=Separate geometry from interaction payload; example-title=Same geometry in every mode -->

| Mode           | Adds                                                        | Suited to                                          |
| -------------- | ----------------------------------------------------------- | -------------------------------------------------- |
| `default`      | accessible static SVG only                                  | articles, exports safe for email, immutable assets |
| `embedded-css` | isolated theme and state classes                            | responsive themed documents                        |
| `full`         | datasets for nodes, ports, wires, source lines and topology | the playground's mapping and simulations           |

Every mode shares one parsed document, one layout, one set of routes and one viewBox. Only the styling and the metadata differ. The drawing never moves. The raw SVG in the playground is the exact string that Render View displays, and no DOM snapshot is rebuilt from it.

With wire hooks enabled, every signal wire is stamped with its resolved topology as `data-net-id`. A named net keeps the author's name, and an unnamed net uses a stable `$N` identity. The compilation's source map exposes the same value as `SchematicWireSource.netId`, which UML connectors that carry only a relation omit. Every junction dot the router draws carries the class `schematic-junction`, so a host can style joins apart from terminals. That covers the dot where a branch leaves its net's copper and the dot where a wire crosses its own net.

A connection written with `trunk` still carries `data-wire-trunk`, and a part declared `fit=wires` carries `data-fit="wires"`, so the decompiler can read both back. A part declared without a label emits no label text, and in `full` mode its `data-node-label` is empty. The root `<svg>` names the measured font stack, `Arial, Helvetica, 'Liberation Sans', Arimo, sans-serif`, as its default.

```schemd bounds="760x320" title="Same geometry in every mode"
source:PK "12 V" at (90, 130) #emerald [type=battery]
switch:KS "key" at (300, 130) #amber [type=pushbutton]
load:MS "motor" at (540, 130) #emerald [type=motor]

PK.positive -> KS.in #purple [line]
KS.out -> MS.in #emerald [line]
```

`full` mode keeps diagram-local IDs and provides accessible port targets. Scripts and external fonts are never injected. Neither are raster images, data URLs or `foreignObject`.

<!-- /schemd-section -->

<!-- schemd-section: id=optimization; eyebrow=02 / Bytes; title=Reuse canonical symbols; example-title=Repeated Zener diodes -->

A single `<symbol>` definition is shared by identical components. An orientation costs only a rotation of the instance. A [fitted](/docs/1.12/fit) gate or block shares its definition only with parts whose terminals landed in the same places, because its shape depends on its wires. A family that a diagram never uses adds no bytes to it. Hence a large drawing made of few distinct parts stays small.

```schemd bounds="820x300" title="Repeated Zener diodes"
diode:ZA at (130, 120) #slate [type=zener]
diode:ZB at (370, 120) #rose [type=zener orientation=down]
diode:ZC at (580, 120) #rose [type=zener orientation=left]
```

The three Zener diodes share one symbol and carry no labels, so each instance costs a reference, a rotation and its designator.

<!-- /schemd-section -->

<!-- schemd-section: id=standalone-csp; eyebrow=03 / CSP & Standalone; title=Ship bare SVG without stylesheets or inline styles; example-title=Self-contained meter and switch check -->

Since 1.7.0, three render options make `default`-mode output work directly inside strict `style-src 'none'` CSP environments, email clients, CMS editors and static image pipelines:

- **`standalone: true`** omits the outer `<figure class="schematic-frame">` and `<figcaption>` wrapper so the returned string starts with `<svg` and ends with `</svg>`, with exact single-occurrence UTF-8 title byte accounting.
- **`description`** (up to 2,048 UTF-16 code units before XML escaping) replaces the default `"N components and M connections."` text inside `<desc>` and folds into the JSON-tuple `idPrefix` signature so distinct inline descriptions receive distinct ARIA IDs.
- **`palette: 'light' | 'dark' | Readonly<Record<string, string>>`** (with presets exported as `SCHEMATIC_PALETTES`) resolves the six semantic tokens (`amber`, `blue`, `cyan`, `emerald`, `purple`, `slate`), the preset-backed `rose` alias, and optional `ink` and `surface` entries into SVG presentation `color="#..."` attributes and an optional background `<rect fill="...">`. Side-anchored labels emit native `text-anchor="start"` / `text-anchor="end"` attributes, so no inline `style=` is needed, and internal text markings (`gateLabel`) carry explicit `fill="currentColor" stroke="none"` so meters, muxes and digital blocks remain legible with no host stylesheet.

```ts
import { compileSchematic } from '@schemd/core';

const { svg } = compileSchematic(source, {
	title: 'Self-contained meter and switch check',
	standalone: true,
	palette: 'light',
	description: '24 V supply feeding an ammeter through a normally-closed push-button.'
});
// Starts with <svg ...>, contains zero <style> tags and zero inline style= attributes.
```

```schemd bounds="auto" title="Self-contained meter and switch check" standard="iec"
source:BAT "24 V" at (80, 140) #cyan [type=battery]
switch:SW1 "Reset" at (250, 140) #rose [type=pushbutton-nc]
meter:AM1 "I_{load}" at (430, 140) #cyan [type=ammeter]
resistor:RL1 "270 \Omega" at (610, 140) #amber

BAT.positive -> SW1.in #purple [ortho]
SW1.out -> AM1.in #rose [ortho]
AM1.out -> RL1.in #cyan [ortho]
RL1.out -> BAT.negative #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=without-svg; eyebrow=04 / API; title=Compile without drawing -->

Use `render: false` when a test needs the routed document, the sheet size or the netlist. The example below checks the two nets of a series branch. You can render the same document later.

```ts
import { buildNetlist, compileSchematic, renderSchematic } from '@schemd/core';

const source = [
	'port:IN "IN" at (90, 120) #blue',
	'resistor:RS "220 ohm" at (300, 120) #amber',
	'port:OUT "OUT" at (510, 120) #emerald',
	'IN.out -> RS.in #blue [line]',
	'RS.out -> OUT.in #emerald [line]'
].join('\n');

const options = { title: 'Series branch', bounds: 'auto' } as const;
const result = compileSchematic(source, { ...options, render: false });
const { nets } = buildNetlist(result.document);
if (nets.length !== 2) throw new Error('Expected two nets');

const draw = () => renderSchematic(result.document, options);
```

`render` is a boolean compiler option. Parsing, placement, routing, source maps and output option validation still run. Only SVG serialization is skipped. The result has `svg === ""` and `metrics.svgBytes === 0`. The SVG byte limit applies when writing the drawing. Pass the document to `renderSchematic` with renderer options only. Supplying `render` to that function is an error, even when it is `true`.

<!-- /schemd-section -->
