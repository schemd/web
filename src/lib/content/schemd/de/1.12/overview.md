<!-- schemd-doc: id=overview; label=Schnellstart; title=Einstieg in schemd 1.12.0; summary=Kompilieren Sie domänenübergreifende technische Diagramme in deterministisches, barrierefreies SVG – mit Spannungs- und Stromreferenzen, Symbolen nach IEC 60617, verzögertem Rendering und CSP-sicherer Ausgabe.; category=Erste Schritte; order=10 -->

Korrigierte Elektro-, Digital-, Quanten- und UML-Symbole, optionale Transistorkreise mit `enclosure=none` sowie tief- und hochgestellte Referenzbeschriftungen mit Abstand zum Pfeil. [Neuheiten in 1.12.0 ansehen](/docs/1.12/overview#symbols-1-12).

<!-- schemd-section: id=first-file; draws=js; title=Zuerst eine Datei ausführen; example-title=Spannungsteiler -->

Installieren Sie den Compiler, speichern Sie dies als `draw.mjs` und führen Sie es mit Node.js 24 oder neuer aus. Es schreibt `divider.svg`, das sich in jedem Browser öffnen lässt.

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

Jede Zeile deklariert ein Bauteil oder eine Leitung. Ändern Sie `4.7 kΩ`, führen Sie die Datei erneut aus, und die Zeichnung folgt. Lässt sich eine Zeile nicht zeichnen, nennt der Fehler diese Zeile, und es wird keine Datei geschrieben.

<!-- /schemd-section -->

<!-- schemd-section: id=install; eyebrow=01 / Installation; title=Auf dem Server kompilieren; example-title=Mikrofonvorverstärker; example-summary=Ein Koppelkondensator, ein Bias-Widerstand und ein nichtinvertierender Verstärker mit einer Verstärkung von rund 46. -->

Der Compiler wird über npm installiert und nimmt eine Zeichenkette entgegen. Er benötigt weder ein DOM noch Schriftartdateien und lässt sich daher während eines Builds oder innerhalb eines Request-Handlers ausführen. Auch ein Browser-Worker oder ein Test kann ihn aufrufen.

```ts
import { compileSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="1000x640" title="Microphone preamplifier"')!;
const { svg, document, metrics, sourceMap, routing } = compileSchematic(source, fence);
```

Ein Durchlauf liefert mehrere Ergebnisse zurück. `svg` ist die Zeichnung und `document` das validierte Modell dahinter. `metrics` erfasst den Kompilierungsaufwand, `sourceMap` verknüpft jedes Bauteil und jede Leitung mit der Zeile ihrer Deklaration, und `routing` gibt Auskunft über den Aufwand des Routers. Das Modell wird niemals durch erneutes Parsen des SVG rekonstruiert.

Diese Abbildung zeigt einen Mikrofonvorverstärker. Ein Kondensator blockiert den Gleichspannungsanteil (DC) des Mikrofons, ein 100-kΩ-Widerstand hält den Verstärkereingang auf Massepotenzial, und der Verstärker hebt das Signal auf Line-Pegel an. Da die Schaltung als Topologie deklariert ist, lässt sich rechnerisch über sie urteilen. Eine nichtinvertierende Verstärkerstufe besitzt eine Verstärkung von

$$
A_v = 1 + \frac{R_F}{R_G}
$$

und ergibt mit $R_F = 100\,\text{k}\Omega$ und $R_G = 2.2\,\text{k}\Omega$ rund 46 beziehungsweise 33 dB. Das passt zu einem dynamischen Mikrofon, dessen Ausgangssignal wenige Millivolt beträgt.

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

Die beiden Knotenpunkte `NB` und `NF` tragen keine Beschriftungen und zeigen daher lediglich ihren Namen. Jede Leitung, die auf sie trifft, läuft geradewegs in den Verbindungspunkt, da ein Knotenpunkt-Bauteil gezielt die Stelle festlegt, an der Leitungen zusammengeführt werden.

<!-- /schemd-section -->

<!-- schemd-section: id=migrate; release=true; eyebrow=02 / Migration; title=Auf das Schema von 1.3 wechseln; example-title=Zweistufige RC-Kette; example-summary=Zwei RC-Glieder in Reihe, wobei Knotenpunkte und Masse ohne Beschriftung bleiben. -->

Version 1.3.0 hat weder neue Syntax eingeführt noch eine Zeichnung verändert. Der unten erwähnte Patch 1.3.1 korrigiert lediglich die Polaritätssymbole von Quellen. In 1.3.0 wurde jedes Dokument aus 1.2 zu exakt denselben Bytes kompiliert: Der 270 Dokumente umfassende Korpus des Compilers war byte-identisch zu 1.2.0, und der Kompilierungspfad behielt seine Größe bei.

Neu in 1.3 ist eine maschinenlesbare Sprachbeschreibung für Werkzeuge. `@schemd/core/schema` führt jeden Bauteiltyp mit seinen Optionen auf und nennt für jede Option den Typ, die zulässigen Werte beziehungsweise den Wertebereich sowie den Standardwert:

```ts
import { SCHEMATIC_COMPONENT_SCHEMAS, describeComponentPorts } from '@schemd/core/schema';

SCHEMATIC_COMPONENT_SCHEMAS.mux.options.find((option) => option.name === 'inputs');
// { name: 'inputs', type: 'integer', min: 1, max: 32, default: 2, defaultsByType: { demux: 1 } }

describeComponentPorts('mux', { type: 'demux' });
// ['in1', 'out1', 'out2', 'select', 'enable']
```

Ein Editor kann anzeigen, welche Optionen ein Bauteiltyp akzeptiert, ohne eine Tabelle von Hand zu pflegen. Diese Aufstellung kann auch nicht veralten, da ein Test im Compiler sie für jeden Bauteiltyp und jede Option gegen den Parser absichert. Da Ports von Optionen abhängen, fragt `describeComponentPorts` direkt den Parser ab. Das Schema liegt in einem separaten Einstiegspunkt, sodass ein Host, der lediglich kompiliert, es niemals laden muss. Weitere Details bietet die [Bauteilreferenz](/docs/1.12/component-reference#schema).

Wenn Sie von 1.1 migrieren, gelten weiterhin die [Hinweise zu 1.2](/docs/1.2/overview#migrate): Ein Bauteil kann ohne Beschriftung deklariert werden und zeichnet dann ausschließlich sein Bauteilkennzeichen.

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

Beide Knotenpunkte und die Masse sind ohne Beschriftung deklariert. Die maßgeblichen Größen – die beiden Widerstandswerte und die beiden Kapazitäten – sind damit die einzigen Beschriftungen auf dem Blatt.

<!-- /schemd-section -->

<!-- schemd-section: id=draft-and-auto; release=true; title=1.4: Automatisch vermessene Blätter und Entwurfsplatzierung; example-title=Entworfener RC-Tiefpass; example-summary=Weder Zeichenflächen-Abmessungen noch Bauteilkoordinaten sind angegeben – der Compiler ordnet jedes Bauteil anhand seiner Leitungen an und vermisst das Blatt darum herum. -->

Version 1.4.0 beseitigt zwei Arten von Schreibaufwand beim Entwerfen einer Schaltung. Die erste betrifft die Zeichenfläche: Wenn `bounds` im Codeblock-Header (`schemd title="..."`) oder im Optionsobjekt weggelassen oder als `bounds="auto"` angegeben wird, verläuft die Leitungsführung auf einer offenen Zeichenfläche, und `compileSchematic` liefert `sheet: { x, y, width, height }` zurück – vermessen mit einem Randabstand von 24 Einheiten um jedes Bauteil, jede Beschriftung, jede Leitung und jede Leitungsbeschriftung.

Die zweite betrifft die Position einzelner Bauteile: Eine Deklaration darf `at (x, y)` weglassen, etwa `resistor:R1 "10 k\Omega" #amber`. Eine deterministische Absenkung per Breitensuche platziert dann jedes solche Bauteil in Quellreihenfolge anhand seiner Leitungen. Manuell positionierte Bauteile bleiben unverändert an ihrem Platz. Jede abgeleitete Koordinate wird in `placements` gemeldet.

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

Ein Dokument mit expliziten `bounds` und Koordinaten wird zu exakt denselben Bytes kompiliert wie unter 1.3.1. Die Geschwindigkeits- und Größenkennzahlen für 1.5.0 finden Sie auf der Seite [Leistung](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=labels-and-math; release=true; title=1.5: Deklarative Beschriftungen und erweiterte Mathematiknotation; example-title=Spannungsteiler-Referenz mit selektiven Beschriftungen; example-summary=Auf Codeblock-Ebene unterdrückt labels="value" Standard-Bauteilkennzeichen auf dem gesamten Blatt, während einzelne Bauteile Sichtbarkeit und Seitenposition zusammen mit erweiterter TeX-Mathematik überschreiben. -->

Ab Version 1.5.0 legen Sie fest, welche Texte ein Nicht-UML-Bauteil zeichnet und auf welcher Seite sie stehen. Die Angabe `labels="value"` im `schemd`-Codeblock-Header (oder `labels: 'value'` in den Compiler-Optionen) gilt für das gesamte Blatt mit den Modi `both`, `value`, `id` und `none`. Einzelne Nicht-UML-Bauteile können diesen Standard mit `[labels=...]` überschreiben und ihren sichtbaren Text mit `[label-pos=auto|top|bottom|left|right]` versetzen. UML-Bauteiltypen lehnen beide Optionen ab, und `@schemd/core/schema` weist sie in jedem Nicht-UML-Schema aus. Ausgeblendete Beschriftungen überspringen die Textvermessung, beanspruchen keinen Sperrbereich im Router, verkleinern Blätter mit `bounds="auto"` und erzeugen keine `<text>`-Elemente.

Die integrierten mathematischen Beschriftungen wachsen zugleich ohne externe TeX-Laufzeitumgebung von 23 auf 96 Befehle: alle 49 griechischen Befehle, 35 weitere Symbole aus Elektrotechnik, Physik und Quanteninformatik, aufrechte Text-Wrapper (`\text{...}`, `\mathrm{...}`, `\rm{...}`) im Fließtext oder unmittelbar nach `_` und `^` sowie Abstands-Escapes (`\,`, `\;`, `\:`, `\ `). Die Seite [Mathematische Beschriftungen](/docs/1.12/math-labels) dokumentiert den vollständigen Satz.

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

Hier aktiviert `R1` erneut `labels=both`, Knotenpunkt und Masse blenden mit `labels=none` jeglichen Text aus, `R2` verschiebt seinen Widerstandswert auf die rechte Seite, und `V_\text{in}` sowie `V_{\mathrm{out}}` formatieren aufrechte Indizes mit feinem Abstand und `\ohm`.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-5-1; release=true; title=1.5.1: Schnellere Leitungsführung und ein um ein Drittel kleineres npm-Paket -->

Version **1.5.1** ist ein reines Leistungs-, Build-Ausgabe- und Paketierungs-Update auf Basis von 1.5.0. Grammatik, öffentliche APIs, erzeugte SVG-Bytes, Routing-Berichte, Source Maps und Schemas bleiben unverändert, sodass jedes Dokument aus 1.5.0 identisch kompiliert wird und dieser Patch die Dokumentation von 1.5 teilt.

- **Schnellere Leitungsführung und Anordnung:** Die warme Kompilierung beschleunigt sich gegenüber 1.5.0 um den Faktor 1,15× bis 1,57× (beispielsweise sinkt ein Raster mit 10.000 Bauteilen von 115,12 ms auf 73,38 ms und dichtes 16×16-Routing von 2,23 ms auf 1,64 ms) dank eines gepackten `Uint16Array`-Router-Rasters, eines Einzelleitungs-Schnellpfads in `routeUnit`, verzögerter Achseninitialisierung, wiederverwendeter Puffer für räumliche Abfragen, zusammengeführter Hindernis-Buckets, vertikaler Filterung innerhalb von `sweep` sowie Einzelplatz-Caches im Renderer.
- **Kleinerer `dist/`-Verzeichnisbaum:** Aus dem Register abgeleitete Schemas und Regelcodes sowie präzisere explizite Rückgabetyp-Annotationen entfernen 5 weitere interne `.d.ts`-Dateien und reduzieren `dist/` von 202.278 auf 192.448 Bytes (von 37 auf 32 Dateien, −4,9 %).
- **Um ein Drittel kleinere npm-Installation:** `CHANGELOG.md` (94.795 Bytes) verbleibt für GitHub Releases und diese Website im Stammverzeichnis des Repositorys und wird nicht mehr in das npm-Tarball gepackt. Die veröffentlichte Installationsgröße sinkt entpackt von 309.870 auf 205.303 Bytes (−33,7 %, von 41 auf 35 Dateien) und gepackt von 109,9 kB auf 73.691 Bytes (−33,0 %).

Alle Bundle-Größen und Warm-Median-Messwerte stehen auf der Seite [Leistung](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=machine-subpaths; release=true; title=1.6: Optionale Grammatik, strukturierte Diagnosen und kanonische Formatierung; example-title=Geprüfte Sallen-Key-Tiefpassstufe; example-summary=Ein aktives Filter mit Einzelversorgung, dessen Beschriftungspositionen und kanonische Formatierung geprüft werden können, ohne das Compiler-Bundle um ein einziges Byte zu vergrößern. -->

Version **1.6.0** hält die minifizierten Bundles des Haupt-Compilers, des Gesamtpakets und des Schemas bei **+0 B** (zusammen mit einer Korrektur des regulären Ausdrucks für `subcircuit`-Header in `src/parser.ts` auf lineare Laufzeit, die die akzeptierte Syntax und die Korpus-SVGs byte-identisch belässt) und exportiert drei eigenständige Subpfade für Werkzeuge und automatisierte Arbeitsabläufe:

- **`@schemd/core/grammar`** (`3.725 B` gzip / `3.235 B` brotli-11) exportiert `SCHEMATIC_LANGUAGE_DESCRIPTOR`, `SCHEMATIC_MATH_COMMANDS` (alle 96 gegen `parseMathLabel` abgesicherten Symbole), Schemas für Header, Platzierung und Verbindungen, `buildSchemdEbnf()`, `buildSchemdGbnf()` (für eingeschränktes Decoding) sowie `buildSchemdJsonSchema()` (Draft 2020-12 JSON IR). Alle vier Artefakte können Sie direkt unter [`/grammar`](/grammar) ansehen oder herunterladen.
- **`@schemd/core/diagnostics`** (`4.145 B` gzip / `3.656 B` brotli-11) exportiert `SCHEMATIC_DIAGNOSTIC_SUBCODES` (36 typisierte Untercodes), `classifyDiagnostic()`, `diagnoseSchematicStructured()`, die rein geometrische Überlappungsprüfung `checkLabelOverlaps()` (`label-label`, `label-component` und `label-wire` samt `suggestedLabelPos`) sowie `auditSchematic()` in einem Aufruf.
- **`@schemd/core/format`** (`2.934 B` gzip / `2.640 B` brotli-11) exportiert `formatSchematicDocument()`, `formatComponentDeclaration()`, `formatConnectionDeclaration()`, `materializePlacements()` (friert Entwurfs- oder Relativpositionen in explizite `at (x, y)`-Koordinaten ein) und `patchSchematicSource()` (gezielte semantische Änderungen ohne fehleranfällige Regex-Eingriffe).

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

Siehe [Maschinenschnittstellen](/docs/1.12/machine-interfaces) für die vollständige API-Nutzung, HTTP-Endpunkte (`/api/grammar`, `/api/verify`, `/api/format`) sowie Dokumente zur Agenten-Erkennung (`/llms.txt`, `/llms-full.txt`, `/SKILL.md`).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-6-1; release=true; title=1.6.1: Räumliche Indizierung, L-Shot-Routing und kleinere Bundles -->

Version **1.6.1** ist ein reines Leistungs-, Register-Deduplizierungs- und Chunk-Konsolidierungs-Update über 1.6.0. Grammatik, öffentliche APIs, erzeugte SVG-Bytes, Routing-Berichte, Source Maps und Schemas bleiben unverändert, sodass jedes Dokument aus 1.6.0 identisch kompiliert wird (`270/270` Korpus-Dokumente und `380/380` erweiterte Paritäts-Hashes stimmen byte-identisch überein) und dieser Patch die Dokumentation von 1.6 teilt.

- **Quadratische Durchläufe entfernt:** Zweidimensionale `Buckets`-Indizierung ersetzt `O(F²)`-Sehnenprüfungen und `sweep()` in `src/layout.ts`, lineare Durchläufe in `src/draft.ts` sowie paarweise Vergleiche in `checkLabelOverlaps`, während `fitComponents` Verbindungen nach Endpunkten vorindiziert und `auditSchematic` bei gültigem Quelltext nur einen einzelnen Parse-Durchlauf ausführt (`bezier200` 37,5×, `labelOverlaps1000` 33,4×, `line1000` 17,2×, `fit100` 4,06×, `draft300` 2,98×, `audit-dense16` 2,24×).
- **Schnellere orthogonale Leitungsführung:** `src/route.ts` ergänzt einen exakten 1-Knick-L-Shot (`end === 3 - dir`), vereinheitlicht mit dem geraden Durchschuss über `shoot()` sowie inkrementellem Raster-Fortschritt (`dense-16x16-routing` 1,32×, `simple-rc` 1,22×, `maximum-512-components` 1,15× in `benchmark.mjs`; warm `bus12` 1,57×, `bus32` 1,32×, `grid10k` 1,25×).
- **Kleinere Bundles, Subpfade und Tarballs:** Sämtliche Messwerte für Haupt-Bundle, Schema und optionale Subpfade fallen gegenüber 1.6.0 bei Minifizierung, gzip-9 und brotli-11 (`grammar` −21,3 %, `format` −14,9 %, `diagnostics` −9,1 %, `schema` −5,2 % minifiziert), `@schemd/core/netlist` importiert den Layout-Chunk nicht mehr, und eine abgestufte Rolldown-Chunk-Konsolidierung fasst interne Compiler-Module in `_core.js` zusammen (`dist/`: `225.231 B` / 39 Dateien, −3,0 %; npm-Tarball: `84.726 B` gepackt / `239.237 B` entpackt / 42 Dateien).

Alle Bundle-Größen und Warm-Median-Messwerte stehen auf der Seite [Leistung](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=iec-and-csp; release=true; title=1.7: Norm IEC 60617, Schaltersymbole und CSP-sicheres eigenständiges SVG; example-title=IEC-Verriegelung mit Taster und geschlossenem Schalter; example-summary=Ein blattweiter Schaltplan nach IEC 60617 mit rechteckigen Widerständen, einem Öffner-Taster, einem geschlossenen SPST-Schalter und einer expliziten IEEE-Überschreibung. -->

Version **1.7.0** integriert internationale Zeichnungsnormen und eigenständige Exporte für strikte CSP-Richtlinien in den Kern-Compiler – weiterhin ohne Laufzeitabhängigkeiten:

- **Zeichnungsnormen auf Blattebene und pro Bauteil (`standard="ieee|iec"`):** Setzen Sie `standard="iec"` im Markdown-Codeblock-Header (Attribute werden in beliebiger Reihenfolge akzeptiert und Duplikate zurückgewiesen) oder übergeben Sie `{ standard: 'iec' }` an `compileSchematic` / `parseSchematic`. Jeder `resistor` wird in allen sechs Varianten (`fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`) mit einem 52×20 großen IEC-Rechteckkörper gerendert, und jedes klassische Logikgatter wechselt zur Notation nach IEC 60617, während explizite bauteilbezogene Überschreibungen wie `standard=ieee` über `@schemd/core/format` und über `structuredClone`-Worker-Grenzen hinweg erhalten bleiben.
- **Unterscheidbare Schalter- und Tastersymbole:** `switch` ergänzt `type=spst-closed` (geschlossener Schaltarm am Kontaktanschlag) sowie `type=pushbutton-nc` (waagerechter Öffner-Stößel unterhalb der Kontakte) und wertet `type=pushbutton` zu einem eigenständigen Schließer-T-Stößel oberhalb der Kontakte auf, ohne Anschlusskoordinaten zu verändern.
- **Eigenständiges reines `<svg>`, benutzerdefiniertes `<desc>` und CSP-sichere `palette`:** Übergeben Sie `standalone: true`, um `<figure>`/`<figcaption>` auszulassen, `description` (bis zu 2.048 UTF-16-Codeeinheiten vor dem XML-Escaping) zum Überschreiben von `<desc>` sowie `palette: 'light' | 'dark' | Record<string, string>` (`SCHEMATIC_PALETTES`), um Präsentationsattribute `color="#..."` und native `text-anchor`-Attribute ganz ohne `<style>`-Tags und ohne Inline-Attribute `style=` unter `style-src 'none'` auszugeben.
- **Korrekturen für Zuverlässigkeit und Geschwindigkeit:** Behebt sich selbst kreuzende orthogonale Leitungsführungen (`#30`) mittels räumlicher `Buckets`-Prüfung für lange mäandernde Leitungen, entfernt Zeichenketten-Schlüssel je Kreuzung für einen um 30 % schnelleren Kreuzungsraster-Durchlauf unter JavaScriptCore (`bun`, `#31`), vereinheitlicht die vertikalen Ausdehnungen passiver Bauteile und Dioden über alle Varianten hinweg, korrigiert die Klassifizierung von `component-out-of-bounds` in `@schemd/core/diagnostics` und behebt die Apostroph-Dekodierung von `&#39;` in einem Durchgang in `@schemd/core/decompile`.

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

Informationen zu `standalone`, `palette` und `description` finden Sie unter [Ausgabemodi](/docs/1.12/output-modes#standalone-csp); die vollständige Paketfamilie (`@schemd/layout`, `@schemd/json`, `@schemd/mcp`, `@schemd/circuitikz`) entdecken Sie unter [Pakete](/packages).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-7-1; release=true; title=1.7.1: schlankeres A*-Routing und kleineres Compiler-Bundle -->

Version **1.7.1** ist ein reines Leistungs- und Bundle-Größen-Patch auf Basis von 1.7.0. Grammatik, öffentliche APIs, ausgegebene SVG-Bytes und TypeScript-Deklarationen bleiben unverändert (`270/270` Korpusdokumente und `30.000/30.000` zufällig erzeugte Routing-Layouts stimmen Byte für Byte mit 1.7.0 überein), sodass dieses Patch dieselbe 1.7-Dokumentation teilt.

- **Verschlankter A\*-Router:** Bottom-up-Absenken nach Floyd mit verzögerten `f`-Vergleichen reduziert Vergleiche in der Prioritätswarteschlange, ein erweiterter `hotSt`-Direktpfad überspringt Warteschlangen-Operationen, wenn ein Nachfolger bereits an der Spitze steht, und eine redundante Wiederholungssuche entfällt.
- **Besseres Tree-Shaking und kleineres Compiler-Bundle:** `/* @__PURE__ */`-Annotationen auf `COMPONENT_KINDS`, `QUANTUM_GATE_KINDS` und `SCHEMATIC_LIMITS` erlauben Anwendungen, die nur `compileSchematic` importieren, ungenutzte Register wegzulassen. Gegenüber 1.7.0 schrumpft das Compiler-Bundle um 534 Bytes minifiziert (`126.695 B`), 147 Bytes gzip (`48.963 B`, 189 B unter dem Budget) und 79 Bytes brotli-11 (`42.888 B`).
- **Schlankerer Renderer und Parser:** Der Renderer überspringt das Sammeln von Markern bei Diagrammen ohne Leitungen, und der Parser spart eine zweite Map-Abfrage beim Lesen von Bauteiloptionen ein.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-1; release=true; title=1.8.1: portabler Freigabevertrag, Grammatikparität und kleineres Paket -->

Um eine andere Implementierung mit **1.8.1** zu vergleichen, lade [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json) und die [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json.sha256) herunter. Der Vertrag umfasst 114 Bauteiltypen, 277 Anschlussbeispiele (davon 220 mit Aliasnamen) und 14 Testfälle für die Konnektivität und alle acht Diagnosekategorien.

- Für Markdown gibt `SCHEMATIC_FENCE_SCHEMA` nun die vom Parser vorgegebene Grenze von 512 Zeichen für `title` an.
- Für JSON IR begrenzt `buildSchemdJsonSchema()` das Feld `title` weiterhin auf 256 Zeichen.

Das entpackte npm-Paket ist von 248.177 auf 240.524 Byte geschrumpft. Alle 16 öffentlichen Einstiegspunkte bleiben erhalten.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-2; release=true; title=1.8.2: schnelleres Parsen, schnellere Raumindex-Abfragen und schlankere Layout-Prüfungen -->

Version **1.8.2** ist ein reines Leistungs-Update gegenüber 1.8.1. Erzeugtes SVG, Diagnosen, alle 16 öffentlichen Einstiegspunkte und sämtliche Bundle-Budgets bleiben unverändert.

- **Verzögertes Zeilen-Scanning in `src/parser.ts`:** Verzichtet auf `split('\n')`, solange `subcircuit` nicht vorkommt, und legt `SourceLine`-Objekte nur dort an, wo Spannen, Verbindungen oder relative Platzierungen benötigt werden.
- **Einzelzellen-Schnellpfad in `src/route.ts`:** `Buckets.query` überspringt Epochenmarkierung, Deduplizierung und Sortierung bei Abfragen über eine einzige Zelle.
- **Schlankere Layout- und Source-Map-Helfer:** `insideBox` nutzt einen Schnellpfad für `junction`-Bauteile mit effektivem `labels='none'`, unverdrahtete Pin-Hindernisse umgehen `inflate(spanOf(...))`, und `compileSchematic` überspringt die redundante Dokumentprüfung über `buildSourceMap`.

Auf `darwin-arm64` (Node `v26.13.1`, verschachtelte A/B-Mediane gegenüber `1.8.1` bei byte-identischen SVGs) sinkt `vertical-stack-8000` von 9,943 ms auf 8,260 ms (16,9 % schneller), `maximum-512` von 0,700 ms auf 0,636 ms (9,1 % schneller), `dense-16x16` von 1,783 ms auf 1,694 ms (5,0 % schneller) und `serpentine` von 2,116 ms auf 2,094 ms (1,1 % schneller). Alle Bundle-Werte stehen auf der Seite [Performance](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=inductors-and-transformer; release=true; title=1.9: Feste Induktivitäten nach IEC 60617 und vierpoliger Transformator; example-title=Galvanisch getrennter IEC-Filter mit Zweispulen-Transformator; example-summary=Die blattweite Norm IEC 60617 stellt die feste Induktivität L1 als gefüllten Balken dar, während L2 eine explizite IEEE-Überschreibung behält und der Transformator T1 Primär- und Sekundärwicklung trennt. -->

Version **1.9.0** ergänzt feste Induktivitäten nach IEC 60617 und einen eigenen vierpoligen Zweispulen-`transformer`, während bestehende zweipolige Deklarationen wie `inductor [type=coupled|transformer]` unverändert bleiben:

- **Feste Induktivitäten nach IEC 60617-04-03-01 (`inductor [standard=iec]`):** `standard="iec"` im Codeblock-Header (oder `standard=iec` an einer festen `inductor`-Deklaration) zeichnet in jeder Ausrichtung einen 52×16 großen gefüllten Rechteckkörper, konsistent mit `resistor [standard=iec]` über `bounds="auto"`, CSP-sicheres `palette`-Rendering, `@schemd/core/format` und `@schemd/core/decompile`. Explizite `[standard=ieee]`-Überschreibungen bleiben auf IEC-Blättern erhalten. Gekoppelte und zweipolige Transformator-Induktivitäten (`type=coupled|transformer`) weisen `standard=iec` beim Parsen ab und melden diese Einschränkung über `valuesByType` in `SCHEMATIC_COMPONENT_SCHEMAS.inductor`.
- **Additiver vierpoliger `transformer`-Bauteiltyp:** Stellt die kanonischen Anschlüsse `primary-in`, `primary-out`, `secondary-in` und `secondary-out` mit `core=iron|air` (Standard `iron`) sowie `dots=none|same|opposite` (Standard `none`) in allen vier Ausrichtungen bereit. Primär- und Sekundärwicklung bleiben in `buildNetlist`, `verifyNetlist` und `describeSchematic` galvanisch getrennt.
- **Portabler Release-Vertrag v1.9.0:** Laden Sie [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json) und die zugehörige [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json.sha256) für 115 Bauteiltypen und 19 Konformitätsvektoren herunter.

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

<!-- schemd-section: id=voltage-and-current; release=true; title=1.10: Spannungspolarität und Stromrichtung; example-title=Kondensator, der über einen Widerstand geladen wird; example-summary=Die beiden roten Markierungen legen die Vorzeichen der Ladegleichung fest. -->

Version **1.10.0** ergänzt zwei Deklarationen. `voltage across A.port -> B.port` kennzeichnet den ersten Anschluss als positiv, und `current along A.port -> B.port` zeigt zum zweiten. Keine von beiden verändert die Netzliste oder die Leitungsführung, daher ergibt ein 1.9-Dokument dieselben Bytes.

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

In dieser Schaltung legen die beiden Markierungen die Vorzeichen in $i_C = C\,\mathrm{d}v_C/\mathrm{d}t$ fest. [Spannungen und Ströme](/docs/1.12/references) erklärt die Optionen und die Fehler.

- Der Compiler sucht einen Platz, an dem eine Markierung weder Bauteil noch Leitung noch Text verdeckt. `checkLabelOverlaps` führt die Markierungen auf, die noch etwas verdecken.
- `patchSchematicSource` entfernt die Ströme einer Verbindung zusammen mit dieser Verbindung.
- `@schemd/core/diagnostics` hat 41 Untercodes, fünf mehr als bisher. `limits.maxAnnotations` erlaubt standardmäßig 512 Referenzen.
- `SCHEMATIC_GRAMMAR_VERSION` ist nun 2, und `@schemd/json` 0.2.0 überträgt Referenzen zwischen JSON und schemd.
- Der [Release-Vertrag](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json) umfasst 115 Bauteiltypen und 21 Konformitätsvektoren. Seine [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json.sha256) wird mit ihm veröffentlicht.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-10-1; release=true; title=1.10.1: ein kleineres npm-Paket -->

Version **1.10.1** verkleinert das npm-Paket. Grammatik, öffentliche Funktionen und Typen sowie die Zeichnungen sind dieselben wie in 1.10.0, daher teilt sich dieser Patch die Dokumentation von 1.10.

- Das entpackte Paket schrumpft von `260.277 B` auf `246.729 B` und der Download von `92.780 B` auf `89.312 B`.
- Die README auf npm ist kürzer. Ihre längeren Beispiele und die Hinweise zur Migration stehen jetzt im [Leitfaden für Autoren](https://github.com/schemd/core/blob/main/docs/guide.md).
- [`schemd-core` 0.3.1](/docs/rust/0.3/getting-started), der Compiler für Rust, folgt dieser Version und zeichnet Spannungs- und Stromreferenzen.
- Der [Release-Vertrag](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json) unterscheidet sich von dem zu 1.10.0 nur in der Versionsnummer. Seine [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json.sha256) wird mit ihm veröffentlicht.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; release=true; title=1.11: Leitungen treffen sich an einem Prüfpunkt -->

Version **1.11.0** ändert, wie ein Prüfpunkt gezeichnet wird. Die Grammatik ist dieselbe wie in 1.10, ebenso die Netzliste jedes Dokuments. Eine gespeicherte Zeichnung mit einem verdrahteten Prüfpunkt kann anders aussehen. Vergleichen Sie solche Zeichnungen daher beim Umstieg.

- Leitungen zu einem Prüfpunkt treffen sich von jeder Seite in seiner Mitte. In früheren Versionen hatte sein Anschluss `node` ein Anschlussstück nach links, und eine Leitung zu einem Bauteil auf der rechten Seite musste umkehren. [Prüfpunkte](/docs/1.12/nets#test-points) zeigt ein Beispiel.
- Bauteilkennzeichen und Beschriftung stehen rechts oberhalb des Kreises, wie bei einem Knotenpunkt. `label-pos=top` setzt beide wieder über den Kreis.
- Ein Bauteil neben einem Prüfpunkt hält seinen Abstand zu diesem Text ein und kann daher weiter entfernt stehen als zuvor. Auf einem Blatt mit festen `bounds` ist Text, der über den rechten Rand reichen würde, ein Fehler, und die Meldung nennt eine passende Position.
- Vier Leitungen haben an einem Prüfpunkt je eine eigene Seite, und eine fünfte schließt neben dem Kreis an ihr Netz an. Fünf Leitungen, die alle dort mit einer Pfeilspitze enden, sind ein Fehler, wie an einem Knotenpunkt.
- Einige Dokumente, die zuvor fehlschlugen, werden nun kompiliert. Für wenige dicht belegte Dokumente gibt es keinen Leitungsweg mehr.
- Ist eine Verbindung zweimal angegeben, ändert die Reihenfolge der beiden Zeilen die Zeichnung nicht mehr.
- [`schemd-core` 0.4.0](/docs/rust/0.4/differences#upgrade), der Compiler für Rust, folgt dieser Version.
- Der [Release-Vertrag](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json) unterscheidet sich von dem zu 1.10.1 nur in der Versionsnummer. Seine [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json.sha256) wird mit ihm veröffentlicht.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-11-1; release=true; title=1.11.1: schnellere Kompilierung und ein kleineres Paket -->

Version **1.11.1** kompiliert und zeichnet schneller. Grammatik, öffentliche Funktionen und Zeichnungen sind dieselben wie in 1.11.0, daher teilt sich dieser Patch die Dokumentation von 1.11.

- Einlesen, Leitungsführung und SVG-Ausgabe benötigen weniger Zeit. Der Benchmark des Projekts misst auf einem Blatt mit 512 Bauteilen das 1,3-Fache der Geschwindigkeit von 1.11.0 und beim wiederholten Zeichnen einer Schaltung mit Referenzen das 1,72-Fache.
- Das entpackte Paket schrumpft von `247.041 B` auf `245.250 B`. [Leistung](/docs/1.12/performance#budgets) nennt die Größe jedes Bundles.
- [`schemd-core` 0.4.1](/docs/rust/0.4/getting-started) für Rust wurde für 1.11.0 erstellt. Keine Zeichnung hat sich geändert, daher stimmt er weiterhin überein.
- Der [Release-Vertrag](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json) unterscheidet sich von dem zu 1.11.0 nur in der Versionsnummer. Seine [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json.sha256) wird mit ihm veröffentlicht.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols-1-12; release=true; title=1.12: korrigierte Symbole, optionale Transistorkreise und freie Referenzbeschriftungen -->

Version **1.12.0** korrigiert die Symbolgrafiken in allen vier Familien, ergänzt `enclosure=none` für Transistoren und hält Indizes von Referenzbeschriftungen frei von ihren Pfeilen. Anschlüsse, Aliase, Leitungswege und Netzlisten bleiben unverändert, gespeicherte SVGs ändern sich jedoch.

- Mit `enclosure=none` lassen sich alle acht Transistortypen ohne Kreis zeichnen. `enclosure=circle` bleibt der Standard; `TRANSISTOR_ENCLOSURES` und `TransistorEnclosure` werden exportiert.
- Alle acht Transistortypen zeigen die korrekte Polarität: BJT und IGBT tragen den Pfeil am Emitter, JFET am Gate, und MOSFETs zeigen einen segmentierten Kanal mit Source-Substrat-Verbindung.
- Elektrosymbole wurden für Thermistoren, Potentiometer, LEDs, Fotodioden, LDRs, Wechselstromquellen, Schalter, Relais, SCRs, Varaktoren, TRIACs und gepolte Kondensatoren korrigiert.
- Beschriftungen in IEC-Gattern bleiben beim Drehen aufrecht, Text in Gattern, Blöcken und Messgeräten erhält im eingebetteten CSS keine Kontur mehr, Tri-State-Enable-Leitungen schließen an und Schmitt-Puffer zeigen eine Hysterese.
- Quantenleitungen enden an hohlen Symbolen (`prepare`, negative Steuerung, `delay`, `cphase` mit `P`, breitere `controlled`-Zielkästen); einadrige `delay`- und `barrier`-Elemente behalten mit `fit=wires` ihre Höhe.
- UML-Deployment-Kästen (`node`, `device`, `execution`) zeigen drei verbundene Flächen innerhalb ihrer Grenzen, `package` trägt die Lasche oben links, Symbole in `component`/`artifact` bleiben oberhalb des Titels und `partition` lässt Platz für den Namen.
- Tiefgestellte Zeichen über einem `voltage`- oder `current`-Pfeil und hochgestellte Zeichen darunter rücken vom Pfeil ab, und `checkLabelOverlaps` bzw. `side=auto` erkennen Leitungen in dieser Lücke.
- `snapshotSchematic` folgt den gezeichneten Leitungen nun in jedem Beschriftungsmodus.
- [`schemd-core` 0.5.0](/docs/rust/0.5/differences#upgrade), der Compiler für Rust, folgt dieser Version.
- Der [Release-Vertrag](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json) ergänzt die Option `enclosure` bei Transistoren über 115 Bauteilarten und 21 Konformitätsvektoren. Seine [SHA-256-Prüfsumme](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json.sha256) wird mit ihm veröffentlicht.

<!-- /schemd-section -->

<!-- schemd-section: id=limitations; eyebrow=03 / Grenzen; title=Lesen Sie dies, bevor Sie einer fehlerfreien Kompilierung vertrauen; example-title=Enable-Leitung über einen Adressbus; example-summary=Eine Enable-Leitung überbrückt drei Adressleitungen, während eine Querverbindung im Adressnetz sie mit Verbindungspunkten zusammenschaltet. -->

Ein erfolgreich kompiliertes Dokument ist eine Zeichnung, die der Compiler platzieren und verdrahten konnte. Es ist keine Zusicherung, dass die Schaltung elektrisch funktioniert. Ein solches Werkzeug versagt vor allem dann, wenn es etwas Fehlerhaftes mit scheinbarer Sicherheit darstellt; dieser Abschnitt benennt daher klar, wo diese Verlässlichkeit endet.

- `verifyNetlist` ist eine rein strukturelle Prüfung und nicht mehr. Sie wendet feste Regeln auf ein flaches Verbindungsmodell an und beweist weder analoges Verhalten noch Timing, Impedanz oder quantenmechanische Gültigkeit. Ein fehlerfreies Ergebnis bedeutet lediglich, dass keine Regel angeschlagen hat.
- Die Leitungsführung arbeitet heuristisch und innerhalb fester Grenzen. Jedes Netz wird einmal auf einem Kanalraster in einer Reihenfolge verlegt, die sich ausschließlich aus der Geometrie ergibt und niemals aus der Deklarationsreihenfolge. Verbleibende Konflikte werden anschließend in einer begrenzten Anzahl von Runden ausgehandelt. Dadurch landen die Leitungen in üblichen Fällen dort, wo auch ein technischer Zeichner sie setzen würde – ein Beweis für globale Optimalität besteht jedoch nicht. Ist ein Dokument für das Raster zu dicht, wird es abgelehnt und die Fehlermeldung benennt die Leitung, die nicht verlegt werden konnte.
- Eine Beschriftung sitzt am festen Anker ihres Bauteils und berücksichtigt keine Nachbarn. Auf einem eng belegten Blatt kann sie ein anderes Bauteil oder eine Leitung überdecken; Bauteile sollten daher mindestens um eine Beschriftungsbreite voneinander entfernt stehen. `@schemd/core/diagnostics` exportiert `checkLabelOverlaps`, um solche Kollisionen rein geometrisch zu erkennen und eine freie `label-pos` vorzuschlagen.
- Mehrere mit Pfeilspitzen versehene Leitungen, die an einem Pin zusammenlaufen, können diesen von bis zu vier Seiten erreichen. Eine Pfeilspitze endet niemals auf einem Knotenpunkt, sodass jede Pfeilverbindung ihren eigenen Pfad bis zum Pin behält.
- Zwei Leitungen desselben Netzes können gelegentlich einen Abschnitt gemeinsam nutzen. Eine umfangreiche Zufallssuche fand dies zweimal unter 8.000 Anordnungen, wobei die Zeichnung weiterhin elektrisch korrekt verband.
- Ein Bauteil mit `fit=wires` wird vor dem Anpassen platziert. Die relative Platzierung bemisst es nach seiner noch nicht angepassten Grundform, sodass benachbarte Bauteile Raum für dessen Ausdehnung benötigen.
- Das zugrunde liegende Modell ist flach. Teilschaltungen werden in reguläre Bauteile aufgelöst, bevor irgendeine nachfolgende Stufe das Dokument liest; Netzliste, SVG und Decompiler sehen alle diese flach aufgelöste Zeichnung. Es gibt weder Unterblätter noch Ports zwischen mehreren Seiten, und eine Schaltungssimulation wird ebenfalls nicht angeboten.
- `describeSchematic` beschreibt die Konnektivität und benennt bewusst keinen Schaltungstyp. Es gibt wieder, was die Netzliste belegt – nicht, welchem Zweck die Schaltung dient.
- Die veröffentlichten Leistungskennzahlen sind Warm-Mediane auf einer einzelnen Maschine. Mit `bun run benchmark` ermitteln Sie die Werte für andere Hardware.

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

Die Enable-Leitung gehört zu einem anderen Netz und überbrückt daher jede Adressleitung, die sie kreuzt. Die Querverbindung gehört hingegen zum Adressnetz selbst: Ihre Kreuzungen sind derselbe Leiter, der auf sich selbst trifft, und jeder Schnittpunkt wird mit einem Verbindungspunkt markiert.

<!-- /schemd-section -->
