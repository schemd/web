<!-- schemd-doc: id=grammar; label=Grammatik; title=Verwenden Sie die strikte 1.12-Grammatik; summary=Platzieren Sie typisierte Knoten, wählen Sie IEEE- oder IEC-Zeichnungsnormen, steuern Sie Beschriftungen, verbinden Sie validierte semantische Ports und exportieren Sie EBNF/GBNF/JSON Schema.; category=Diagramme erstellen; order=20 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Grammatikfragmente zeigen jeweils eine einzelne Deklaration. -->

<!-- schemd-section: id=declarations; eyebrow=01 / Knoten; title=Deklarieren Sie ein begrenztes Bauteil pro Zeile; example-title=Vertikale Zener-Referenz; example-summary=Die Ausrichtung dreht die Geometrie, während die Port-Namen unverändert bleiben. -->

Jedes Bauteil wird in einer eigenen Zeile deklariert:

```text
kind:ID "label" at (x, y) #color [options]
```

Bezeichner unterscheiden zwischen Groß- und Kleinschreibung, und jeder Bezeichner wird zu einem Schlüssel in der Source-Map. Eine unbekannte, wiederholte oder für den Bauteiltyp unzulässige Option führt zu einem Kompilierungsfehler mit einsbasierter Zeilennummer.

Seit Version 1.2 kann die Beschriftung in Anführungszeichen entfallen. `junction:JZ at (380, 360) #cyan` ist eine vollständige Deklaration, und das Bauteil zeichnet allein sein Bauteilkennzeichen. Ein leeres Paar Anführungszeichen bleibt weiterhin ein Fehler, da eine inhaltslose Beschriftung schlicht weggelassen werden sollte. Seit 1.5 kann ein Codeblock-Header `labels="both|value|id|none"` als Standardwert für das Blatt festlegen, und jede Nicht-UML-Deklaration darf `labels=both|value|id|none` sowie `label-pos=auto|top|bottom|left|right` setzen (UML-Bauteiltypen lehnen beide Optionen ab). Seit 1.6 wird die vollständige maschinenlesbare Grammatik (EBNF, GBNF, JSON IR Schema sowie der 96-Befehle-Deskriptor) über `@schemd/core/grammar` exportiert und steht live unter [`/grammar`](/grammar) zur Verfügung. Seit 1.7 akzeptiert `parseSchematicFence` die Attribute `bounds`, `title`, `labels` und `standard="ieee|iec"` in beliebiger Reihenfolge und weist doppelte Attribute zurück; `standard="iec"` wendet die Notation nach IEC 60617 auf jeden `resistor`, jedes klassische Logikgatter und (seit 1.9) jede feste `inductor`-Deklaration an, sofern sie nicht in der Bauteilzeile überschrieben wird (`[standard=ieee]`). Gekoppelte und zweipolige Transformator-Induktivitäten bleiben in IEEE-Form und lehnen `standard=iec` ab.

`orientation` akzeptiert ausschließlich `right`, `down`, `left` oder `up`. Ein Bauteil, das durch keine Drehung verändert wird (etwa ein `junction`), lehnt diese Option unmittelbar ab. Eine Drehung bewegt die Geometrie als Ganzes: das Gehäuse, die Ports, deren nach außen gerichtete Normalen, das Kollisionsrechteck und die Routing-Korridore. Das Port-Vokabular dreht sich niemals mit. Eine vertikale Diode wird weiterhin von `anode` zu `cathode` verdrahtet, und eine vertikale Quelle besitzt nach wie vor `positive` und `negative`. Das Drehen eines Symbols erfordert daher niemals ein Umschreiben der umliegenden Verbindungen.

