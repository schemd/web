<!-- schemd-doc: id=placement; label=Platzierung; title=Bauteile über Beziehungen statt per Arithmetik platzieren; summary=Sechs Beziehungen, die vor jedem weiteren Schritt in absolute Koordinaten aufgelöst werden.; category=Diagramme erstellen; order=25 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

<!-- schemd-section: id=why; eyebrow=01 / Die Idee; title=Angeben, wo ein Bauteil sitzt; example-title=Relative Platzierung; example-summary=Nur BAT gibt Koordinaten an. -->

Bei vier Bauteilen funktionieren Koordinaten gut. Bei vierzehn werden sie mühsam, und das Verschieben eines einzelnen Bauteils zwingt dazu, jeden relativ dazu ausgerichteten Nachbarn neu zu positionieren. Eine Deklaration darf daher anstelle einer Koordinate eine Beziehung angeben:

```text
kind:ID "label" at (x, y) #color [options]
kind:ID "label" right-of VIN by 150 #color [options]
```

Beide Schreibweisen sind gleichberechtigt und lassen sich in einem Dokument beliebig mischen. Die Beschriftung ist in beiden Formen optional. Ein Dokument, das keine einzige Beziehung verwendet, wird zu exakt denselben Bytes kompiliert wie zuvor.

```schemd bounds="900x560" title="Relative placement"
// Only BAT states coordinates.
source:BAT "9 V" at (90, 170) #slate [type=battery]
protection:FU "750 mA" right-of BAT by 150 #amber [type=fuse]
junction:VBUS right-of FU by 150 #cyan
capacitor:CBK "100 \mu F" below VBUS by 110 #cyan [type=polarized orientation=down]
port:LOAD "load" right-of VBUS by 150 #emerald
ground:GR "0 V" below FU by 190 aligned-x with FU #slate

BAT.positive -> FU.in #amber [ortho]
FU.out -> VBUS.node #amber [ortho]
VBUS.node -> CBK.in #cyan [ortho]
VBUS.node -> LOAD.in #emerald [ortho marker-end=arrow]
CBK.out -> GR.in #cyan [ortho]
BAT.negative -> GR.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=relations; eyebrow=02 / Vokabular; title=Vier Richtungen, zwei Ausrichtungen; example-title=An einem Bauteil verankert; example-summary=`aligned-y with EN` richtet die Mitte des Gatters am Port aus. -->

Es gibt sechs Beziehungen. Jede nimmt ein Bauteil oder einen seiner Anschlüsse als Referenz entgegen. Die vier Richtungen akzeptieren einen optionalen Abstand über `by`, und die beiden Ausrichtungen akzeptieren über `at` einen optionalen Anschluss des zu platzierenden Bauteils:

| Beziehung            | Legt fest                                                                   | `by` |
| -------------------- | --------------------------------------------------------------------------- | ---- |
| `right-of REF`       | x: die linke Kante des Bauteils hält Abstand zur rechten Kante der Referenz | ja   |
| `left-of REF`        | x: die rechte Kante des Bauteils hält Abstand zur linken Kante der Referenz | ja   |
| `below REF`          | y: die obere Kante des Bauteils hält Abstand zur unteren Kante der Referenz | ja   |
| `above REF`          | y: die untere Kante des Bauteils hält Abstand zur oberen Kante der Referenz | ja   |
| `aligned-x with REF` | x, von der Referenz übernommen                                              | nein |
| `aligned-y with REF` | y, von der Referenz übernommen                                              | nein |

Beide Ausrichtungen können mit `at PORT` enden, um statt des Ursprungs einen der eigenen Anschlüsse des Bauteils auszurichten. Der [nächste Abschnitt](#terminals) beschreibt diese Möglichkeit.

Zwei Einzelheiten sind dabei wesentlich. Eine Richtung misst stets vom Körper der Referenz aus und niemals von deren Ursprung. Daher bedeutet `by 150` genau 150 Einheiten freien Abstand zwischen den einander zugewandten Kanten – also exakt den angeforderten Zwischenraum –, und dies bleibt auch bei gedrehter Referenz korrekt. Ohne `by` beträgt der Standardabstand 160 Einheiten waagerecht und 140 Einheiten senkrecht.

Eine Achse, die durch keine Beziehung festgelegt wird, erbt ihren Wert von der ersten Referenz. `right-of A` setzt ein Bauteil daher neben A auf dieselbe Höhe. Eine Ausrichtung überschreibt diese Vererbung; so übernimmt ein Bauteil seine Spalte von einem Bauteil und seine Zeile von einem anderen:

```schemd bounds="880x520" title="Anchored to a part"
port:EN "EN" at (140, 160) #slate
or:GO "OR" right-of EN by 200 aligned-y with EN #purple
port:OUTO "Q" right-of GO by 200 #emerald
port:RST "clr" below GO by 150 aligned-x with GO #amber [orientation=up]

