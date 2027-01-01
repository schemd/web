<!-- schemd-doc: id=component-reference; label=Bauteil-API; title=Setzen Sie jedes 1.12-Primitiv gezielt ein; summary=Vollständige Bauteilfamilien, Varianten, Optionen, semantische Ports und kanonische Ausrichtungen.; category=Diagramme erstellen; order=40 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Eine Referenz zeigt jedes Primitiv isoliert; das Verdrahten jedes Beispiels würde das dargestellte Symbol verdecken. -->

Jede Bauteilfamilie mit einer Ausrichtung verwendet standardmäßig `orientation=right`. Ein Knoten, der in jeder Richtung identisch aussieht, wie `junction`, weist diese Option direkt zurück. Aliase werden weiterhin akzeptiert, doch die Namen in diesen Tabellen sind diejenigen, die der Compiler ausgibt. Ein Alias wird auf seinen kanonischen Anschluss umgeschrieben, bevor nachgelagerte Verarbeitungsschritte ihn sehen; daher müssen sich Host-Anwendungen an genau diesen Namen orientieren. Jeder Bauteiltyp akzeptiert eine Deklaration ohne Beschriftung; ein solches Bauteil zeichnet allein sein Bauteilkennzeichen. Ab 1.5.0 akzeptiert jeder Nicht-UML-Bauteiltyp außerdem `labels=both|value|id|none` und `label-pos=auto|top|bottom|left|right`, deklariert in `SCHEMATIC_COMPONENT_SCHEMAS` und exportiert als `SCHEMATIC_LABEL_MODES` sowie `SCHEMATIC_LABEL_POSITIONS`; UML-Bauteiltypen weisen beide Optionen zurück. Zu jedem Bauteiltyp gibt es auf dieser Website zudem ein [Datenblatt](/components), das unmittelbar aus der eigenen Beschreibung des Compilers erzeugt wird.

<!-- schemd-section: id=electrical; eyebrow=01 / Elektrotechnik; title=Quellen, Verbindungen, Schaltorgane und Messgeräte; example-title=Relais-Lüfteransteuerung -->

| Bauteiltyp              | `type`-Varianten                                                                                                   | Stabile Ports                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `source`                | `voltage-dc`, `voltage-ac`, `voltage-pulse`, `current-dc`, `current-ac`, `battery`, `vcvs`, `vccs`, `ccvs`, `cccs` | `negative`, `positive`; gesteuerte Quellen ergänzen `control-positive`, `control-negative` |
| `junction`, `testpoint` | keine                                                                                                              | `node`                                                                                     |
| `connector`             | keine                                                                                                              | `in`, `out`                                                                                |
| `power`                 | `vcc`, `vdd`, `vss`, `positive`, `negative`                                                                        | `in`                                                                                       |
| `switch`                | `spst`, `spdt`, `pushbutton`, `relay`                                                                              | `in`, `out`; SPDT: `common`, `normally-open`, `normally-closed`; Relais: `coil1`, `coil2`  |
| `protection`            | `fuse`, `breaker`                                                                                                  | `in`, `out`                                                                                |
| `amplifier`             | `opamp`, `comparator`, `instrumentation`                                                                           | `positive`, `negative`, `out`, `v+`, `v-`                                                  |
| `resonator`             | `crystal`, `ceramic`                                                                                               | `in`, `out`                                                                                |
| `meter`                 | `voltmeter`, `ammeter`                                                                                             | `in`, `out`                                                                                |
| `load`                  | `lamp`, `motor`, `speaker`, `buzzer`                                                                               | `in`, `out`                                                                                |

