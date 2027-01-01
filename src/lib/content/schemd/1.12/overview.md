<!-- schemd-doc: id=overview; label=Quickstart; title=Start with schemd 1.12.0; summary=Compile multi-domain engineering diagrams into routed, deterministic, accessible SVG, with voltage and current references, IEC 60617 symbols, deferred rendering and CSP-safe standalone output.; category=Get started; order=10 -->

Corrected electrical, digital, quantum and UML symbols, optional transistor circles with `enclosure=none`, and reference label scripts that stay clear of their arrows. [See what is new in 1.12.0](/docs/1.12/overview#symbols-1-12).

<!-- schemd-section: id=first-file; draws=js; title=Run one file first; example-title=Voltage divider -->

Install the compiler, save this as `draw.mjs` and run it with Node.js 24 or newer. It writes `divider.svg`, which opens in any browser.

```sh
npm i @schemd/core
```

```js
// draw.mjs
import { writeFileSync } from 'node:fs';
import { compileSchematic } from '@schemd/core';

const source = `source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "4.7 kΩ" at (250, 80) #amber
resistor:R2 "1 kΩ" at (410, 160) #cyan [orientation=down label-pos=right]
ground:G1 at (250, 300) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> R2.in #cyan [ortho net=vout]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]`;

const { svg } = compileSchematic(source, {
	title: 'Voltage divider',
	bounds: 'auto',
	standalone: true,
	palette: 'light'
});
writeFileSync('divider.svg', svg);
```

```sh
node draw.mjs
```

Each line declares one part or one wire. Change `4.7 kΩ`, run it again and the drawing follows. If a line cannot be drawn, the error names that line and no file is written.

<!-- /schemd-section -->

<!-- schemd-section: id=install; eyebrow=01 / Install; title=Compile on the server; example-title=Microphone preamplifier; example-summary=A coupling capacitor, a bias resistor and a non-inverting amplifier with a gain of about 46. -->

The compiler is installed from npm and given a string. It needs no DOM and no font file, so it runs during a build or inside a request handler. A browser worker or a test can call it as well.

```ts
import { compileSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="1000x640" title="Microphone preamplifier"')!;
const { svg, document, metrics, sourceMap, routing } = compileSchematic(source, fence);
```

One pass returns several things. `svg` is the drawing and `document` is the validated model behind it. `metrics` records what the compilation cost, `sourceMap` ties every part and wire to the line that declared it, and `routing` reports how hard the router had to work. The model is never rebuilt by parsing the SVG back.

This figure is a microphone preamplifier. A capacitor blocks the microphone's DC level, a 100 kΩ resistor holds the amplifier's input at ground, and the amplifier raises the signal to line level. Because the circuit is declared as topology, it can be reasoned about. A non-inverting stage has a gain of

$$
A_v = 1 + \frac{R_F}{R_G}
$$

and with $R_F = 100\,\text{k}\Omega$ and $R_G = 2.2\,\text{k}\Omega$ it is about 46, or 33 dB. That suits a dynamic microphone, whose output is a few millivolts.

```schemd bounds="1000x640" title="Microphone preamplifier"
source:MIC "mic" at (90, 250) #emerald [type=voltage-ac orientation=up]
capacitor:CIN "4.7 \mu F" at (240, 110) #cyan
junction:NB at (380, 110) #cyan
resistor:RB "100 k\Omega" at (380, 280) #amber [orientation=down]
amplifier:PRE "preamp" at (560, 130) #purple [type=opamp]
resistor:RF "100 k\Omega" at (560, 320) #amber
junction:NF at (440, 320) #purple
resistor:RG "2.2 k\Omega" at (440, 440) #amber [orientation=down]
port:OUT "line out" at (900, 130) #emerald
ground:AG at (240, 560) #slate

MIC.positive -> CIN.in #blue [ortho]
CIN.out -> NB.node #purple [ortho]
NB.node -> PRE.positive #purple [ortho]
NB.node -> RB.in #purple [ortho]
PRE.out -> RF.out #purple [ortho]
RF.in -> NF.node #amber [ortho]
NF.node -> PRE.negative #purple [ortho]
NF.node -> RG.in #purple [ortho]
PRE.out -> OUT.in #emerald [ortho marker-end=arrow]
RB.out -> AG.in #slate [ortho]
RG.out -> AG.in #slate [ortho]
MIC.negative -> AG.in #slate [ortho]
```

The two junctions, `NB` and `NF`, carry no labels, so each shows only its name. Every wire that reaches them runs straight into the dot, because a junction part is the place its author chose to join them.

<!-- /schemd-section -->

<!-- schemd-section: id=migrate; release=true; eyebrow=02 / Migration; title=Move to the 1.3 schema; example-title=Two-pole RC ladder; example-summary=Two RC sections in series; the junctions and the ground carry no label. -->

1.3.0 added no syntax and changed no drawing. The 1.3.1 patch below corrects source polarity symbols. In 1.3.0, every 1.2 document compiled to the same bytes: the compiler's 270-document corpus was byte-identical to 1.2.0, and the compile path kept its size.

What 1.3 adds is a description of the language for tools. `@schemd/core/schema` lists every component kind with its options, and each option with its type, the values or range it accepts and its default:

```ts
import { SCHEMATIC_COMPONENT_SCHEMAS, describeComponentPorts } from '@schemd/core/schema';

SCHEMATIC_COMPONENT_SCHEMAS.mux.options.find((option) => option.name === 'inputs');
// { name: 'inputs', type: 'integer', min: 1, max: 32, default: 2, defaultsByType: { demux: 1 } }

describeComponentPorts('mux', { type: 'demux' });
// ['in1', 'out1', 'out2', 'select', 'enable']
```

An editor can list what a kind accepts without copying a table by hand, and the list cannot drift, because a test in the compiler proves it against the parser for every kind and option. Ports depend on options, so `describeComponentPorts` asks the parser itself. The schema is a separate entry, so a host that only compiles never loads it. The [component reference](/docs/1.12/component-reference#schema) says more.

If we are moving from 1.1, the [1.2 notes](/docs/1.2/overview#migrate) still apply: a part may be declared without a label, and it then draws its designator alone.

```schemd bounds="980x480" title="Two-pole RC ladder"
port:VIN "V_{in}" at (90, 120) #emerald
resistor:R1 "1 k\Omega" at (250, 120) #amber
junction:N1 at (400, 120) #cyan
capacitor:C1 "33 nF" at (400, 260) #cyan [orientation=down]
resistor:R2 "10 k\Omega" at (560, 120) #amber
junction:N2 at (710, 120) #cyan
capacitor:C2 "10 nF" at (710, 260) #cyan [orientation=down]
port:VOUT "V_{out}" at (880, 120) #emerald
ground:G1 at (560, 400) #slate

VIN.out -> R1.in #purple [ortho]
R1.out -> N1.node #purple [ortho]
N1.node -> C1.in #cyan [ortho]
N1.node -> R2.in #cyan [ortho]
R2.out -> N2.node #purple [ortho]
N2.node -> C2.in #cyan [ortho]
N2.node -> VOUT.in #emerald [ortho marker-end=arrow]
C1.out -> G1.in #slate [ortho]
C2.out -> G1.in #slate [ortho]
```

Both junctions and the ground are declared without labels. The values that matter, the two resistances and the two capacitances, are the only labels on the sheet.

<!-- /schemd-section -->

<!-- schemd-section: id=draft-and-auto; release=true; title=1.4: measured sheets and draft placement; example-title=Drafted RC low-pass filter; example-summary=Neither canvas bounds nor component coordinates are written; the compiler drafts every part from its wires and measures the sheet around them. -->

Version 1.4.0 removes two kinds of boilerplate from a sketch. The first is the canvas. When `bounds` is left out of a fence (`schemd title="..."`) or an options object, or is given as `bounds="auto"`, the wires route on an open canvas and `compileSchematic` returns `sheet: { x, y, width, height }`, measured with a 24-unit margin around every part, label, trace and wire label.

The second is the position of each part: a declaration may omit `at (x, y)`, say `resistor:R1 "10 k\Omega" #amber`, and a deterministic breadth-first lowering pass then places every such part from its wires in source order. Parts placed by the author stay where they are. Each derived coordinate is reported in `placements`.

```schemd title="Drafted RC low-pass filter"
source:VS "5 V" #purple [type=voltage-dc]
resistor:RS "10 k\Omega" #amber
capacitor:CS "330 nF" #cyan [orientation=down]
ground:GS #blue

VS.positive -> RS.in #purple [ortho]
RS.out -> CS.in #purple [ortho]
CS.out -> GS.in #slate [ortho]
VS.negative -> GS.in #slate [ortho]
```

A document that states explicit `bounds` and coordinates compiles to the same bytes as it did under 1.3.1. The speed and size figures for 1.5.0 are on the [Performance](/docs/1.12/performance) page.

<!-- /schemd-section -->

<!-- schemd-section: id=labels-and-math; release=true; title=1.5: declarative labels and expanded math; example-title=Divided reference with selective labels; example-summary=Fence-level labels="value" suppresses default designators across the sheet; individual parts override visibility and side placement alongside expanded TeX-style math. -->

Version 1.5.0 lets authors control which texts a non-UML component draws and where they sit. Setting `labels="value"` on a `schemd` fence (or `labels: 'value'` in compiler options) applies across the whole sheet, choosing from `both`, `value`, `id` and `none`. Individual non-UML parts can override that default with `[labels=...]` and move their visible text with `[label-pos=auto|top|bottom|left|right]`. UML kinds reject both options, and `@schemd/core/schema` lists them on every non-UML schema. Hidden labels skip text measurement, reserve no router keep-out space, tighten `bounds="auto"` sheets and emit no `<text>` elements.

Built-in math labels also grow from 23 to 96 commands with no external TeX runtime: all 49 Greek commands, 35 more engineering, physics and quantum symbols, upright text wrappers (`\text{...}`, `\mathrm{...}`, `\rm{...}`) inline or right after `_` and `^`, and spacing escapes (`\,`, `\;`, `\:`, `\ `). The [Math labels](/docs/1.12/math-labels) page covers the full set.

```schemd title="Divided reference with selective labels" labels="value"
source:VIN "V_\text{in}" at (90, 190) #purple [type=voltage-dc label-pos=left]
resistor:R1 "15\,\text{k}\ohm" at (290, 120) #amber [labels=both]
junction:MID at (480, 120) #cyan [labels=none]
resistor:R2 "12\,\text{k}\ohm" at (480, 260) #amber [orientation=down label-pos=right]
port:VOUT "V_{\mathrm{out}}" at (680, 120) #emerald [label-pos=right]
ground:GND "0\,V" at (290, 380) #blue [labels=none]

VIN.positive -> R1.in #purple [ortho]
R1.out -> MID.node #amber [ortho]
MID.node -> R2.in #purple [ortho]
MID.node -> VOUT.in #emerald [ortho marker-end=arrow]
R2.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Here `R1` opts back into `labels=both`, the junction and ground hide all text with `labels=none`, `R2` moves its resistance value to the right side, and `V_\text{in}` and `V_{\mathrm{out}}` format upright subscripts with thin spacing and `\ohm`.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-5-1; release=true; title=1.5.1: faster routing and a third smaller npm package -->

Version **1.5.1** is a pure performance, build-output and packaging patch over 1.5.0. Grammar, public APIs, emitted SVG bytes, routing reports, source maps and schemas are unchanged, so every 1.5.0 document compiles identically and this patch shares the 1.5 documentation.

- **Faster routing and layout:** Warm compilation speeds up 1.15× to 1.57× against 1.5.0 (for example, a 10,000-part grid falls from 115.12 ms to 73.38 ms and dense 16×16 routing from 2.23 ms to 1.64 ms) via a packed `Uint16Array` router grid, a single-wire fast path in `routeUnit`, lazy axis setup, reused spatial-query buffers, merged obstacle buckets, vertical filtering inside `sweep` and single-slot renderer caches.
- **Smaller `dist/` tree:** Registry-derived schemas and rule codes plus tighter explicit return annotations prune 5 more internal `.d.ts` files, shrinking `dist/` from 202,278 to 192,448 bytes (37 to 32 files, −4.9%).
- **One-third smaller npm install:** `CHANGELOG.md` (94,795 bytes) remains at the repository root for GitHub Releases and this site, and is no longer packed inside the npm tarball. Published install size drops from 309,870 to 205,303 bytes unpacked (−33.7%, 41 to 35 files) and from 109.9 kB to 73,691 bytes packed (−33.0%).

Full bundle and warm-median figures are on the [Performance](/docs/1.12/performance) page.

<!-- /schemd-section -->

<!-- schemd-section: id=machine-subpaths; release=true; title=1.6: opt-in grammar, structured diagnostics and canonical formatting; example-title=Audited Sallen-Key low-pass stage; example-summary=A drafted, single-supply active filter whose label positions and canonical formatting can be audited without adding a byte to the compile bundle. -->

Version **1.6.0** keeps the minified root compiler, package and schema bundles at **+0 B** (plus a linear-time `subcircuit` header regex fix in `src/parser.ts` that leaves accepted syntax and corpus SVGs byte-identical), and exports three standalone subpaths for tooling and automated workflows:

- **`@schemd/core/grammar`** (`3,725 B` gzip / `3,235 B` brotli-11) exports `SCHEMATIC_LANGUAGE_DESCRIPTOR`, `SCHEMATIC_MATH_COMMANDS` (all 96 symbols proven against `parseMathLabel`), fence/placement/connection schemas, `buildSchemdEbnf()`, `buildSchemdGbnf()` (for constrained decoding) and `buildSchemdJsonSchema()` (Draft 2020-12 JSON IR). Browse or download all four live at [`/grammar`](/grammar).
- **`@schemd/core/diagnostics`** (`4,145 B` gzip / `3,656 B` brotli-11) exports `SCHEMATIC_DIAGNOSTIC_SUBCODES` (36 typed sub-codes), `classifyDiagnostic()`, `diagnoseSchematicStructured()`, pure-geometry `checkLabelOverlaps()` (`label-label`, `label-component` and `label-wire` with `suggestedLabelPos`) and one-call `auditSchematic()`.
- **`@schemd/core/format`** (`2,934 B` gzip / `2,640 B` brotli-11) exports `formatSchematicDocument()`, `formatComponentDeclaration()`, `formatConnectionDeclaration()`, `materializePlacements()` (freeze drafted or relative positions into explicit `at (x, y)` coordinates) and `patchSchematicSource()` (targeted semantic edits, with no regular expressions).

```schemd title="Audited Sallen-Key low-pass stage" labels="value"
port:VIN "V_\text{in}" at (80, 160) #cyan [label-pos=left]
resistor:R1 "10\,\text{k}\ohm" at (240, 160) #amber [labels=both]
junction:JA at (380, 160) #cyan [labels=none]
resistor:R2 "10\,\text{k}\ohm" at (520, 160) #amber [labels=both]
junction:JB at (660, 160) #cyan [labels=none]
capacitor:C2 "10\,\text{nF}" at (660, 310) #cyan [orientation=down label-pos=right]
amplifier:U1 "unity" at (820, 180) #purple [type=opamp labels=id]
capacitor:C1 "22\,\text{nF}" at (520, 60) #teal [label-pos=top]
port:VOUT "V_\text{out}" at (990, 180) #emerald [label-pos=right]
ground:GND at (660, 440) #blue [labels=none]

VIN.out -> R1.in #rose [ortho]
R1.out -> JA.node #rose [ortho]
JA.node -> R2.in #cyan [ortho]
R2.out -> JB.node #rose [ortho]
JB.node -> U1.positive #cyan [ortho]
JB.node -> C2.in #cyan [ortho]
C2.out -> GND.in #slate [ortho]
JA.node -> C1.in #teal [ortho]
U1.out -> C1.out #teal [ortho]
U1.out -> U1.negative #purple [ortho]
U1.out -> VOUT.in #emerald [ortho marker-end=arrow]
```

See [Machine interfaces](/docs/1.12/machine-interfaces) for full API usage, HTTP endpoints (`/api/grammar`, `/api/verify`, `/api/format`) and agent discovery documents (`/llms.txt`, `/llms-full.txt`, `/SKILL.md`).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-6-1; release=true; title=1.6.1: spatial indexing, L-shot routing and smaller bundles -->

Version **1.6.1** is a pure performance, registry-deduplication and chunk-consolidation patch over 1.6.0. Grammar, public APIs, emitted SVG bytes, routing reports, source maps and schemas are unchanged, so every 1.6.0 document compiles identically (`270/270` corpus documents and `380/380` extended parity hashes match byte-for-byte) and this patch shares the 1.6 documentation.

- **Quadratic passes removed:** 2D `Buckets` indexing replaces `O(F²)` chord checks and `sweep()` in `src/layout.ts`, linear scans in `src/draft.ts` and pairwise checks in `checkLabelOverlaps`, while `fitComponents` pre-indexes connections by endpoint and `auditSchematic` runs a single parse pass when valid (`bezier200` 37.5×, `labelOverlaps1000` 33.4×, `line1000` 17.2×, `fit100` 4.06×, `draft300` 2.98×, `audit-dense16` 2.24×).
- **Faster orthogonal routing:** `src/route.ts` adds an exact 1-bend L-shot (`end === 3 - dir`) unified with straight-shot via `shoot()` plus incremental grid stepping (`dense-16x16-routing` 1.32×, `simple-rc` 1.22×, `maximum-512-components` 1.15× in `benchmark.mjs`; warm `bus12` 1.57×, `bus32` 1.32×, `grid10k` 1.25×).
- **Smaller bundles, subpaths and tarball:** Every root, schema and opt-in subpath metric drops below 1.6.0 across minified, gzip-9 and brotli-11 (`grammar` −21.3%, `format` −14.9%, `diagnostics` −9.1%, `schema` −5.2% minified), `@schemd/core/netlist` stops importing the layout chunk, and tiered Rolldown chunk consolidation merges internal compiler modules into `_core.js` (`dist/`: `225,231 B` / 39 files, −3.0%; npm tarball: `84,726 B` packed / `239,237 B` unpacked / 42 files).

Full bundle and warm-median figures are on the [Performance](/docs/1.12/performance) page.

<!-- /schemd-section -->

<!-- schemd-section: id=iec-and-csp; release=true; title=1.7: IEC 60617 standards, switch glyphs and CSP-safe standalone SVG; example-title=IEC interlock with push-button and closed switch; example-summary=A sheet-wide IEC 60617 schematic combining rectangular resistors, a normally-closed push-button, a closed SPST switch and an IEC logic gate. -->

Version **1.7.0** brings international drafting conventions and strict-CSP self-contained exports into the core compiler while keeping zero runtime dependencies:

- **Sheet-level and per-part drafting standards (`standard="ieee|iec"`):** Set `standard="iec"` on the Markdown fence (attributes are accepted in any order and duplicates are rejected) or pass `{ standard: 'iec' }` to `compileSchematic` / `parseSchematic`. Every `resistor` renders with a 52×20 IEC rectangular body across all six variants (`fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`) and every classical logic gate switches to IEC 60617 notation while preserving explicit `standard=ieee` per-component overrides through `@schemd/core/format` and across `structuredClone` worker boundaries.
- **Distinct switch and push-button glyphs:** `switch` adds `type=spst-closed` (closed lever against a contact stop) and `type=pushbutton-nc` (normally-closed horizontal plunger below the contacts), and upgrades `type=pushbutton` to a distinct normally-open T-plunger above the contacts without moving any terminal coordinates.
- **Standalone bare `<svg>`, custom `<desc>` and CSP-safe `palette`:** Pass `standalone: true` to omit `<figure>`/`<figcaption>`, `description` (up to 2,048 UTF-16 code units before XML escaping) to override `<desc>`, and `palette: 'light' | 'dark' | Record<string, string>` (`SCHEMATIC_PALETTES`) to emit presentation `color="#..."` attributes and native `text-anchor` attributes with zero `<style>` tags and zero inline `style=` attributes under `style-src 'none'`.
- **Reliability and speed fixes:** Fixes self-crossing orthogonal routes (`#30`) with spatial `Buckets` validation for long serpentine wires, removes per-crossing string keys for a 30% faster JavaScriptCore (`bun`) crossing-grid pass (`#31`), aligns passive/diode vertical extents across every variant, fixes `component-out-of-bounds` classification in `@schemd/core/diagnostics`, and fixes single-pass `&#39;` apostrophe decoding in `@schemd/core/decompile`.

```schemd bounds="auto" title="IEC interlock with push-button and closed switch" standard="iec"
source:VS "24 V" at (80, 170) #cyan [type=voltage-dc]
switch:ESTOP "Halt" at (240, 100) #rose [type=pushbutton-nc]
switch:RUN "Start" at (420, 100) #emerald [type=pushbutton]
switch:LOCK "Door" at (600, 100) #amber [type=spst-closed]
resistor:RL "4.7 k\Omega" at (780, 100) #amber
resistor:RIEEE "10 k\Omega" at (780, 260) #cyan [standard=ieee]
ground:GND at (780, 390) #slate [label-pos=bottom]

VS.positive -> ESTOP.in #purple [ortho]
ESTOP.out -> RUN.in #emerald [ortho]
RUN.out -> LOCK.in #emerald [ortho]
LOCK.out -> RL.in #amber [ortho]
RL.out -> RIEEE.in #amber [ortho]
RIEEE.out -> GND.in #cyan [ortho]
VS.negative -> GND.in #slate [ortho]
```

See [Output modes](/docs/1.12/output-modes#standalone-csp) for `standalone`, `palette` and `description`, or explore the full multi-package suite (`@schemd/layout`, `@schemd/json`, `@schemd/mcp`, `@schemd/circuitikz`) in [Packages](/packages).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-7-1; release=true; title=1.7.1: leaner A* routing and smaller compiler bundle -->

Version **1.7.1** is a pure performance and bundle-size patch over 1.7.0. Grammar, public APIs, emitted SVG bytes and TypeScript declarations are unchanged (`270/270` corpus documents and `30,000/30,000` seeded routing layouts match 1.7.0 byte-for-byte), so this patch shares the 1.7 documentation.

- **Streamlined A\* router:** Floyd bottom-up sift-down with lazy `f`-first child comparisons reduces priority-queue comparisons, an expanded `hotSt` bypass skips queue round-trips when a successor is already next, and a redundant search retry is removed.
- **Better tree-shaking & smaller compiler bundle:** Pure IIFE annotations on `COMPONENT_KINDS`, `QUANTUM_GATE_KINDS` and `SCHEMATIC_LIMITS` let apps importing only `compileSchematic` drop unused registries. Compared with 1.7.0, the compiler bundle shrinks by 534 bytes minified (`126,695 B`), 147 bytes gzip (`48,963 B`, 189 B under budget) and 79 bytes brotli-11 (`42,888 B`).
- **Leaner renderer and parser:** The renderer skips marker collection on wire-free diagrams and the parser avoids a redundant map lookup when reading component options.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-1; release=true; title=1.8.1: portable release contracts, grammar parity and smaller package -->

To check another implementation against **1.8.1**, download [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json) and its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json.sha256). The contract covers 114 component kinds, 277 terminal examples (220 with aliases) and 14 test cases covering connectivity and all eight diagnostic categories.

- For Markdown, `SCHEMATIC_FENCE_SCHEMA` now reports the parser's limit of 512 characters for `title`.
- For JSON IR, `buildSchemdJsonSchema()` still limits `title` to 256 characters.

The unpacked npm package shrank from 248,177 to 240,524 bytes. All 16 public entry points remain available.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-2; release=true; title=1.8.2: faster parsing, spatial queries and layout checks -->

Version **1.8.2** is a pure performance patch over 1.8.1. Compiled SVG output, diagnostics, public entry points and bundle-size budgets are unchanged.

- **Lazy line scanning in `src/parser.ts`:** Avoids `split('\n')` when `subcircuit` does not appear and allocates `SourceLine` objects only on paths that report spans or record connection and relative-placement metadata.
- **Single-cell fast path in `src/route.ts`:** `Buckets.query` skips epoch stamping, deduplication and sorting for single-cell queries.
- **Leaner layout and source-map helpers:** `insideBox` fast-paths `junction` components with effective `labels` set to `'none'`, unwired pin obstacles skip `inflate(spanOf(...))`, and `compileSchematic` skips the redundant document assertion via `buildSourceMap`.

On `darwin-arm64` (Node `v26.13.1`, interleaved A/B medians vs `1.8.1` with byte-identical SVGs), `vertical-stack-8000` drops from 9.943 ms to 8.260 ms (16.9% faster), `maximum-512` from 0.700 ms to 0.636 ms (9.1% faster), `dense-16x16` from 1.783 ms to 1.694 ms (5.0% faster) and `serpentine` from 2.116 ms to 2.094 ms (1.1% faster). Full bundle metrics are on the [Performance](/docs/1.12/performance) page.

<!-- /schemd-section -->

<!-- schemd-section: id=inductors-and-transformer; release=true; title=1.9: IEC 60617 fixed inductors and four-terminal transformer; example-title=Isolated IEC filter with two-winding transformer; example-summary=Sheet-wide IEC 60617 drafting turns fixed inductor L1 into a filled bar while L2 keeps an explicit IEEE override and transformer T1 isolates primary and secondary windings. -->

Version **1.9.0** adds IEC 60617 fixed inductors and a dedicated four-terminal two-winding `transformer` while keeping legacy two-terminal `inductor [type=coupled|transformer]` declarations unchanged:

- **IEC 60617-04-03-01 fixed inductors (`inductor [standard=iec]`):** Setting `standard="iec"` on the fence (or `standard=iec` on a fixed `inductor`) draws a 52×16 filled rectangular coil body in every orientation, matching `resistor [standard=iec]` across `bounds="auto"`, `palette` CSP rendering, `@schemd/core/format` and `@schemd/core/decompile`. Explicit `[standard=ieee]` overrides remain preserved on IEC sheets. Coupled and legacy two-terminal transformer inductors (`type=coupled|transformer`) reject `standard=iec` at parse time and advertise that restriction through `valuesByType` on `SCHEMATIC_COMPONENT_SCHEMAS.inductor`.
- **Additive four-terminal `transformer` kind:** Exposes canonical terminals `primary-in`, `primary-out`, `secondary-in` and `secondary-out` with `core=iron|air` (default `iron`) and `dots=none|same|opposite` (default `none`) in all four orientations. Primary and secondary windings remain galvanically isolated in `buildNetlist`, `verifyNetlist` and `describeSchematic`.
- **Portable v1.9.0 release contract:** Download [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json) and its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json.sha256) covering 115 component kinds and 19 conformance vectors.

```schemd bounds="auto" title="Isolated IEC filter with two-winding transformer" standard="iec"
source:VS "12 V" at (80, 180) #cyan [type=voltage-ac]
inductor:L1 "10 \mu H" at (260, 120) #purple
transformer:T1 "1:2" at (480, 180) #cyan [core=iron dots=same]
inductor:L2 "4.7 \mu H" at (700, 120) #amber [standard=ieee]
resistor:RL "1 k\Omega" at (860, 180) #emerald [orientation=down]
ground:G1 at (260, 310) #slate [label-pos=bottom]
ground:G2 at (700, 310) #slate [label-pos=bottom]

VS.positive -> L1.in #rose [ortho]
L1.out -> T1.primary-in #rose [ortho]
T1.primary-out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]
T1.secondary-in -> L2.in #cyan [ortho]
L2.out -> RL.in #amber [ortho]
RL.out -> G2.in #emerald [ortho]
T1.secondary-out -> G2.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=voltage-and-current; release=true; title=1.10: voltage polarity and current direction; example-title=Capacitor that charges through a resistor; example-summary=The two red marks fix the signs that the charging equation uses. -->

Version **1.10.0** adds two declarations. `voltage across A.port -> B.port` marks the first terminal as positive, and `current along A.port -> B.port` points toward the second. Neither one changes the netlist or the routes, so a 1.9 document compiles to the same bytes.

```schemd bounds="auto" title="Capacitor that charges through a resistor"
source:VS "5 V" at (90, 190) #cyan [type=voltage-dc orientation=up label-pos=left]
switch:S1 "t = 0" at (240, 90) #slate [type=spst]
resistor:R1 "10 k\Omega" at (410, 90) #amber
capacitor:C1 "100 \mu F" at (570, 190) #cyan [orientation=down label-pos=left]
ground:G1 at (330, 330) #slate [labels=none]

VS.positive -> S1.in #purple [ortho]
S1.out -> R1.in #purple [ortho]
R1.out -> C1.in #cyan [ortho]
C1.out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]