EN.out -> GO.in1 #purple [ortho]
RST.out -> GO.in2 #amber [ortho]
GO.out -> OUTO.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=terminals; eyebrow=03 / Anschlüsse; title=Einen Anschluss ausrichten, nicht die Mitte; example-title=Anschluss an Anschluss; example-summary=Jedes Gatter wird so platziert, dass einer seiner Eingänge auf Höhe der speisenden Leitung liegt. -->

Eine Ausrichtung überträgt eine Koordinate auf den Ursprung des Bauteils. Das passt zu einem Widerstand, dessen Pins auf der Mittellinie liegen. Zu einem Gatter, dessen Eingänge ober- und unterhalb der Mitte liegen, passt es hingegen nicht: `aligned-y with R.out` lässt den Eingang versetzt zur Leitung stehen, sodass die Leitung einen Knick machen muss, um ihn zu erreichen.

Seit 1.1 kann die Ausrichtung daher mit `at` einen der eigenen Anschlüsse des Bauteils benennen:

```text
and:G2 "G" right-of R2 by 80 aligned-y with R2.out at in2 #blue [inputs=2]
```

Das Bauteil landet genau dort, wo sein Anschluss `in2` auf gleicher Höhe mit `R2.out` liegt. Beide Seiten dürfen ein Anschluss sein: `REF.port` misst von einem Anschluss der Referenz aus und `at PORT` von einem Anschluss des Bauteils. Der Anschluss wird auf seinen kanonischen Namen abgebildet, sodass `at out` bei einem Gatter als `out1` gemeldet wird. Ein Anschluss, den das Bauteil nicht besitzt, wird unter Angabe der Zeile gemeldet: `R1 has no terminal named nowhere to line up with G1. Name one of R1's terminals, or remove at nowhere to align its centre.`

Das Ausrichten eines einzelnen Anschlusses genügt nicht für ein Bauteil, das mehrere Leitungen überspannt, etwa ein CNOT-Gatter oder einen IC. Für diesen Fall existiert [`fit=wires`](/docs/1.10/fit).

```schemd bounds="900x420" title="Terminal to terminal"
port:IC "c" at (100, 130) #slate
inductor:LC "33 \mu H" right-of IC by 100 #purple
and:GAN "AND" right-of LC by 100 aligned-y with LC.out at in2 #purple [inputs=2]
port:ID "d" at (100, 300) #cyan
diode:DD "D" right-of ID by 100 #rose
or:GOR "OR" right-of DD by 100 aligned-y with DD.cathode at in1 #purple [inputs=2]

IC.out -> LC.in #blue [ortho]
LC.out -> GAN.in2 #purple [ortho]
ID.out -> DD.anode #blue [ortho]
DD.cathode -> GOR.in1 #purple [ortho]
```

Das UND-Gatter ist an seinem zweiten Eingang ausgerichtet und das ODER-Gatter an seinem ersten, sodass beide Leitungen geradlinig eintreffen.

<!-- /schemd-section -->

<!-- schemd-section: id=lowering; eyebrow=04 / Funktionsweise; title=Beziehungen werden vor allen anderen Schritten aufgelöst; example-title=Gemischte Schreibweisen; example-summary=Absolute und relative Deklarationen gemeinsam aufgelöst. -->

Die relative Platzierung ist keine Layout-Engine. Sie entscheidet niemals eigenmächtig über die Lage eines Bauteils, da sich jede Koordinate aus einer vom Autor formulierten Beziehung ergibt. Beziehungen werden zu einem einzigen `at (x, y)` aufgelöst, noch bevor der AST abgeschlossen ist. Netzliste, Entwurfsregeln, Source Map und Renderer erfahren überhaupt nicht, dass relative Platzierung existiert. Die Tests des Compilers sichern dies fest ab: Ein Dokument mit relativer Platzierung und das daraus aufgelöste Dokument mit absoluten Koordinaten werden zu byte-identischem SVG kompiliert.

Die Auflösung besteht aus einer topologischen Sortierung und einem einzigen Rechendurchlauf – ohne Solver und ohne Iteration. Daraus folgt:

- Vorwärtsreferenzen funktionieren: Ein Bauteil darf relativ zu einem weiter unten deklarierten Bauteil platziert werden.
- Ein Zyklus ist ein Fehler, und die Diagnose benennt seine Beteiligten: `Placement cycle: A -> C -> B -> A.`
- Die Auswertungsreihenfolge kann das Ergebnis nicht beeinflussen, da eine Position ausschließlich von den Positionen ihrer Referenzen abhängt.

