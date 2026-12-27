<!-- schemd-doc: id=machine-interfaces; label=Maschinenschnittstellen; title=Verbinden Sie Agenten, Linter und Generatoren; summary=Optionaler Grammatikexport (EBNF, GBNF, JSON IR Schema), 41 Diagnose-Untercodes, Überlappungsprüfung für Beschriftungen, kanonische Formatierung, HTTP-Endpunkte und Begleitpakete.; category=Werkzeugketten verbinden; order=85 -->

`@schemd/core` 1.6.0 liefert drei dedizierte Subpfad-Exporte für Parser, eingeschränkte Decoder, automatisierte Reparaturschleifen und Codegeneratoren. Da jeder hinter einem eigenen Paketexport liegt, fallen für Hosts, die ausschließlich `compileSchematic` aufrufen, null zusätzliche Bundle-Bytes an.

<!-- schemd-section: id=grammar-subpath; eyebrow=01 / Grammatik; title=Exportieren Sie formale EBNF, GBNF und JSON Schema; example-title=Bell-Paar für eingeschränktes Decoding; example-summary=Ein Zwei-Qubit-Bell-Zustand, dessen Syntax, Ports, Mathematiksymbol und Codeblock-Attribute sich vollständig direkt aus @schemd/core/grammar ableiten lassen. -->

`@schemd/core/grammar` leitet jedes Artefakt direkt aus den internen Tabellen des Compilers ab, sodass generierte Prompts und Grammatiken nicht vom Parser abweichen können:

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

`SCHEMATIC_LANGUAGE_DESCRIPTOR` bündelt Codeblock-Attribute (`SCHEMATIC_FENCE_SCHEMA`), Platzierungsformen (`SCHEMATIC_PLACEMENT_SCHEMA`), Verbindungsoptionen (`SCHEMATIC_CONNECTION_SCHEMA`), semantische Farben, Ressourcenlimits, Teilschaltungs-Kopfzeilen, alle 96 Mathematikbefehle (`\text`-, `\mathrm`- und `\rm`-Wrapper sowie Abstands-Escapes) und sämtliche Bauteilschemas in einem einzigen JSON-serialisierbaren Objekt.

Prüfen Sie jedes Artefakt live auf der Seite [Maschinengrammatik](/grammar), laden Sie es dort herunter oder rufen Sie die Rohformate über `GET /api/grammar?format=ebnf|gbnf|json-schema|descriptor` ab.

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

<!-- schemd-section: id=diagnostics-subpath; eyebrow=02 / Diagnosen; title=Prüfen Sie Fehler und Beschriftungsüberlappungen strukturell; example-title=Parallelregler ohne Überlappung; example-summary=Explizite label-pos-Angaben halten jede Wertbeschriftung außerhalb benachbarter Gehäuse und orthogonaler Leiterbahnen. -->

`@schemd/core/diagnostics` verpackt Compilerfehler und Geometrie in deterministische, maschinell verarbeitbare Datensätze:

- `SCHEMATIC_DIAGNOSTIC_SUBCODES` listet alle 41 feingranularen Untercodes auf (`invalid-port`, `overlap`, `wire-no-route`, `bus-width-mismatch`, `placement-cycle`, …).
- `classifyDiagnostic(input, components)` reichert einen einzelnen Fehler um `subcode`, typisierte `data` (etwa `validPorts` oder Bauteil-IDs) und einen optionalen `hint` an.
- `diagnoseSchematicStructured(source, options)` liefert sämtliche strukturierten Diagnosen in einem einzigen Aufruf zurück, ohne eine Ausnahme auszulösen.
- `checkLabelOverlaps(document, fence)` erkennt Kollisionen der Typen `label-label`, `label-component` und `label-wire` anhand kompakter Arial-Breitentabellen und schlägt eine freie `suggestedLabelPos` vor.
- `auditSchematic(source, options)` führt strukturierte Diagnosen, Layout, Leitungsführung, Netzlisten-Entwurfsregeln und Überlappungsprüfung in einem einzigen Aufruf aus.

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

<!-- schemd-section: id=format-subpath; eyebrow=03 / Format; title=Formatieren, materialisieren und patchen Sie die DSL; example-title=Gepatchter Emitterfolger; example-summary=Eine kanonisch formatierte Pufferstufe mit expliziten Koordinaten und bauteilspezifischer Beschriftungsposition. -->

`@schemd/core/format` wandelt ASTs und Bearbeitungslisten wieder in sauberen, deterministischen `schemd`-Quelltext um:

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

Sieben typisierte Operationen (`add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection`, `remove-connection`) ermöglichen es automatisierten Reparaturschleifen, jeweils eine einzelne Deklaration zu korrigieren, während umliegende Zeilen und Kommentare erhalten bleiben.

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

<!-- schemd-section: id=endpoints-and-companions; eyebrow=04 / Ökosystem; title=HTTP-Endpunkte, Agenten-Dokumentation und Begleitpakete -->

Diese Website stellt maschinenfreundliche Text- und JSON-Schnittstellen direkt aus dem installierten `@schemd/core`-Release bereit:

| Route                                      | Format                            | Zweck                                                                                     |
| ------------------------------------------ | --------------------------------- | ----------------------------------------------------------------------------------------- |
| [`/grammar`](/grammar)                     | HTML                              | Interaktiver Explorer für EBNF, GBNF, JSON IR Schema und alle 96 Mathematikbefehle        |
| [`/api/grammar`](/api/grammar?format=ebnf) | `text/plain` / `application/json` | Rohformat-Downloads über `?format=ebnf\|gbnf\|json-schema\|descriptor`                    |
| `POST /api/verify`                         | `application/json`                | Begrenzte Verifikation mit Entwurfsregeln, `labelOverlaps` und `structuredDiagnostics`    |
| `POST /api/format`                         | `application/json`                | Ratenbegrenzte `canonical`-, `materialize`- und `patch`-Transformationen samt Prüfbericht |
| [`/llms.txt`](/llms.txt)                   | `text/plain`                      | Kompakter Index für LLM-Crawler und Assistenten                                           |
| [`/llms-full.txt`](/llms-full.txt)         | `text/plain`                      | Vollständige, eigenständige Sprachreferenz, erzeugt aus den aktuellen Kern-Metadaten      |
| [`/SKILL.md`](/SKILL.md)                   | `text/markdown`                   | Ladefertiger Agenten-Skill mit verifizierten Beispielen und Reparaturschleife             |

Für die übergeordnete koordinatenfreie Generierung und die Integration über das Model Context Protocol außerhalb des schlanken Kern-Compilers setzen drei Begleitpakete ohne Laufzeitabhängigkeiten auf diesen Subpfaden auf:

- **`@schemd/json`** validiert die strukturierte JSON IR (`validateSchemdJson`), konvertiert bidirektional (`jsonToSchemd`, `schemdToJson`) und kompiliert JSON direkt (`compileSchemdJson`).
- **`@schemd/layout`**: deterministisches koordinatenfreies Auto-Layout (`layoutSchematic`) mit Schichtung nach längstem Pfad, semantischen Versorgungs- und Masseschienen, Baryzentrums-Kreuzungsreduktion, exaktem Arial-Abstand und automatischer `label-pos`-Korrektur.
- **`@schemd/mcp`**: laufzeitunabhängiger MCP-Server nach JSON-RPC 2.0 mit 10 Werkzeugen, 5 Grammatik-, Schema- und UI-Ressourcen sowie 3 Prompts über stdio oder benutzerdefinierte Transporte.

<!-- /schemd-section -->