voltage "v_C" across C1.in -> C1.out #rose [side=right]
current "i_C" along R1.out -> C1.in #rose [pos=before]
```

For this circuit the two marks fix the signs in $i_C = C\,\mathrm{d}v_C/\mathrm{d}t$. [Voltages and currents](/docs/1.12/references) explains the options and the errors.

- The compiler looks for a place where a mark covers no part, wire or text. `checkLabelOverlaps` lists the marks that still cover something.
- `patchSchematicSource` removes the currents along a connection together with that connection.
- `@schemd/core/diagnostics` has 41 sub-codes, five more than before. `limits.maxAnnotations` allows 512 references by default.
- `SCHEMATIC_GRAMMAR_VERSION` is now 2, and `@schemd/json` 0.2.0 carries references between JSON and schemd.
- The [release contract](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json) covers 115 component kinds and 21 conformance vectors. Its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json.sha256) is published with it.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-10-1; release=true; title=1.10.1: a smaller npm package -->

Version **1.10.1** makes the npm package smaller. The grammar, the public functions and types, and the drawings are the same as in 1.10.0, so this patch shares the 1.10 documentation.

- The unpacked package goes from `260,277 B` to `246,729 B`, and the download from `92,780 B` to `89,312 B`.
- The README on npm is shorter. Its longer examples and the migration notes are now in the [authoring guide](https://github.com/schemd/core/blob/main/docs/guide.md).
- [`schemd-core` 0.3.1](/docs/rust/0.3/getting-started), the compiler for Rust, follows this version and draws voltage and current references.
- The [release contract](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json) differs from that of 1.10.0 only in its version number. Its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json.sha256) is published with it.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; release=true; title=1.11: wires meet at a test point -->

Version **1.11.0** changes how a test point is drawn. The grammar is the same as in 1.10, and so is the netlist of every document. A stored drawing with a wired test point can look different, so compare such drawings when you upgrade.

- Wires written to a test point meet at its centre from any side. In earlier versions its node had a lead on the left, and a wire to a part on the right had to turn back. [Test points](/docs/1.12/nets#test-points) shows an example.
- The designator and the label stand at the upper right of the circle, where a junction has them. `label-pos=top` puts both above the circle again.
- A part placed beside a test point keeps its gap from this text and can therefore stand further away than before. On a sheet with fixed `bounds`, text that would cross the right edge is an error, and the message gives a position that fits.
- Four wires have a side of their own at a test point, and a fifth joins its net beside the circle. Five wires that all end there with an arrowhead are an error, as at a junction.
- Some documents that failed before now compile. A few crowded ones have no route any more.
- When a connection is written twice, the order of the two lines no longer changes the drawing.
- [`schemd-core` 0.4.0](/docs/rust/0.4/differences#upgrade), the compiler for Rust, follows this version.
- The [release contract](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json) differs from that of 1.10.1 only in its version number. Its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json.sha256) is published with it.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-11-1; release=true; title=1.11.1: faster compilation and a smaller package -->

Version **1.11.1** compiles and draws faster. The grammar, the public functions and the drawings are the same as in 1.11.0, so this patch shares the 1.11 documentation.

- Parsing, routing and SVG output take less time. The project's own benchmark measures 1.3 times the speed of 1.11.0 on a sheet of 512 parts and 1.72 times on repeated drawing of a circuit with references.
- The unpacked package goes from `247,041 B` to `245,250 B`. [Performance](/docs/1.12/performance#budgets) lists the size of each bundle.
- [`schemd-core` 0.4.1](/docs/rust/0.4/getting-started) for Rust was made for 1.11.0. No drawing changed, so it still matches.
- The [release contract](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json) differs from that of 1.11.0 only in its version number. Its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json.sha256) is published with it.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols-1-12; release=true; title=1.12: corrected symbols, optional transistor circles and clear reference labels -->

Version **1.12.0** corrects symbol artwork across all four families, adds `enclosure=none` on transistors, and keeps the scripts of reference labels clear of their arrows. Pins, aliases, wire routes and netlists stay the same, though stored SVGs change.

- Set `enclosure=none` on any of the eight transistor types to omit its circle. `enclosure=circle` remains the default, and `TRANSISTOR_ENCLOSURES` and `TransistorEnclosure` are exported.
- All eight transistor types now show the right polarity arrow and geometry: BJT and IGBT arrows sit on the emitter, JFET arrows on the gate, and MOSFETs draw a segmented channel with the body tied to the source.
- Electrical symbols are refined across thermistors, potentiometers, LEDs, photodiodes, LDRs, AC current sources, switches, relays, SCRs, varactors, TRIACs and polarized capacitors.
- IEC logic gate labels stay upright on rotated gates, text inside gates, blocks and meters is no longer outlined in embedded CSS, tri-state enable leads connect, and Schmitt buffers show hysteresis.
- Quantum rails stop at hollow controls, delay boxes, `prepare` tips and boxed targets (`cphase` shows `P`, `controlled` draws wider boxes and turns long operator names on vertical wires), and single-wire `delay`/`barrier` keep their height under `fit=wires`.
- UML deployment boxes (`node`, `device`, `execution`) have three connected faces inside their bounds, `package` puts its tab at the top left, `component`/`artifact` icons stay clear of the title, and `partition` leaves room for its label.
- Subscripts above a `voltage` or `current` arrow and superscripts below it shift outward to clear the arrowhead, and `checkLabelOverlaps` / `side=auto` detect wires in that gap.
- `snapshotSchematic` now matches rendered wire routes across all label modes.
- [`schemd-core` 0.5.0](/docs/rust/0.5/differences#upgrade), the compiler for Rust, follows this version.
- The [release contract](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json) adds the transistor `enclosure` option across 115 kinds and 21 conformance vectors. Its [SHA-256 checksum](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json.sha256) is published with it.

<!-- /schemd-section -->

<!-- schemd-section: id=limitations; eyebrow=03 / Boundaries; title=Read this before trusting a clean compile; example-title=Enable across an address bus; example-summary=An enable line bridges three address lines; a link on the address net joins them with dots. -->

A document that compiles is a drawing the compiler could place and route. It is no claim that the circuit works. A tool like this fails by drawing something wrong with confidence, so this section states where that confidence ends.

- `verifyNetlist` is structural linting and nothing more. It runs fixed rules over a flat model of the connections, and it proves nothing about analog behaviour, timing, impedance or quantum validity. A clean result means that no rule fired.
- Routing is heuristic and bounded. Each net is routed once on a channel lattice, in an order taken from the geometry and never from the order of declaration. Any contention left over is then negotiated for a bounded number of rounds. Hence the wires land where a draughtsman would put them in common cases, though not provably at the optimum. A document too crowded for the lattice is rejected, and the error names the wire that could not be placed.
- A label sits at its part's fixed anchor and takes no account of its neighbours. On a crowded sheet it can overlap another part or a wire, so parts should be spaced by at least a label's width; `@schemd/core/diagnostics` exports `checkLabelOverlaps` to detect those collisions in pure geometry and suggest a clear `label-pos`.
- Several arrowed wires that converge on one pin can meet there from four sides. An arrowhead never lands on a junction, so each arrowed connection keeps its own path to the pin.
- Two wires of one net can now and then share a run. A wide random search found this twice in 8,000 layouts, and the drawing still connected what it should.
- A `fit=wires` part is placed before it fits. Relative placement measures it from its unfitted shape, so its neighbours need room for it to grow.
- The model is flat underneath. Sub-circuits are expanded into ordinary parts before anything else reads the document, and the netlist, the SVG and the decompiler all see that flattened drawing. There are no sub-sheets and no ports between pages. Simulation is not offered either.
- `describeSchematic` reports connectivity and deliberately names no archetype. It states what the netlist proves, not what the circuit is for.
- The published performance figures are warm medians on one machine. `bun run benchmark` gives the figures for other hardware.

```schemd bounds="860x500" title="Enable across an address bus"
port:A0 "A_0" at (100, 150) #purple
port:A0O "A_0'" at (740, 150) #emerald
port:A1 "A_1" at (100, 240) #emerald
port:A1O "A_1'" at (740, 240) #emerald
port:A2 "A_2" at (100, 330) #emerald
port:A2O "A_2'" at (740, 330) #emerald
port:LINK "bus" at (300, 75) #emerald [orientation=down]
port:LINKO "bus'" at (300, 420) #emerald [orientation=up]
port:EN "EN" at (530, 75) #rose [orientation=down]
port:ENO "EN'" at (530, 420) #rose [orientation=up]

A0.out -> A0O.in #purple [ortho net=ADDR]
A1.out -> A1O.in #purple [ortho net=ADDR]
A2.out -> A2O.in #purple [ortho net=ADDR]
LINK.out -> LINKO.out #purple [ortho net=ADDR]
EN.out -> ENO.out #rose [ortho net=ENABLE]
```

The enable line belongs to another net, so it bridges each address line it crosses. The link, however, belongs to the address net itself. Its crossings are one conductor meeting itself, and each one is marked with a dot.

<!-- /schemd-section -->
