<!-- schemd-doc: id=nets; label=Netze und Knotenpunkte; title=Netze führen, nicht einzelne Leitungen; summary=Wie der Compiler Leitungswege bestimmt: Jedes Netz ist ein Baum, Knotenpunkte liegen genau dort, wo Sie sie setzen, und Berührung auf dem Blatt bedeutet stets Kontakt in der Schaltung.; category=Diagramme erstellen; order=22 -->

<!-- schemd-section: id=trees; eyebrow=01 / Bäume; title=Ein Netz ist ein Baum; example-title=Ein Abzweig an einem Widerstand; example-summary=Der Ausgang von RX erreicht DX und CX: ein Netz, ein Baum, ein Verbindungspunkt. -->

Verbindungen, die einen Anschluss teilen, gehören zu demselben Netz, und der Compiler führt das Netz als Ganzes. Die erste Verbindung verläuft von Anschluss zu Anschluss. Jede weitere zweigt von der nächstgelegenen bereits vorhandenen Leiterbahn des Netzes ab, und der Abzweigpunkt erhält einen Verbindungspunkt. Ein Netz wird niemals als zwei übereinanderliegende Leitungen gezeichnet, und zwei Leitungen desselben Netzes treffen niemals T-förmig ohne Verbindungspunkt aufeinander.

Im Quelltext steht nicht, wo ein Abzweig entsteht. Die Reihenfolge des Aufbaus ergibt sich aus der Lage der Anschlüsse und niemals aus der Zeilenreihenfolge, sodass das Umsortieren eines Dokuments die Zeichnung nicht verändert.

```schemd bounds="660x380" title="One branch off a resistor"
source:VD "3.3 V" at (110, 210) #emerald [type=voltage-dc orientation=up]
resistor:RX "560 \Omega" at (300, 120) #amber
diode:DX "status" at (510, 120) #rose [type=led]
capacitor:CX "1 \mu F" at (410, 250) #cyan [orientation=down]

VD.positive -> RX.in #purple [ortho]
RX.out -> DX.anode #purple [ortho]
RX.out -> CX.in #purple [ortho]
```

`trunk` wird weiterhin akzeptiert und als `connection.trunk` erfasst, sodass Quelltexte aus Version 0.8 weiterhin kompiliert werden können. Die Zeichnung hängt jedoch nicht mehr davon ab, und ein Netz ohne diese Angabe wird als derselbe Baum gezeichnet.

<!-- /schemd-section -->

<!-- schemd-section: id=junctions; eyebrow=02 / Knotenpunkte; title=Setzen Sie den Knotenpunkt an die richtige Stelle; example-title=Ein beschrifteter Knoten mit drei Zweigen; example-summary=Jede zu ND geführte Leitung läuft direkt in den Knotenpunkt hinein. -->

Soll ein Abzweig an einer bestimmten Stelle liegen, wird dort ein `junction` platziert. Leitungen, die an seinen Port `node` angeschlossen sind, laufen von jeder Seite direkt in ihn hinein, und sein eigener Punkt bildet den Verbindungspunkt, sodass daneben kein zusätzlicher Punkt erscheint. Sein Bauteilkennzeichen und seine Beschriftung stehen rechts oberhalb des Punktes, frei von allen vier Abgängen. Eine Leitung muss daher niemals dem eigenen Namen des Knotenpunkts ausweichen. Seit Version 1.2 darf die Beschriftung entfallen; der Knotenpunkt zeigt dann ausschließlich sein Bauteilkennzeichen.

```schemd bounds="720x420" title="A labelled node with three branches"
diode:DD "D_{r}" at (190, 180) #cyan
junction:ND "V_{d}" at (370, 180) #rose
port:VDO "out" at (560, 180) #emerald
resistor:RD "R_d" at (370, 310) #amber [orientation=down]

DD.cathode -> ND.node #purple [ortho]
ND.node -> VDO.in #purple [ortho]
ND.node -> RD.in #purple [ortho]
```

