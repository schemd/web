<!-- schemd-doc: id=machine-interfaces; label=Machine interfaces; title=Connect agents, linters and generators; summary=Opt-in grammar export (EBNF, GBNF, JSON IR Schema), 41 diagnostic sub-codes, label-overlap auditing, canonical formatting, HTTP endpoints and companion packages.; category=Connect toolchains; order=85 -->

`@schemd/core` 1.6.0 ships three dedicated subpath exports built for parsers, constrained decoders, automated repair loops and code generators. Because each lives behind its own package export, hosts that only call `compileSchematic` pay zero extra bundle bytes.

<!-- schemd-section: id=grammar-subpath; eyebrow=01 / Grammar; title=Export formal EBNF, GBNF and JSON Schema; example-title=Constrained-decoding Bell pair; example-summary=A two-qubit Bell state whose syntax, ports, math symbol and fence attributes are all derivable directly from @schemd/core/grammar. -->

`@schemd/core/grammar` derives every artifact directly from the compiler's own tables so generated prompts and grammars cannot drift from the parser:

```ts
import {
	SCHEMATIC_LANGUAGE_DESCRIPTOR,
	SCHEMATIC_MATH_COMMANDS,
	buildSchemdEbnf,
	buildSchemdGbnf,
	buildSchemdJsonSchema
} from '@schemd/core/grammar';

const ebnf = buildSchemdEbnf(); // ISO-style grammar reference
const gbnf = buildSchemdGbnf(); // llama.cpp / constrained decoding grammar
const schema = buildSchemdJsonSchema(); // Draft 2020-12 JSON IR schema
const mathCount = Object.keys(SCHEMATIC_MATH_COMMANDS).length; // 96
```

`SCHEMATIC_LANGUAGE_DESCRIPTOR` packages fence attributes (`SCHEMATIC_FENCE_SCHEMA`), placement forms (`SCHEMATIC_PLACEMENT_SCHEMA`), connection options (`SCHEMATIC_CONNECTION_SCHEMA`), semantic colors, resource limits, sub-circuit headers, all 96 math commands (`\text`, `\mathrm`, `\rm` wrappers and spacing escapes) and all component schemas in one JSON-serializable object.

Inspect or download every artifact live on the [Machine grammar](/grammar) page or fetch raw formats from `GET /api/grammar?format=ebnf|gbnf|json-schema|descriptor`.

```schemd title="Constrained-decoding Bell pair"
prepare:Q0 "|0\rangle" at (100, 120) #emerald
prepare:Q1 "|0\rangle" at (100, 260) #blue
hadamard:H0 "H" at (260, 120) #purple
cnot:CX0 at (440, 190) #cyan [fit=wires]
measure:M0 "bit_0" at (640, 120) #emerald
measure:M1 "bit_1" at (640, 260) #emerald

Q0.out -> H0.in #emerald [quantum ortho]
H0.out -> CX0.in1 #purple [quantum ortho]
Q1.out -> CX0.in2 #blue [quantum ortho]
CX0.out1 -> M0.in #cyan [quantum ortho]
CX0.out2 -> M1.in #cyan [quantum ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=diagnostics-subpath; eyebrow=02 / Diagnostics; title=Audit failures and label overlaps structurally; example-title=Non-overlapping shunt regulator; example-summary=Explicit label-pos choices keep every value label outside neighboring bodies and orthogonal traces. -->

`@schemd/core/diagnostics` wraps compiler errors and geometry into deterministic, machine-actionable records:

- `SCHEMATIC_DIAGNOSTIC_SUBCODES` enumerates all 41 granular sub-codes (`invalid-port`, `overlap`, `wire-no-route`, `bus-width-mismatch`, `placement-cycle`, …).
- `classifyDiagnostic(input, components)` enriches a single error with `subcode`, typed `data` (such as `validPorts` or component IDs) and an optional `hint`.
- `diagnoseSchematicStructured(source, options)` returns every structured diagnostic in one call without throwing.
- `checkLabelOverlaps(document, fence)` detects `label-label`, `label-component` and `label-wire` collisions using packed Arial widths and suggests a clear `suggestedLabelPos`.
- `auditSchematic(source, options)` runs structured diagnostics, layout, routing, netlist design rules and label-overlap detection in a single call.

```ts
import { auditSchematic } from '@schemd/core/diagnostics';