```schemd bounds="800x720" title="Vertical Zener reference"
source:VS "9 V" at (380, 90) #emerald [type=voltage-dc orientation=down]
resistor:RZ "1.2 k\Omega" at (380, 240) #blue [orientation=down]
junction:JZ at (380, 360) #cyan
diode:DZ "4.7 V" at (380, 490) #rose [type=zener orientation=up]
port:REF "V_{ref}" at (660, 360) #emerald
ground:GZ at (380, 640) #slate

VS.positive -> RZ.in #purple [ortho]
RZ.out -> JZ.node #amber [ortho]
JZ.node -> DZ.cathode #rose [ortho]
JZ.node -> REF.in #emerald [ortho marker-end=arrow]
DZ.anode -> GZ.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=connections; eyebrow=02 / Leitungen; title=Verbinden Sie semantische Ports und Signaldomänen; example-title=Vieradriger Umkehrbus; example-summary=Jede Bahn muss jede andere kreuzen, wobei jedes Netz einmal in einer aus der Geometrie abgeleiteten Reihenfolge geroutet wird. -->

Eine Verbindung besteht aus zwei Anschlüssen, die durch einen Pfeil verknüpft werden:

```text
A.port -> B.port #color [options]
```

Eine Leitungsführung ist `line`, `bezier` oder `ortho`. Die Signaldomänen sind `electrical`, `digital`, `quantum` und `classical`. Eine Abweichung der Busbreite wird bereits vor dem Layout abgewiesen, sodass sie niemals als scheinbar plausibler Fehler gezeichnet wird.

`net=NAME` verleiht einer Gruppe von Segmenten eine gemeinsame Identität. Segmente, die exakt denselben `component.port` teilen, verbinden sich automatisch, sodass jeder Abzweig eines `junction.node` zum selben Netz gehört. Ein Name kann ebenso Segmente zusammenführen, die einander nie berühren. Alle Segmente eines Netzes müssen in Signaldomäne und Breite übereinstimmen, und zwei unterschiedliche Namen an einem gemeinsamen Anschluss sind ein Fehler. Ein unbenanntes Netz erhält dennoch eine stabile Identität (`$1`, `$2` und so weiter in Quelltextreihenfolge) und erscheint im AST, in der Source-Map sowie im Attribut `data-net-id` des SVG im Modus `full`.

Berührung auf dem Blatt bedeutet stets elektrischen Kontakt in der Schaltung. Getrennte Netze berühren sich nie: Wo sich zwei Netze kreuzen, trägt der vertikale Abschnitt eine Brücke. Kreuzen sich Leitungen desselben Netzes, bilden sie einen gemeinsamen Knoten und erhalten einen Verbindungspunkt. Bauteilgehäuse dürfen an einer Kante aneinandergrenzen, sich jedoch niemals überlappen. Eine `line`- oder `bezier`-Leitung, die durch den Anschluss eines anderen Bauteils verläuft, wird abgewiesen, da sie als Verbindung gelesen würde. Die Seite [Netze und Knotenpunkte](/docs/1.12/nets) erläutert jede einzelne Regel.

Ein Umkehrbus ist der anspruchsvollste Test für den Router, da jede Bahn jede andere kreuzen muss:

```schemd bounds="880x570" title="Four-lane reversal bus"
port:W0 "B_0" at (100, 110) #cyan [width=1]
port:W1 "D_1" at (100, 230) #blue [width=1]
port:W2 "D_2" at (100, 350) #amber [width=1]
port:W3 "D_3" at (100, 470) #emerald [width=1]
port:Z0 "Z_0" at (780, 470) #rose [width=1]
port:Z1 "Z_1" at (780, 350) #blue [width=1]
port:Z2 "Z_2" at (780, 230) #amber [width=1]
port:Z3 "Z_3" at (780, 110) #emerald [width=1]

W0.out -> Z0.in #purple [ortho digital net=R0]
W1.out -> Z1.in #purple [ortho digital net=R1]
W2.out -> Z2.in #amber [ortho digital net=R2]
W3.out -> Z3.in #emerald [ortho digital net=R3]
```

Jedes Netz wird einmal auf einem Gitter aus Kanalrasterlinien und relevanten Koordinaten gesucht. Die Suchreihenfolge ergibt sich ausschließlich aus der Lage der Anschlüsse und niemals aus der Deklarationsreihenfolge; Berührungen zwischen Netzen sind in diesem Durchlauf untersagt. Ein Netz, das sich dennoch nicht platzieren lässt, wird gegen Strafkosten verlegt. Die berührten Netze werden anschließend aufgebrochen und neu geroutet, wobei die Strafkosten erhöht werden und jede zuvor umkämpfte Stelle zusätzliche Verlaufs-Kosten erhält. Sämtliche Kosten sind Ganzzahlen, sodass das Ergebnis auf jeder JavaScript-Engine identisch ausfällt.

`compileSchematic` dokumentiert die Arbeit des Routers im Feld `routing`. `attempts` zählt die Aushandlungsrunden, `rippedUp` die darin aufgebrochenen Leitungen, und `congestion` gibt die Auslastung jeder Gitterzelle an. Ein umkämpfter zwölfadriger Bus wird im ersten Durchlauf warm in rund 0,74 ms geroutet. `routing.nudged` ist stets `false`, da die Bündelverschiebung aus Version 0.7 nicht mehr existiert. Der [Inspektor](/inspector/1.7.0) stellt den gesamten Bericht grafisch dar.

<!-- /schemd-section -->

<!-- schemd-section: id=options; eyebrow=03 / Validierung; title=Verwenden Sie Bauteilfamilien-Optionen statt untypisierter Attribute; example-title=Motortreiber mit benannten Pins; example-summary=Jeder Pin-Name wird zu einem adressierbaren Port mit Unterscheidung von Groß- und Kleinschreibung. -->

Optionen werden namentlich gegen den zugehörigen Bauteiltyp geprüft. Häufige Optionen sind `type`, `orientation`, `standard`, `core`, `dots`, `labels`, `label-pos`, `inputs`, `outputs`, `width`, `controls`, `targets`, `wires`, `parameter`, `phase`, `matrix`, `operator`, `control` und [`fit`](/docs/1.12/fit). Welcher Bauteiltyp welche Option akzeptiert, ist in der [Bauteil-API](/docs/1.12/component-reference) aufgeführt. Eine untypisierte Attributsammlung gibt es nicht. Eine falsch geschriebene Option erzeugt daher stets einen Kompilierungsfehler und niemals eine stillschweigend fehlerhafte Zeichnung.

`ic` verdeutlicht dies am besten. Seine in Anführungszeichen angegebenen Listen `left`, `right`, `top` und `bottom` werden jeweils zu Ports mit Unterscheidung von Groß- und Kleinschreibung, und das Gehäuse wächst automatisch mit der längsten Seite, sodass die Abmessungen niemals von Hand eingestellt werden müssen:

```schemd bounds="960x540" title="Named-pin motor driver"
port:PWM1 "PWM_A" at (90, 130) #emerald
port:PWM2 "PWM_B" at (90, 250) #cyan
port:NSLP "enable" at (90, 370) #amber
ic:U5 "HBR" at (450, 250) #cyan [left="IN1,IN2,nSLEEP" right="OUT1,OUT2" bottom="GND"]
load:MOT "motor" at (790, 250) #emerald [type=motor orientation=down]
ground:DG "0 V" at (450, 460) #slate

