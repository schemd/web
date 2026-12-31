---
name: schemd
description: Write, layout, verify, and repair deterministic electrical, digital, quantum, and UML diagrams using @schemd/core (1.11.1).
---

# schemd Authoring & Verification Skill

Use this skill whenever generating or editing engineering diagrams targeting `schemd` (`@schemd/core@1.11.1`, docs v1.11).

## Authoring rules

1. **Always prefer `bounds="auto"`** (or omit `bounds`) so the compiler sizes the sheet to hold every part, wire, and label.
2. **Prefer `[ortho]` on electrical and digital wires** so the PathFinder router avoids obstacles, adds junction dots on multi-terminal nets, and inserts bridge arcs at crossings. Use `[line]` for straight quantum rails.
3. **Do not invent pixel math when relations or drafting work.** Use `right-of`, `left-of`, `above`, `below` (with `by 140..180` for label room), `aligned-y with REF.port at ownPort`, `fit=wires` for multi-track blocks/CNOTs, or omit coordinates entirely to let the draft pass or `@schemd/layout` place them.
4. **Check exact port names before wiring.** Passives use `in`/`out`; two-winding `transformer` uses `primary-in`/`primary-out`/`secondary-in`/`secondary-out`; diodes use `anode`/`cathode`; sources use `positive`/`negative`; grounds/power use `in`; junctions/testpoints use `node`; BJT transistors use `base`/`collector`/`emitter`; FETs use `gate`/`drain`/`source`; op-amps use `positive`/`negative`/`out`/`v+`/`v-`; ICs use their declared pin names.
5. **Factor repeated blocks into `subcircuit ... { ... expose ... }`** so that no declaration is written twice.
6. **Avoid label crowding.** Leave at least 140 units horizontally between labelled parts, or adjust with `label-pos=top|bottom|left|right` and `labels=value|id|none`.
7. **Escape backslashes carefully** in JavaScript/JSON strings (`"1 k\\Omega"` in JS → `"1 k\Omega"` in `.schemd`).

## Verification & self-repair loop

Never present an unverified schematic when `@schemd/core` or `@schemd/mcp` is available:

1. Run `auditSchematic(source, { bounds: "auto", title })` from `@schemd/core/diagnostics` (or `POST /api/verify`, or `schemd_diagnose` via MCP).
2. If any structured diagnostic fires, switch on `subcode` and fix the exact `line:column` reported:
   - `invalid-port` → read `data.validPorts` (or call `describeComponentPorts(kind, options)`) and replace with a valid canonical port.
   - `overlap` → move the colliding component using `patchSchematicSource` (`move-component`) or increase the `by` gap.
   - `wire-no-route` / `wire-against-body` → increase spacing by 40–80 units or orient the part so pins face each other.
   - `wire-route-intersects` → switch `[line]` to `[ortho]`.
3. Once zero compiler diagnostics remain, inspect `audit.rules` and `audit.labelOverlaps`. For any overlap with `suggestedLabelPos`, apply `{ op: "set-option", id, key: "label-pos", value: suggestedLabelPos }` via `patchSchematicSource` (from `@schemd/core/format` or `POST /api/format`).
4. Use `formatSchematicDocument` or `materializePlacements` when freezing drafted coordinates into explicit `at (x, y)` positions.
5. Keep `verifyNetlist` free of `shorted-supply`, `width-mismatch`, `domain-mismatch`, and unintended `unconnected-component` warnings.

## Canonical examples

```schemd bounds="auto" title="RC low-pass filter"
source:VIN "V_{in}" at (80, 140) #blue [type=voltage-ac]
resistor:R1 "1 k\Omega" right-of VIN by 160 #amber
junction:VOUT "V_{out}" right-of R1 by 160 #cyan
capacitor:C1 "100 nF" below VOUT by 120 #cyan [orientation=down label-pos=right]
ground:GND below C1 by 80 #slate [label-pos=bottom]

VIN.positive -> R1.in #blue [ortho]
R1.out -> VOUT.node #amber [ortho]
VOUT.node -> C1.in #cyan [ortho]
C1.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

```schemd bounds="auto" title="Bell state preparation"
prepare:Q0 "|0\rangle" at (80, 100) #purple
prepare:Q1 "|0\rangle" at (80, 200) #purple
hadamard:H0 "H" right-of Q0 by 120 #purple
cnot:CX "CNOT" at (440, 150) #purple [fit=wires]
measure:M0 at (620, 100) #cyan
measure:M1 at (620, 200) #cyan

Q0.out -> H0.in #purple [line quantum]
H0.out -> CX.in1 #purple [line quantum]
Q1.out -> CX.in2 #purple [line quantum]
CX.out1 -> M0.in #cyan [line quantum]
CX.out2 -> M1.in #cyan [line quantum]
```

## Full reference

- Compact index: https://schemd.johnowolabiidogun.dev/llms.txt
- Complete 115-kind table, math symbols & sub-codes: https://schemd.johnowolabiidogun.dev/llms-full.txt
- Live EBNF / GBNF / JSON Schema: https://schemd.johnowolabiidogun.dev/grammar (`GET https://schemd.johnowolabiidogun.dev/api/grammar?format=ebnf|gbnf|json-schema|descriptor`)
- Machine interfaces guide: https://schemd.johnowolabiidogun.dev/docs/1.11/machine-interfaces
- Docs: https://schemd.johnowolabiidogun.dev/docs/1.11/overview
- Guides for the JSON, layout, CircuiTikZ, MCP, SPICE, KiCad and Rust packages: listed in https://schemd.johnowolabiidogun.dev/llms.txt