Ein Knotenpunkt besitzt vier Seiten. Eine fünfte an ihn geführte Leitung ist kein Fehler: Sie schließt mit einem eigenen Verbindungspunkt neben dem Knotenpunkt an die Leiterbahn des Netzes an. Verläuft eine frühere Leitung des Netzes bereits direkt durch den Punkt des Knotenpunkts, liegt dieser schon auf dem Baum, bevor eine Verbindung zu ihm deklariert wird. Eine Verbindung dorthin wird dann entlang dieser Leiterbahn geführt und erzeugt keine zusätzliche Linie. Vor Version 1.0.2 konnte eine solche Verbindung eine kleine Schleife neben dem Punkt zeichnen. In Version 1.0 konnte das zweimalige Verbinden derselben beiden Knotenpunkt-Enden in einem solchen Netz den Compiler mit einem `TypeError` abbrechen lassen; eine solche Wiederholung wird nun wie jede andere entlang der Leiterbahn geführt.

Ein relativ zu einem Knotenpunkt platziertes Bauteil landet genau dort, wo es schon immer lag. Die Platzierung misst ausgehend von den zentrierten Textzeilen des Knotenpunkts, und der neben dem Punkt gezeichnete Text verschiebt es nicht.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; eyebrow=03 / Prüfpunkte; title=Führen Sie ein Netz an einen Prüfpunkt heraus; example-title=Ein Messpunkt hinter einem Spannungsteiler; example-summary=Drei zu TPM geführte Leitungen treffen sich in der Mitte seines Kreises. -->

Seit 1.11 folgt ein `testpoint` der Regel eines Knotenpunkts. Leitungen zu seinem Port `node` treffen sich von jeder Seite in der Mitte seines Kreises, eine fünfte schließt daneben an, und die Leitungen anderer Netze führen um ihn herum.

```schemd bounds="760x470" title="A probe point behind a divider"
source:VTP "12 V" at (110, 280) #cyan [type=voltage-dc orientation=up label-pos=left]
resistor:RTA "3.3 k\Omega" at (260, 160) #amber
testpoint:TPM "V_{mid}" at (420, 160) #rose
port:ADC "to ADC" at (630, 160) #emerald
resistor:RTB "1 k\Omega" at (420, 280) #amber [orientation=down label-pos=right]
ground:GTP at (260, 410) #slate [labels=none]

VTP.positive -> RTA.in #blue [ortho]
RTA.out -> TPM.node #purple [ortho]
TPM.node -> ADC.in #purple [ortho]
TPM.node -> RTB.in #purple [ortho]
RTB.out -> GTP.in #slate [ortho]
VTP.negative -> GTP.in #slate [ortho]
```

Bauteilkennzeichen und Beschriftung stehen rechts oberhalb, frei von allen vier Seiten. Wird dieser Platz anderweitig benötigt, setzt `label-pos=top` beide über den Kreis, und eine Leitung von oben führt dann um den Text herum. Ein Bauteil neben einem Prüfpunkt hält seinen Abstand zum Text ein, sodass eine lange Beschriftung dieses Bauteil weiter wegrückt.

<!-- /schemd-section -->

<!-- schemd-section: id=contact; eyebrow=04 / Kontakt; title=Berührung auf dem Blatt bedeutet Kontakt in der Schaltung; example-title=Chip-Select über ein Buspaar; example-summary=Ein Netz erhält an Selbstkreuzungen einen Verbindungspunkt, ein anderes überbrückt es. -->

Getrennte Netze berühren sich niemals. Kreuzt der vertikale Abschnitt einer orthogonalen Leitung ein anderes Netz, trägt der vertikale Abschnitt eine kleine Brücke, während die horizontalen Abschnitte gerade bleiben. Neben einer benachbarten Leitung verkleinert sich der Bogen auf die Hälfte des Abstands, damit er niemals in die Nachbarleitung hineinragt. Der Anschlussstift eines Pins zählt über seine gesamte Länge als Kontakt. Keine Leitung kreuzt ihn unmittelbar neben seinem Pin, und keine Leitung verläuft durch einen Anschluss, an dem nichts angeschlossen ist.

Leitungen desselben Netzes, die sich kreuzen, bilden einen gemeinsamen Knoten, und diese Kreuzung wird mit einem Verbindungspunkt markiert. Das Ergebnis der Leitungsführung führt diese Punkte unter `joins` auf, neben dem Feld `junction`, das ein Abzweig an der Stelle meldet, an der er die Leiterbahn seines Netzes verlässt.

