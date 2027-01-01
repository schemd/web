<!-- schemd-doc: id=roadmap; label=Roadmap; title=What 1.12 shipped, and what is still open; summary=Release-ready capabilities, verification gates, publication order, and the boundaries outside the compiler.; category=Contribute; order=110 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Roadmap illustrations sketch shape, not a complete circuit. -->

<!-- schemd-section: id=complete; eyebrow=01 / Release; title=1.12 · Corrected symbols and optional transistor circles; example-title=Cross-domain 1.12 specimen -->

1.12 corrects electrical, digital, quantum and UML symbols, adds `enclosure=none` on transistors (`TRANSISTOR_ENCLOSURES` and `TransistorEnclosure`), keeps scripted reference labels clear of their arrows, and aligns `snapshotSchematic` wire routes with the renderer's label mode. The portable release contract covers `115` kinds and `21` vectors.

1.11 lets wires meet at the centre of a [test point](/docs/1.12/nets#test-points) from any side and puts its text at the upper right, where a junction has it. A connection that is written twice now gives the same drawing in either order of its lines. The language and the portable release contract (`115` kinds, `21` vectors) stay as they were in 1.10.

1.10 adds directed [voltage and current references](/docs/1.12/references) to the compiler, the grammar, the formatter, the diagnostics, the decompiler and the portable release contract (`115` kinds, `21` vectors). A document without references compiles to the same bytes as under 1.9.0.

1.9 adds IEC 60617-04-03-01 fixed inductors (`inductor [standard=iec]` and sheet-wide `standard="iec"`, with `valuesByType` restricting `type=coupled|transformer` to `ieee`) and the additive four-terminal `transformer` kind (`core=iron|air`, `dots=none|same|opposite`, isolated `primary-in`/`primary-out` and `secondary-in`/`secondary-out` windings) across the compiler, schema, grammar, format, diagnostics, decompiler and portable release contract (`115` kinds, `19` vectors).

With core 1.8.0, a build can check the wiring and measure the sheet before deciding whether to draw it.

1.7 adds sheet-level and per-component IEC 60617 drafting (`standard="iec"` on resistors and classical logic gates, order-independent fence attributes, serializable `SchematicDocument.standard`, and preserved IEEE overrides across `@schemd/core/format`), distinct `switch` glyphs (`spst-closed`, upgraded T-plunger `pushbutton`, `pushbutton-nc`), bare `<svg>` output (`standalone`), custom `<desc>` text (`description`), and CSP-safe `palette` rendering with native `text-anchor` attributes and explicit `gateLabel` fills. It also fixes self-crossing orthogonal routes (`#30`) with spatial `Buckets` validation, removes crossing-grid string keys for 30% faster JavaScriptCore parsing (`#31`), aligns passive/diode vertical extents across every variant, fixes `component-out-of-bounds` classification in `@schemd/core/diagnostics`, and fixes single-pass `&#39;` apostrophe decoding in `@schemd/core/decompile`. Companion packages `@schemd/layout@0.1.1`, `@schemd/json@0.1.1`, and `@schemd/mcp@0.1.1` are live on npm alongside `1.7.0`.

1.6 adds three opt-in subpath exports: `@schemd/core/grammar` (EBNF, GBNF, JSON IR Schema and the 96-command language descriptor), `@schemd/core/diagnostics` (36 structured sub-codes, hints, `checkLabelOverlaps` and `auditSchematic`) and `@schemd/core/format` (`formatSchematicDocument`, `materializePlacements` and `patchSchematicSource`). They come with +0 minified bytes on the `Compiler`, `Package` and `Schema` bundles, zero compile-path overhead, a linear-time `subcircuit` header regex fix, and 270/270 byte-identical corpus SVGs (`dist/`: 41 files, 232,291 bytes; npm tarball: 86,310 bytes packed / 246,297 bytes unpacked / 44 files across 16 verified public entries). Patch 1.6.1 keeps every byte identical to 1.6.0 while clearing quadratic bottlenecks with 2D `Buckets` indexing and endpoint maps (up to 37.5× faster on stress cases), adding an exact 1-bend L-shot in the router, shrinking every root, schema and opt-in subpath metric across minified, gzip-9 and brotli-11, decoupling `@schemd/core/netlist` from the layout chunk, and consolidating internal chunks into `_core.js` (`dist/`: 39 files, 225,231 bytes, −3.0%; npm tarball: 84,726 bytes packed / 239,237 bytes unpacked / 42 files).

1.5 adds declarative label visibility (`labels=both|value|id|none` on the fence or component) and side placement (`label-pos=auto|top|bottom|left|right`) across all non-UML kinds, expands built-in math from 23 to 96 commands (all 49 Greek letters, 35 more engineering and physics symbols, `\text`/`\mathrm`/`\rm` upright wrappers, spacing escapes and 38 packed Arial advances), and replaces quadratic and cubic single-net routing, loop-wire Dijkstra and T-junction join scans with O(E log E) passes (25.0× faster on a 512-drop comb, 9.1× on a 16×16 mesh) while trimming `dist/` from 209,354 to 202,278 bytes (−3.4%). Every document that omits the new label options compiles to the same bytes as under 1.4.0. Patch 1.5.1 keeps every byte identical to 1.5.0 while speeding up warm compilation by 1.15× to 1.57×, pruning `dist/` further to 192,448 bytes (32 files) and omitting `CHANGELOG.md` from the npm tarball to reduce unpacked install size from 309,870 to 205,303 bytes (−33.7%, 35 files).

1.4, published on 1 December 2026, let a document leave out its canvas bounds (`bounds="auto"` or omitted `bounds`) and the coordinates of its parts, drafted deterministically from the wires. Compilation and routing became 2× to 5× faster, shipped `dist/` output shrank by over 53% and `@schemd/core/schema` shrank by 75.5%.

1.3 stated what every component kind accepts, as data. `@schemd/core/schema` gives each kind its options, with their types, ranges and defaults, and `describeComponentPorts` lists a part's terminals with any options. A test in the compiler proves the schema against the parser for every kind and option, so it cannot drift. 1.3.1 fixed battery and source polarity drawings so every symbol matches its named terminals.

1.2 made the quoted label optional. A junction, a test point or a gate whose symbol already says what it is can be declared without one, and it draws its designator alone. Every 1.1 document compiled to the same bytes, and the change cost 35 bytes on the compile path. The request came from the CircuiTikZ converter now under way at [schemd/circuitikz](https://github.com/schemd/circuitikz), which has no label to give a part that the TeX left unlabelled.

1.1 added [`fit=wires`](/docs/1.12/fit), which lines a multi-qubit gate's rails or a block's pins up with the wires that reach them, and alignments that place a [terminal](/docs/1.12/placement#terminals) level with another part. Running the layout search with fitted parts also found two defects, and both were fixed. A repeated connection between junction ends crashed the compiler, and the lowest-rail terminal of a multi-track gate faced up, so a wire to it ran through the terminals above.

1.0 rebuilt the compiler's core behind the same language and the same API. Every net is routed once on an integer lattice and grown as a tree, and contention is negotiated away with PathFinder. Wires written to a junction meet at it, and a wire that crosses its own net is dotted. Geometry is exact integer milli-units throughout, and text is measured against Arial's advances. Every terminal of a digital block has a slot of its own, and `diagnoseSchematic` reports every problem in a document at once, with its columns.

Earlier releases remain part of the same compiler: 0.8's sub-circuits and trunk syntax, 0.6's `snapshotSchematic` and `parseSchematicSvg`, 0.5's relative placement, and 0.4's removal of the global ceilings on components and connections. So do quarter-turn geometry, typed primitives, net semantics, collision checks, netlist inspection, structural design rules, accessible descriptions, deterministic fuzzing and source maps.

`^1.12.0` is the version to install. On the 1.0 line, 1.0.1 is the code of 1.0.0 under a new number, because it was tagged before the intended fixes had merged; 1.0.2 carries those fixes.

```schemd bounds="980x420" title="Cross-domain 1.12 specimen" labels="value" standard="iec"
source:PU12 "V_\text{pulse}" at (90, 120) #cyan [type=voltage-pulse labels=both]
inductor:LX12 "10\,\mu\text{H}" at (280, 120) #amber [label-pos=top]
transformer:TX12 "1:1" at (470, 120) #rose [core=iron dots=same labels=both]
hadamard:HQ12 "\hbar" at (670, 120) #purple [label-pos=bottom]
component:BOX12 "fixture" at (860, 290) #blue [width=150 height=80]
voltage "v_1" across TX12.primary-in -> TX12.primary-out #rose
current "i_L" along LX12.in -> LX12.out #amber [side=bottom]
```

<!-- /schemd-section -->

<!-- schemd-section: id=verification; eyebrow=02 / Gate; title=Publish core before the website consumes it; example-title=Release signal -->

The release gate runs type checking and holds statement, branch, function and line coverage at 100% across 1,456 tests in 44 suites. It runs bounded property fuzzing and a seeded property search over random layouts, which holds every drawing to the rules a draughtsman checks by eye. 257 targeted mutants must all be killed, a corpus of 271 documents must match its baseline, and ten Playwright Chromium checks must pass. Six of these compare a drawing with a pixel-identical golden. The other four cover ARIA accessible names, standalone rendering without a stylesheet, IEC inductors and transformers, and voltage and current references. Installed package-boundary tests across all 16 public entries, gzip and brotli-11 budgets, and ceilings on latency and scaling complete the gate. A contract fuzzer breaks real documents the way an editor does in the middle of a keystroke. It then checks that `compileSchematic` throws only `SchematicSyntaxError`, that `diagnoseSchematic` never throws, and that the two agree.

Those gates prove the properties they assert. They do not prove that a circuit is electrically safe, correct in time, certified against a standard, or manufacturable.

The order of publication is fixed, and it is automated. A tag push publishes `@schemd/core` to npm and cuts the GitHub release from that version's section of `CHANGELOG.md`, so the prose is written once. The release workflow refuses a tag whose version has no changelog entry, and it checks this before anything reaches npm. A scheduled job on the website then adopts the release. It updates the dependency and the lockfile together, regenerates the release snapshot from npm's own packument, runs the complete web gate and opens a pull request. Nothing merges itself, since a compiler release may change rendered geometry, and that is the part CI cannot judge.

The order matters because a linked `dist/` proves only local integration. It never proves that the published tarball and its export map work. Only an install from the registry does that, and for this reason the job installs and never links.

```schemd bounds="700x300" title="Release signal"
logic:HI12 "1" at (100, 120) #emerald [type=high]
testpoint:TAG12 "tag v1.12.0" at (340, 120) #cyan
load:BZ12 "buzzer" at (590, 120) #emerald [type=buzzer]

HI12.out -> TAG12.node #purple [digital line]
TAG12.node -> BZ12.in #emerald [digital line]
```

Some boundaries remain on purpose. Rotation is limited to quarter turns. Text is measured for one font stack with no font engine, and it is placed without regard to its neighbours. Several arrowed wires that converge on one pin can meet there from four sides, and two wires of one net can now and then share a run. A fitted part is placed before it fits. Sub-circuits flatten into one model and never become sub-sheets. The design rules are structural, with no SPICE, timing or formal verification. Routing is deterministic and negotiated, but bounded and not provably optimal, and a coercion between a scalar and a bus is rejected, never guessed. The [limitations](/docs/1.12/overview#limitations) and [resource budgets](/docs/1.12/limits) pages should be read before untrusted source is treated as a server workload.

<!-- /schemd-section -->