```schemd bounds="900x600" title="Mixed forms"
source:VGS "V_{gs}" at (110, 300) #rose [type=voltage-dc]
resistor:RGJ "2 M\Omega" right-of VGS by 130 #purple
transistor:JF "J201" right-of RGJ by 130 #blue [type=njfet]
resistor:RDJ "3.3 k\Omega" above JF by 80 aligned-x with JF #cyan [orientation=down]
ground:JG "0 V" at (560, 510) #blue

VGS.positive -> RGJ.in #purple [ortho]
RGJ.out -> JF.gate #purple [ortho]
RDJ.out -> JF.drain #cyan [ortho]
JF.source -> JG.in #slate [ortho]
VGS.negative -> JG.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=budget; eyebrow=05 / Fehlerbehandlung; title=Jeder Fehler nennt seine Zeile und die passende Korrektur; example-title=Aufgelöste Koordinaten auslesen; example-summary=`placements` gibt aus, worauf jede Beziehung aufgelöst wurde. -->

`limits.placementDepth` begrenzt die Länge einer Platzierungskette und liegt standardmäßig bei 64. Jede Diagnose nennt ihre Zeile:

| Deklaration                                    | Meldung                                                                                                                          |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Verweis auf etwas nicht Deklariertes           | `B is placed relative to R9, which the document never declares. Declare R9 anywhere in the document, or place B with at (x, y).` |
| Ein relativ zu sich selbst platziertes Bauteil | `B is placed relative to itself. Reference another declaration, or place it with at (x, y).`                                     |
| Ein Zyklus                                     | `Placement cycle: A -> B -> C -> A. One component in a cycle must be placed with at (x, y).`                                     |
| `by -80`                                       | `B states a negative by distance of -80. Distances are unsigned; use the opposite direction instead.`                            |
| Ein nicht existierender Anschluss              | `A has no terminal named clock, so B cannot be placed against it. Reference A itself, or name a terminal it declares.`           |
| Ein `at`-Anschluss, den das Bauteil nicht hat  | `B has no terminal named clock to line up with A. Name one of B's terminals, or remove at clock to align its centre.`            |
| Eine zu lange Kette                            | `P5 sits 5 placements deep, past the 4 chain budget. Anchor one component in the chain with at (x, y).`                          |

[`diagnoseSchematic`](/docs/1.10/diagnostics) meldet sämtliche fehlerhaften Beziehungen in einem Durchgang, jeweils an den Spalten der beanstandeten Referenz. Ein Zyklus wird einmalig an seiner ersten blockierten Zeile gemeldet, und kein Bauteil, das relativ zu einer fehlerhaften Deklaration platziert wurde, wird erneut beanstandet. Dies gilt auch für eine Deklaration, deren eigene Zeile etwa wegen einer unbekannten Option gescheitert ist: Die relativ dazu platzierten Bauteile bleiben unplatziert und werden nicht als Verweise auf etwas nicht Deklariertes gemeldet. Die Platzierungsarithmetik rechnet ganzzahlig in Tausendstel-Einheiten, sodass eine Beziehung und ihr Spiegelbild exakt gegenüberliegen.

Eine Beziehung, die ein Bauteil außerhalb der Zeichenfläche verschiebt, löst dieselbe Bereichsüberschreitungs-Diagnose aus wie ein ungültiges `at (x, y)` und nennt eine passende Koordinate innerhalb der Abmessungen.

Die Kompilierung liefert die aufgelösten Werte mit:

```ts
const { placements } = compileSchematic(source, fence);
// [{ id: 'L1', line: 2, resolved: { x: 372, y: 200 },
//    relations: [{ kind: 'right-of', ref: 'FROM', gap: 160 }] }, …]
```

Bei einem Dokument, das ausschließlich Koordinaten verwendet, ist die Liste leer; andernfalls ist sie nach Quellzeilen sortiert. Ihre Beziehungen enthalten kanonische Anschlussnamen, sodass eine gemeldete Beziehung stets mit der Netzliste übereinstimmt. Der [Inspektor](/inspector/1.6.0) zeigt diese Liste in der Phase „Place“ an.

```schemd bounds="960x400" title="Reading the resolved coordinates"
port:FROM "in" at (120, 200) #rose
inductor:L1 "L_1" right-of FROM by 160 #emerald
resistor:R1 "R" right-of L1 by 160 #purple
port:TO "out" right-of R1 by 160 #emerald

FROM.out -> L1.in #violet [line]
L1.out -> R1.in #emerald [line]
R1.out -> TO.in #amber [line]
```

<!-- /schemd-section -->