Ab **Version 1.3.1** markiert die lange Platte einer Batterie den Anschluss `positive`. Spannungsquellen (`voltage-dc`, `vcvs`, `ccvs`) setzen `+` an `positive` und `−` an `negative`; Pfeile von Stromquellen (`current-dc`, `vccs`, `cccs`) zeigen gemäß der SPICE-Konvention für den Strom durch eine Quelle von `positive` nach `negative`. Die Quellen-Aliase lauten `in = negative` und `out = positive`. Diese Symboldarstellungen sind in jeder Ausrichtung korrigiert; Anschlusskoordinaten und Verbindungen bleiben unverändert. Die [Migrationshinweise zum Patch](/docs/1.3/overview#patch-1-3-1) erläutern, wie gespeicherte SVGs aktualisiert werden.

```schemd bounds="1040x430" title="Relay fan drive"
connector:J7 "48 V" at (90, 150) #slate
protection:FU7 "fuse" at (270, 150) #amber [type=fuse]
switch:K7 "relay" at (470, 150) #cyan [type=relay]
meter:V7 "V" at (670, 150) #purple [type=voltmeter]
load:M7 "fan" at (870, 150) #emerald [type=motor]
testpoint:TP7 at (470, 330) #cyan

J7.out -> FU7.in #purple [line]
FU7.out -> K7.in #blue [line]
K7.out -> V7.in #cyan [line]
V7.out -> M7.in #emerald [line marker-end=arrow]
K7.coil1 -> TP7.node #cyan [ortho]
```

Ein Relais vereint zwei Stromkreise in einem Symbol. `in` und `out` führen den Lastkreis, während `coil1` und `coil2` den Steuerkreis führen, der den Kontakt schließt; daher benötigt ein Relais niemals ein zweites Bauteil, um darzustellen, wodurch es geschaltet wird. Das obige Relais schaltet den Lüfter, und sein Anschluss `coil1` ist an einen Prüfpunkt herausgeführt. Dieser Prüfpunkt trägt keine Beschriftung, da ihn bereits das Bauteilkennzeichen eindeutig benennt. Seit 1.11 steht sein Text rechts oberhalb des Kreises, und Leitungen erreichen die Mitte [von jeder Seite](/docs/1.12/nets#test-points).

<!-- /schemd-section -->

<!-- schemd-section: id=passives-semiconductors; eyebrow=02 / Elektrotechnik; title=Passive Bauteile und Halbleitervarianten; example-title=Fünf weitere Varianten -->

Passive Bauteile nutzen einheitlich `in` und `out`, während Dioden `anode` und `cathode` bereitstellen. Ein Transistor wird bei einem BJT über `base` und bei einem FET oder IGBT über `gate` angesteuert. Seine übrigen Anschlüsse sind `collector` und `emitter` beziehungsweise `drain` und `source`.

| Bauteiltyp    | Varianten                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `resistor`    | `fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`                                       |
| `capacitor`   | `fixed`, `variable`, `polarized`                                                                            |
| `inductor`    | `fixed` (`standard=ieee\|iec`), `coupled`, `transformer` (nur `standard=ieee`)                              |
| `transformer` | `core=iron\|air`, `dots=none\|same\|opposite`; `primary-in`, `primary-out`, `secondary-in`, `secondary-out` |
| `diode`       | `standard`, `schottky`, `zener`, `led`, `photodiode`, `varactor`, `scr`, `triac`                            |
| `transistor`  | `npn`, `pnp`, `nmos`, `pmos`, `njfet`, `pjfet`, `nigbt`, `pigbt`; `enclosure=circle\|none`                  |
| `port`        | optional `width=1..256`; `in`, `out`                                                                        |
| `ground`      | `signal`, `earth`, `chassis`; `in`                                                                          |

```schemd bounds="1040x430" title="Five further variants"
resistor:RH9 "trim" at (100, 150) #rose [type=rheostat]
capacitor:CV9 "tuning" at (290, 150) #cyan [type=variable orientation=down]
inductor:L9 "10 \mu H" at (480, 150) #purple [standard=iec]
transformer:T9 "2:1" at (670, 150) #cyan [core=iron dots=same]
transistor:QG9 "p-IGBT" at (860, 150) #emerald [type=pigbt orientation=up enclosure=none]
```

Eine Variante ändert lediglich das Schaltzeichen und niemals den Port-Vertrag. Ein Rheostat und ein Festwiderstand werden beide von `in` nach `out` verdrahtet. Der Wechsel von dem einen zum anderen erfordert daher nur die Änderung eines einzigen Wortes, ohne neue Verdrahtung.

<!-- /schemd-section -->

<!-- schemd-section: id=digital; eyebrow=03 / Digitaltechnik; title=Logik, sequenzielle Blöcke und explizite Busse; example-title=Datenpfad eines Chargenzählers -->

Die klassischen Logikgatter sind `and`, `or`, `not`, `nand`, `nor`, `xor` und `xnor`. Sie verwenden die indizierten Ports `in1..inN` sowie `out1..outN` und akzeptieren `standard=ieee|iec`.

| Bauteiltyp           | `type`-Varianten                                                        | Stabile Sonder-Ports                                              |
| -------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `buffer`             | `plain`, `tristate`, `tristate-inverter`, `schmitt`, `schmitt-inverter` | `in1`, `out1`; Tristate-Varianten ergänzen `enable`               |
| `logic`              | `high`, `low`, `unknown`, `high-z`                                      | `out`                                                             |
| `clock`              | keine                                                                   | `out`                                                             |
| `flipflop`           | `sr-latch`, `d-latch`, `d`, `jk`, `t`                                   | `q`, `nq`, `preset`; variantenspezifische Eingänge (siehe unten)  |
| `mux`                | `mux`, `demux`                                                          | indizierte Daten-Ports, `select`, `enable`                        |
| `encoder`, `decoder` | keine                                                                   | indizierte Ein- und Ausgänge                                      |
| `register`           | keine                                                                   | `in`, `in2…`, `out`, `out2…`, `clock`, `enable`, `clear`; `width` |
| `counter`            | keine                                                                   | indizierter Ausgang, `clock`, `enable`, `clear`                   |
| `adder`              | `half`, `full`                                                          | indizierte Ein- und Ausgänge                                      |
| `comparator`         | keine                                                                   | `in1`, `in2`, `gt`, `eq`, `lt`                                    |
| `bus`                | `tap`, `splitter`, `joiner`                                             | `bus`, `tap` oder indizierte Abzweige; `width=2..256`             |

Jeder Anschluss eines Digitalblocks besitzt einen eigenen Steckplatz. Dateneingänge liegen links und Ausgänge rechts. Takt (`clock`), Freigabe (`enable`) und Auswahl (`select`) liegen unten, `preset` und `clear` oben, und zu jedem Anschluss wird eine eigene Anschlussleitung gezeichnet. Jeder Block außer `buffer`, `logic` und `clock` akzeptiert [`fit=wires`](/docs/1.12/fit), womit seine linken und rechten Anschlüsse an ihren Leitungen ausgerichtet werden. Ein Flipflop akzeptiert ausschließlich die Buchstaben seiner eigenen Variante:

| Variante   | Eingänge | Unten    | Oben              |
| ---------- | -------- | -------- | ----------------- |
| `d`        | `d`      | `clock`  | `preset`, `clear` |
| `t`        | `t`      | `clock`  | `preset`, `clear` |
| `jk`       | `j`, `k` | `clock`  | `preset`          |
| `sr-latch` | `s`, `r` | `enable` | `preset`          |
| `d-latch`  | `d`      | `clock`  | `preset`          |

`j` an einem D-Flipflop wird unter Angabe seiner Zeilennummer zurückgewiesen. In Version 0.8 wurde es auf dem ersten Eingang direkt über `d` gezeichnet.

```schemd bounds="1140x460" title="Batch counter datapath"
port:PULSE "pulses" at (80, 130) #emerald
buffer:SH7 "clean" at (280, 130) #cyan [type=schmitt]
counter:CT7 "count" at (500, 150) #amber
port:LIM "limit" at (80, 330) #amber
comparator:CM7 "N = limit" at (760, 250) #purple
port:DONE "batch ok" at (1040, 250) #emerald

PULSE.out -> SH7.in1 #blue [digital ortho]
SH7.out1 -> CT7.clock #amber [digital ortho]
CT7.out1 -> CM7.in1 #amber [digital ortho]
LIM.out -> CM7.in2 #amber [digital ortho]
CM7.eq -> DONE.in #emerald [digital ortho marker-end=arrow]
```

Ein Komparator liefert drei Ausgänge (`gt`, `eq` und `lt`), wo ein einzelner boolescher Wert die Richtung verbergen würde. Ein Datenpfad, der erkennen muss, in welche Richtung ein Schwellenwert überschritten wurde, benötigt daher kein zweites Logikgatter. Hier folgt das Chargensignal dem Ausgang `eq` und wechselt somit auf High, sobald der Zählerstand den Grenzwert erreicht.

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=04 / Quantenschaltungen; title=Benannte Gatter, zweispuriges CNOT, mehrspurige Operatoren und klassische Ergebnisse; example-title=Gesteuerte Phase mit Auslesung -->

Die Einzel-Qubit-Gatter sind `hadamard`, `qgate`, `xgate`, `ygate`, `zgate`, `sgate`, `sdg`, `tgate`, `tdg`, `sx`, `phase`, `rx`, `ry`, `rz` und `ugate`. Sie verwenden `in` und `out`, und `qgate` akzeptiert die Detailzeilen `parameter`, `phase` und `matrix`.

| Bauteiltyp                                                          | Stabile Ports und Optionen                                                                                                                                                |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cnot`                                                              | Steuerspur `in1`, `out1`; Zielspur `in2`, `out2`; ältere Aliase `in`, `out`, `control`, `target` bleiben gültig; `fit=wires`                                              |
| `measure`                                                           | `in`, `out`, `classical`                                                                                                                                                  |
| `reset`                                                             | `in`, `out`                                                                                                                                                               |
| `prepare`                                                           | `out`                                                                                                                                                                     |
| `control`                                                           | `in`, `out`, `control`; `control=positive`, `negative` oder `classical`                                                                                                   |
| `swap`, `cz`, `cphase`, `toffoli`, `controlled`, `barrier`, `delay` | indizierte Ports `inN`, `outN`, `controlN`, `targetN`; begrenzte `wires`, `controls`, `targets`; `fit=wires`; der vertikale Anschluss der untersten Spur zeigt nach unten |
| `classical-bit`                                                     | `in`, `out`                                                                                                                                                               |
| `classical-register`                                                | `in`, `out`, `width=2..256`                                                                                                                                               |

`cnot` besitzt stets genau zwei durchgehende Qubit-Spuren. Eine zusammengesetzte Schaltung sollte die indizierten Durchgangs-Ports verwenden. `control` und `target` adressieren die Markierungspositionen, aus Kompatibilitätsgründen sowie für Interaktionsmetadaten. `initial` und `final` gehören zu UML-Zustands- und Aktivitätsdiagrammen und kennzeichnen keine Grenzen von Quantenzuständen. Eine Quantenspur beginnt mit `prepare` und endet mit `measure` oder mit einem System-`port`, wenn sie ungemessen bleibt.

```schemd bounds="1000x400" title="Controlled phase with readout"
prepare:P0 "|+\rangle" at (80, 120) #emerald
prepare:P1 "|1\rangle" at (80, 280) #cyan
cphase:CP7 "CP" at (400, 200) #purple [fit=wires]
measure:MX7 "M_x'" at (680, 120) #cyan
classical-bit:CB7 "c_0" at (880, 120) #emerald

P0.out -> CP7.in1 #amber [quantum ortho]
P1.out -> CP7.in2 #blue [quantum ortho]
CP7.out1 -> MX7.in #amber [quantum ortho]
MX7.classical -> CB7.in #cyan [classical line marker-end=arrow]
```

Die Spuren sind indiziert und durchgehend. `inN` tritt ein, `outN` tritt aus, und der Operator erstreckt sich über alle Spuren hinweg. `measure` ist die einzige Stelle, an der eine Quantenspur klassisch wird. Deshalb speist sein Port `classical` das klassische Bit, während `out` das Qubit weiterführen würde.

`cnot` ist der zweispurige Spezialfall derselben Regel und zugleich derjenige, der am häufigsten falsch notiert wird. Das Gatter besitzt genau zwei durchgehende Spuren. Das Steuer-Qubit tritt an `in1` ein und verlässt das Gatter unverändert an `out1`; das Ziel-Qubit tritt an `in2` ein und tritt an `out2` aus. Die älteren Namen `control` und `target` werden weiterhin auf die Markierungspositionen aufgelöst. Eine zusammengesetzte Schaltung sollte dennoch die indizierten Durchgangs-Ports verwenden, da die Netzliste und die Metadaten im `full`-Modus genau diese Anschlüsse führen. Ohne [`fit=wires`](/docs/1.12/fit) liegen die Spuren 18 Einheiten auseinander; mit dieser Option liegen sie exakt auf den Qubit-Leitungen, wie im folgenden Beispiel gezeigt.

```schemd bounds="920x360" title="Fitted CNOT, both qubits set"
prepare:HC "|1\rangle" at (100, 100) #emerald
prepare:HT "|1\rangle" at (100, 270) #cyan
cnot:CX at (460, 185) #purple [fit=wires]
port:HOC "ctrl" at (790, 100) #emerald
port:HOT "target out" at (790, 270) #emerald

HC.out -> CX.in1 #amber [quantum ortho]
HT.out -> CX.in2 #blue [quantum ortho]
CX.out1 -> HOC.in #amber [quantum ortho]
CX.out2 -> HOT.in #amber [quantum ortho marker-end=arrow]
```

<!-- /schemd-section -->

<!-- schemd-section: id=uml; eyebrow=05 / UML; title=Struktur-, Verteilungs-, Aktivitäts-, Zustands- und Interaktionsknoten; example-title=Interaktion bei der Dokumentationsbereitstellung -->

Der UML-Katalog umfasst drei Gruppen.

- Die Strukturtypen sind `class`, `interface`, `provided-interface`, `required-interface`, `enumeration`, `datatype`, `object`, `component`, `component-port`, `artifact`, `node`, `device`, `execution`, `system`, `package` und `note`.
- Die Verhaltenstypen sind `actor`, `usecase`, `state`, `action`, `decision`, `merge`, `fork`, `join`, `activity-final`, `flow-final`, `object-node`, `send-signal`, `receive-signal` und `partition`.
- Die Interaktions- und Zustandstypen sind `lifeline`, `activation`, `destruction`, `fragment`, `interaction`, `gate`, `found`, `lost`, `choice`, `state-junction`, `history`, `entry`, `exit`, `terminate`, `region`, `initial` und `final`.

Rechteckige Knoten mit veränderbarer Größe akzeptieren begrenzte Werte für `width` und `height`. Klassenähnliche Knoten akzeptieren zusätzlich `stereotype`, `attributes` und `operations`. Ihre Ports heißen `left`, `right`, `top` und `bottom`.

Die Beziehungen sind `association`, `dependency`, `generalization`, `realization`, `aggregation`, `composition`, `message`, `synchronous`, `asynchronous`, `return`, `control-flow`, `object-flow`, `assembly`, `delegation`, `transition`, `include` und `extend`.

```schemd bounds="1000x540" title="Documentation deploy interaction"
lifeline:CI7 "pipeline" at (220, 270) #emerald [width=170 height=400]
lifeline:PG7 "Pages host" at (620, 270) #blue [width=170 height=400]
artifact:ST7 "site/" at (880, 420) #emerald [width=170 height=80]

CI7.right90 -> PG7.left90 #purple [line synchronous label="deploy(1.3.0)"]
PG7.left180 -> CI7.right180 #amber [line return dashed label="200 OK"]
CI7.right270 -> PG7.left270 #cyan [line asynchronous label="invalidate cache"]
ST7.left -> PG7.right350 #purple [ortho dependency label="build output"]
```

Eine Lebenslinie stellt `leftNN` und `rightNN` bereit und platziert damit einen Port exakt `NN` Einheiten unterhalb ihrer Oberkante. Auf diese Weise sitzen drei Nachrichten auf drei exakt festgelegten Höhen, ohne dass eine Layout-Engine darüber entscheidet, und das Build-Artefakt trifft bei genau 350 Einheiten auf den Host.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; eyebrow=06 / Daten; title=Lesen Sie dieselben Fakten als Daten -->

Jede Tabelle auf dieser Seite lässt sich auch direkt aus dem Compiler auslesen. Seit Version 1.3 exportiert `@schemd/core/schema` das Objekt `SCHEMATIC_COMPONENT_SCHEMAS`, das zu jedem Bauteiltyp seine Bauteilfamilie und seine Optionen bereitstellt. Jede Option besitzt einen Typ, der festlegt, welche Werte sie akzeptiert:

| Typ                 | Bedeutung                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------ |
| `enum`              | die zulässigen Werte, der Standardwert und typabhängige Einschränkungen (`valuesByType`)                     |
| `integer`, `number` | der Wertebereich, der Standardwert sowie jeder Standardwert, der vom `type` des Bauteils abhängt             |
| `text`              | die minimale und maximale Zeichenkettenlänge                                                                 |
| `pins`              | die maximale Pin-Anzahl je Seite, das Muster, dem ein Pin-Name entsprechen muss, sowie unzulässige Pin-Namen |
| `rows`              | die maximale Zeilenanzahl und die maximale Zeilenlänge                                                       |

Ein Bauteiltyp, der eine von mehreren Optionen verlangt, führt diese in `requiresOneOf` auf, so wie ein IC seine vier Seiten. Ein Paar, das nicht gemeinsam auftreten darf, steht in `conflicts`, wie etwa `fit` und `orientation`.

Ports hängen von den jeweiligen Optionen ab und werden daher niemals manuell gepflegt. `describeComponentPorts(kind, options)` fragt beim Parser die Anschlüsse ab, die ein Bauteil mit diesen Optionen besitzt, und eine ungültige Option wirft denselben `SchematicSyntaxError` wie ein Dokument.

```ts
import { describeComponentPorts } from '@schemd/core/schema';

describeComponentPorts('switch', { type: 'spdt' });
// ['common', 'normally-open', 'normally-closed']
```

Das Schema ist keine zweite Wahrheitsquelle, die auseinanderlaufen könnte. Ein Test im Compiler prüft den Parser für jeden Bauteiltyp und jede Option: Jeder deklarierte Wert muss kompilieren, jeder Wert unmittelbar jenseits einer deklarierten Grenze muss fehlschlagen, jede nicht deklarierte Option muss fehlschlagen, und jeder deklarierte Standardwert muss exakt dasselbe zeichnen wie das Weglassen der Option. Die [Bauteil-Datenblätter](/components) auf dieser Website werden aus genau denselben Daten erzeugt.

<!-- /schemd-section -->