const report = auditSchematic(source, { bounds: 'auto', title: 'Shunt regulator' });
if (report.ok) {
	console.log(report.rules.length, report.labelOverlaps.length);
} else {
	console.log(report.diagnostics.map((d) => [d.subcode, d.hint]));
}
```

```schemd title="Non-overlapping shunt regulator" labels="value"
source:VS6 "12\,V" at (100, 220) #blue [type=voltage-dc label-pos=left]
resistor:RS6 "820\,\ohm" at (280, 120) #amber [label-pos=top]
junction:JR6 at (450, 120) #cyan [labels=none]
diode:DZ6 "5.1\,V" at (450, 270) #rose [type=zener orientation=up label-pos=right]
port:VR6 "V_\text{reg}" at (640, 120) #emerald [label-pos=right]
ground:GR6 at (280, 390) #blue [labels=none]

VS6.positive -> RS6.in #amber [ortho]
RS6.out -> JR6.node #amber [ortho]
JR6.node -> DZ6.cathode #rose [ortho]
JR6.node -> VR6.in #emerald [ortho marker-end=arrow]
DZ6.anode -> GR6.in #slate [ortho]
VS6.negative -> GR6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=format-subpath; eyebrow=03 / Format; title=Format, materialize and patch DSL; example-title=Patched emitter follower; example-summary=A buffered stage formatted canonically with explicit coordinates and per-part label placement. -->

`@schemd/core/format` turns ASTs and edit lists back into clean, deterministic `schemd` text:

```ts
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource
} from '@schemd/core/format';

const nextSource = patchSchematicSource(source, [
	{ op: 'move-component', id: 'RE6', x: 460, y: 310 },
	{ op: 'set-option', id: 'RE6', key: 'label-pos', value: 'right' }
]);
```

Seven typed operations (`add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection`, `remove-connection`) let automated repair loops fix one declaration at a time while preserving surrounding lines and comments.

```schemd title="Patched emitter follower"
power:VP6 "5 V" at (460, 70) #rose [type=vcc label-pos=top]
port:VIN6 "V_\text{in}" at (120, 190) #blue [label-pos=left]
resistor:RB6 "15 k\Omega" at (280, 190) #amber [label-pos=top]
transistor:Q6 "BC547" at (460, 190) #purple [type=npn label-pos=right]
resistor:RE6 "1 k\Omega" at (460, 330) #amber [orientation=down label-pos=right]
port:VO6 "V_\text{out}" at (660, 260) #emerald [label-pos=right]
ground:GE6 at (460, 460) #blue [labels=none]

VP6.in -> Q6.collector #purple [ortho]
VIN6.out -> RB6.in #blue [ortho]
RB6.out -> Q6.base #amber [ortho]
Q6.emitter -> RE6.in #purple [ortho]
Q6.emitter -> VO6.in #emerald [ortho marker-end=arrow]
RE6.out -> GE6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=endpoints-and-companions; eyebrow=04 / Ecosystem; title=HTTP endpoints, agent docs and companion packages -->

This site serves machine-friendly text and JSON interfaces directly from the installed `@schemd/core` release:

| Route                                      | Format                            | Purpose                                                                                  |
| ------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------- |
| [`/grammar`](/grammar)                     | HTML                              | Interactive explorer for EBNF, GBNF, JSON IR Schema and all 96 math commands             |
| [`/api/grammar`](/api/grammar?format=ebnf) | `text/plain` / `application/json` | Raw downloads via `?format=ebnf\|gbnf\|json-schema\|descriptor`                          |
| `POST /api/verify`                         | `application/json`                | Bounded verification returning design rules, `labelOverlaps` and `structuredDiagnostics` |
| `POST /api/format`                         | `application/json`                | Rate-limited `canonical`, `materialize` and `patch` transforms with audit summary        |
| [`/llms.txt`](/llms.txt)                   | `text/plain`                      | Compact index for LLM crawlers and assistants                                            |
| [`/llms-full.txt`](/llms-full.txt)         | `text/plain`                      | Complete self-contained language reference generated from live core metadata             |
| [`/SKILL.md`](/SKILL.md)                   | `text/markdown`                   | Ready-to-load agent skill with verified examples and repair loop                         |

For higher-level coordinate-free generation and Model Context Protocol integration outside the minimal core compiler, three zero-runtime-dependency companion packages layer on top of these subpaths:

- **`@schemd/json`** validates the structured JSON IR (`validateSchemdJson`), converts both ways (`jsonToSchemd`, `schemdToJson`) and compiles JSON directly (`compileSchemdJson`).
- **`@schemd/layout`** is a deterministic coordinate-free auto-layout (`layoutSchematic`) with longest-path layering, semantic power/ground rails, barycenter crossing reduction, exact Arial spacing and automatic `label-pos` repair.
- **`@schemd/mcp`** is a runtime-agnostic JSON-RPC 2.0 MCP server exposing 10 tools, 5 grammar/schema/UI resources and 3 prompts over stdio or custom transports.

<!-- /schemd-section -->