```schemd bounds="780x490" title="Chip select across a bus pair"
port:MOSI "COPI" at (100, 180) #emerald
port:MOSIO "MOSI'" at (660, 180) #emerald
port:MISO "MISO" at (100, 310) #cyan
port:MISOO "MISO'" at (660, 310) #cyan
port:PRB "probe A" at (290, 80) #cyan [orientation=down]
port:PRBO "probe A'" at (290, 410) #cyan [orientation=up]
port:CSN "CS" at (470, 80) #amber [orientation=down]
port:CSNO "CS'" at (470, 410) #amber [orientation=up]

MOSI.out -> MOSIO.in #purple [ortho net=SPI]
MISO.out -> MISOO.in #purple [ortho net=SPI]
PRB.out -> PRBO.out #purple [ortho net=SPI]
CSN.out -> CSNO.out #amber [ortho net=CS]
```

Die Messsondenleitung gehört zum Busnetz, sodass ihre beiden Kreuzungen Verbindungspunkte erhalten. Die benachbarte Chip-Select-Leitung gehört zu einem eigenen Netz und überbrückt beide Busleitungen.

Eine gerade Leitung oder eine Bézier-Leitung kann Hindernisse nicht umfahren. Würde sie durch den Anschluss eines anderen Bauteils verlaufen, wirkte dies wie eine nicht vorhandene Verbindung; sie wird daher abgewiesen, und die Diagnose empfiehlt eine orthogonale Leitungsführung oder das Verschieben des Bauteils.

<!-- /schemd-section -->

<!-- schemd-section: id=negotiation; eyebrow=05 / Aushandlung; title=Konflikte werden in Ganzzahlen ausgehandelt; example-title=Um den Transformator herum; example-summary=Die Versorgungsleitung umfährt den Transformator auf seiner freien Seite, klar getrennt von der Datenleitung. -->

Jedes Netz wird zunächst einmal auf einem Gitter aus Kanalraster-Linien und den relevanten Koordinaten geführt: Hinderniskanten, Pins sowie den Punkten, an denen Leitungen sie verlassen. Die Reihenfolge ergibt sich aus der Geometrie. In diesem ersten Durchlauf ist Kontakt zwischen Netzen untersagt, und die meisten Dokumente sind damit bereits abgeschlossen.

Ein Netz, das auf diese Weise nicht verlegt werden kann, wird gegen Kosten verlegt, und der Router tritt in die Aushandlung ein. Die sich berührenden Netze werden wieder aufgerissen und neu geführt, wobei die Kosten erhöht und für jede zuvor umkämpfte Stelle Verlaufskosten addiert werden. Jeder Kostenwert ist eine Ganzzahl und jede Koordinate eine ganzzahlige Millieinheit, sodass das Ergebnis exakt und auf jeder Laufzeitumgebung identisch ist. `routing.attempts` zählt die Aushandlungsrunden und `routing.rippedUp` die darin aufgerissenen Leitungen. `routingAttempts: 1` untersagt jeden Kontakt von vornherein.

```schemd bounds="780x380" title="Around the transformer"
port:LP "L_{in}" at (90, 160) #cyan
component:TFM "core block" at (390, 160) #slate [width=170 height=100]
port:LQ "L_{out}" at (690, 160) #rose
port:DP "DIN" at (90, 300) #blue
port:DQ "DIN'" at (690, 300) #blue

LP.out -> LQ.in #purple [ortho]
DP.out -> DQ.in #purple [ortho]
```

Lässt sich ein Dokument überhaupt nicht routen, benennt die Fehlermeldung die Leitung, die nicht verlegt werden konnte, und gibt an, was geändert werden sollte. Übliche Abhilfen sind, zwei Bauteile weiter auseinanderzusetzen, die Abmessungen im Codeblock zu erweitern oder die aufeinandertreffenden Leiterbahnen über ein gemeinsames Netz zu verbinden. Zwei Netze, deren Anschlussstifte sich berühren, werden als Berührung gemeldet – ein anderer Fehler als ein Routing-Fehlschlag. Ein Anschlussstift, der in ein anderes Bauteil oder in einen unbeschalteten Anschluss hineinläuft, benennt beide Bauteile.

<!-- /schemd-section -->