PWM1.out -> U5.IN1 #purple [ortho]
PWM2.out -> U5.IN2 #blue [ortho]
NSLP.out -> U5.nSLEEP #amber [ortho]
U5.OUT1 -> MOT.in #emerald [ortho]
U5.OUT2 -> MOT.out #emerald [ortho]
U5.GND -> DG.in #slate [ortho]
```

Jede Leitung benennt hier einen realen Pin, von `U5.IN1` bis `U5.GND`. Die generischen Namen `in` und `out` lösen weiterhin auf den ersten geeigneten Eingang beziehungsweise Ausgang auf, sofern die Wahl keine Rolle spielt. Bei einem Gehäuse mit benannten Pins ist sie in der Regel entscheidend.

<!-- /schemd-section -->

<!-- schemd-section: id=trunks; eyebrow=04 / Bäume; title=Jedes Netz mit mehreren Anschlüssen ist ein Baum; example-title=Lampen an einer Versorgungsschiene; example-summary=Drei Lampen und ein Summer teilen sich eine Versorgung und eine Rückleitung, wobei jedes Netz ganz ohne Option als Baum gezeichnet wird. -->

Ein Netz, das mehrere Anschlüsse erreicht, wird weiterhin mit einer Verbindung pro Anschluss notiert und ohne gesonderte Angabe als Baum gezeichnet. Die erste Verbindung verläuft von Anschluss zu Anschluss. Jede weitere zweigt von der nächstgelegenen bereits vorhandenen Leiterbahn des Netzes ab und erhält am Abzweig einen Verbindungspunkt. Die Geometrie bestimmt, wo welcher Zweig anschließt, sodass ein Umordnen der Zeilen das Ergebnis nicht verändert.

```schemd bounds="940x520" title="Lamps on one rail"
port:V24 "12 V" at (90, 110) #emerald
load:L1 "run" at (300, 260) #emerald [type=lamp orientation=down]
load:L2 "stop" at (470, 260) #emerald [type=lamp orientation=down]
load:L3 "trip" at (640, 260) #emerald [type=lamp orientation=down]
load:B4 "alarm" at (810, 260) #emerald [type=buzzer orientation=down]
ground:COM "0 V" at (120, 440) #slate

V24.out -> L1.in #purple [ortho]
V24.out -> L2.in #blue [ortho]
V24.out -> L3.in #blue [ortho]
V24.out -> B4.in #blue [ortho]
L1.out -> COM.in #emerald [ortho]
L2.out -> COM.in #emerald [ortho]
L3.out -> COM.in #emerald [ortho]
B4.out -> COM.in #emerald [ortho]
```

`trunk` wird weiterhin geparst, validiert und als `connection.trunk` erfasst, sodass Dokumente aus Version 0.8 weiterhin kompiliert werden. Die Zeichnung hängt jedoch nicht mehr davon ab, und ein Netz ohne diese Option wird als derselbe Baum gezeichnet. Soll ein Abzweig an einer genau bestimmten Stelle liegen, platzieren Sie dort einen `junction`-Knotenpunkt, sodass die dorthin geführten Leitungen [dort zusammentreffen](/docs/1.12/nets#junctions). Eine Verbindung, deren einmündendes Ende eine Markierung trägt, behält ihren vollständigen Pfad von Anschluss zu Anschluss, damit niemals eine Pfeilspitze auf einem Verbindungspunkt landet.

<!-- /schemd-section -->

<!-- schemd-section: id=references; eyebrow=05 / Referenzen; title=Kennzeichnen Sie eine Spannung oder einen Strom -->

Eine Referenz steht in einer eigenen Zeile. Sie nennt eine Größe und danach zwei Anschlüsse:

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

Der erste Anschluss einer Spannung ist positiv, und ein Strom zeigt zum zweiten. Die beiden Anschlüsse eines Stroms müssen zu einem Bauteil gehören oder durch genau eine Verbindung verbunden sein. Referenzen wirken sich nicht auf die Netzliste aus und können daher in eine fertige Zeichnung eingefügt werden. [Spannungen und Ströme](/docs/1.12/references) beschreibt jede Option.

<!-- /schemd-section -->
