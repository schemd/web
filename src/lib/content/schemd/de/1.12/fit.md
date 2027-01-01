<!-- schemd-doc: id=fit; label=An Leitungen anpassen; title=Lassen Sie die Höhe eines Bauteils von seinen Leitungen bestimmen; summary=fit=wires richtet die Schienen eines Gatters oder die Pins eines Blocks an den angeschlossenen Anschlüssen aus, sodass gerade Leitungen gerade bleiben.; category=Diagramme erstellen; order=23 -->

<!-- schemd-section: id=idea; eyebrow=01 / Die Idee; title=Schluss mit abgeknickten Leitungen wegen fester Rastermaße; example-title=Wiederholungscodierer, angepasst; example-summary=Zwei CNOT-Gatter, deren Schienen genau auf den verbundenen Qubits liegen. -->

Ein Block mit mehreren Anschlüssen auf einer Seite besitzt ein festes Rastermaß. Die Schienen eines CNOT liegen 18 Einheiten auseinander, und ein IC verteilt seine Pins gleichmäßig über seinen Körper. Qubits und Busse liegen jedoch selten genau 18 Einheiten auseinander, sodass bisher jede Leitung beim Hineinführen zum Bauteil und beim Herausführen erneut abgeknickt werden musste.

`fit=wires` kehrt dieses Prinzip um. Bei einem damit deklarierten Bauteil übernimmt jeder Anschluss die Höhe des Anschlusses, mit dem er verbunden ist. Das Bauteil wird zwischen ihnen zentriert, und der Körper eines Blocks wächst entsprechend mit, um sie aufzunehmen. Dadurch laufen die Leitungen gerade ein.

```schemd bounds="900x420" title="Repetition encoder, fitted"
prepare:A1 "|0\rangle" at (80, 100) #emerald
prepare:DQ "|+\rangle" at (80, 220) #cyan
prepare:A2 "|0\rangle" at (80, 340) #blue
cnot:EA at (380, 160) #purple [fit=wires]
cnot:EB at (580, 280) #purple [fit=wires]
port:Q1 "q_1" at (800, 100) #emerald
port:Q0 "q_0" at (800, 220) #emerald
port:Q2 "q_2" at (800, 340) #emerald

DQ.out -> EA.in1 #amber [ortho]
A1.out -> EA.in2 #blue [ortho]
EA.out2 -> Q1.in #purple [ortho]
EA.out1 -> EB.in1 #purple [ortho]
A2.out -> EB.in2 #blue [ortho]
EB.out1 -> Q0.in #purple [ortho]
EB.out2 -> Q2.in #purple [ortho]
```

Beide CNOT-Gatter kopieren das Daten-Qubit `DQ` auf jeweils ein Hilfs-Qubit (Ancilla) und verteilen so ein logisches Bit auf drei Qubits. Ein Dokument, das nirgends `fit=wires` verwendet, kompiliert zu exakt denselben Bytes wie in Version 1.0.

<!-- /schemd-section -->

<!-- schemd-section: id=what; eyebrow=02 / Was ausgerichtet wird; title=Schienen bei Gattern, Pins bei Blöcken; example-title=Zwei-Bit-Orakelblock; example-summary=Ein IC, dessen drei Eingänge genau auf drei Hadamard-Ausgängen liegen. -->

Zwei Bauteilfamilien unterstützen diese Option:

| Bauteil                                                                       | Was den Leitungen folgt                                                                                                       |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `cnot`, `cz`, `cphase`, `toffoli`, `controlled`, `swap`, `barrier`, `delay`   | eine Schiene pro Qubit, bestimmt durch die Leitung am Eingang oder – falls kein Eingang angeschlossen ist – am Ausgang        |
| `ic` und Digitalblöcke (`mux`, `register`, `counter`, `flipflop` und weitere) | die linken und rechten Anschlüsse, jeweils in ihrer deklarierten Reihenfolge; obere und untere Anschlüsse bleiben unverändert |

Die Schienen eines Quantengatters können in beliebiger Reihenfolge liegen. Ein CNOT, dessen Steuer-Qubit unterhalb des Ziel-Qubits liegt, erfordert keinerlei Sonderbehandlung, und seine beiden vertikalen Anschlüsse zeigen weiterhin voneinander weg. Die Pins eines Blocks behalten die deklarierte Reihenfolge von oben nach unten bei, und sein Körper schrumpft niemals unter seine reguläre Mindesthöhe.

```schemd bounds="920x450" title="Two-bit oracle block"
prepare:XA "|0\rangle" at (80, 110) #emerald
prepare:XB "|0\rangle" at (80, 230) #cyan
prepare:TG "|-\rangle" at (80, 350) #blue
hadamard:HA at (230, 110) #cyan
hadamard:HB at (230, 230) #cyan
hadamard:HT at (230, 350) #cyan
ic:UG "U_{g}" at (500, 230) #purple [left="a,b,t" right="ao,bo,to" fit=wires]
measure:MA at (800, 110) #emerald
measure:MB at (800, 230) #emerald

XA.out -> HA.in #amber [ortho]
XB.out -> HB.in #blue [ortho]
TG.out -> HT.in #blue [ortho]
HA.out -> UG.a #amber [ortho]
HB.out -> UG.b #amber [ortho]
HT.out -> UG.t #amber [ortho]
UG.ao -> MA.in #purple [ortho]
UG.bo -> MB.in #purple [ortho]
```

Der unbeschaltete Pin `to` wird im regulären Rastermaß des Blocks von seinem verdrahteten Nachbarn abgesetzt. Ein Bauteil, an dessen anpassbaren Anschlüssen nichts angeschlossen ist, behält seine reguläre Form, sodass `fit=wires` bereits vor dem Ziehen der Leitungen am Bauteil eingetragen werden kann. Die Hadamard-Gatter und Messungen tragen hier keine Beschriftungen, da jedes Symbol für sich spricht.

<!-- /schemd-section -->

<!-- schemd-section: id=rules; eyebrow=03 / Determinismus; title=Aufgelöst von links nach rechts, nie nach Quelltextreihenfolge; example-title=Steuerschiene unterhalb des Ziels; example-summary=Die Steuerschiene liegt ohne zusätzliche Syntax unterhalb des Ziel-Qubits. -->

Die Anpassung erfolgt rein rechnerisch und ohne Suchverfahren. Ihre Regeln sind knapp:

- Angepasste Bauteile werden von links nach rechts, dann von oben nach unten und schließlich nach ID aufgelöst. Jedes Bauteil liest nur bereits aufgelöste Bauteile aus, sodass sich eine Gatterkette beginnend beim ersten Gatter ausrichtet. In der Codierer-Abbildung übernimmt `EB` die Schiene, die `EA` bereits angepasst hat.
- Ein Anschluss, der mit mehreren Bauteilen verbunden ist, folgt dem nächstgelegenen, dann dem höher gelegenen und schließlich dem ersten nach Namen.
- Der Mittelpunkt des Bauteils wird abgeleitet. Er liegt genau in der Mitte zwischen den äußersten verdrahteten Anschlüssen, sodass der in der Deklaration angegebene `y`-Wert nur so lange eine Rolle spielt, wie nichts angeschlossen ist.
- Die Platzierung läuft zuerst. Ein relativ zu einem angepassten Bauteil platziertes Bauteil wird von dessen nicht angepasster Grundform aus gemessen. Nachbarbauteile benötigen daher genügend Raum für das Anwachsen oder können explizit mit `at (x, y)` platziert werden.

Das Umordnen der Zeilen eines Dokuments verändert niemals die erzeugte Zeichnung.

```schemd bounds="840x400" title="Control under the target"
prepare:TQ "|0\rangle" at (90, 110) #emerald
prepare:CQ "|1\rangle" at (90, 300) #cyan
cnot:CB at (420, 205) #purple [fit=wires]
port:TOUT "target out" at (740, 110) #emerald
port:COUT "control" at (740, 300) #emerald

CQ.out -> CB.in1 #amber [ortho]
TQ.out -> CB.in2 #blue [ortho]
CB.out1 -> COUT.in #purple [ortho]
CB.out2 -> TOUT.in #purple [ortho]
```

Das kompilierte Bauteil speichert die resultierenden Positionen seiner Anschlüsse als Versatz relativ zum Mittelpunkt: `rails` bei einem angepassten Gatter und `rows` bei einem angepassten Block. Das Markup im Modus `full` trägt `data-fit="wires"`, und [`parseSchematicSvg`](/docs/1.12/reading-back) liest dies wieder als `[fit=wires]` ein.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; eyebrow=04 / Grenzen der Anpassung; title=Eine unmögliche Anpassung nennt die Lösung; example-title=Am zweiten Eingang ausgerichtet; example-summary=Ein Gatter, das so platziert ist, dass sein eigener Anschluss in2 auf Höhe der Diode liegt. -->

Zwei Anschlüsse müssen mindestens 16 Einheiten voneinander entfernt eintreffen, und die Anschlüsse eines Blocks müssen in der deklarierten Reihenfolge seiner Pins ankommen. Ist dies nicht erfüllt, benennt die Diagnose den betroffenen Anschluss und gibt eine zulässige Höhe an:

| Deklaration                                                    | Diagnose                                                                                                                                                                       |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Zwei Pins mit 10 Einheiten Abstand gespeist                    | `U1 cannot line up q with its wire: it arrives 10 units below p's, and pins need at least 16. Move the wire on q to y >= 216, or remove fit=wires.`                            |
| Pins in falscher Reihenfolge gespeist                          | `U1 cannot line up i1 with its wire: it arrives at y=100, above i0's at y=200, but i1 sits below i0 on U1's left side. Swap the wires, reorder the pins, or remove fit=wires.` |
| `fit=wires` zusammen mit `orientation`                         | `fit=wires lines terminals up with their wires vertically; remove orientation or fit.`                                                                                         |
| `fit=wires` an einem Bauteil mit nur einem Anschluss pro Seite | `Option fit is not supported for measure; it lines up the rails of a gate that spans several qubits.`                                                                          |

Die Anpassung ist für Bauteile gedacht, die mehrere Leitungen überspannen. Ein Bauteil mit nur einem Anschluss pro Seite wird stattdessen direkt über diesen Anschluss ausgerichtet. Eine Ausrichtung mit `at PORT` platziert das Bauteil so, dass sein eigener Anschluss auf gleicher Höhe mit der Referenz liegt, während eine einfache Ausrichtung den Mittelpunkt des Bauteils heranzieht. Auf der Seite zur [Platzierung](/docs/1.12/placement#terminals) wird dies im Detail erläutert.

```schemd bounds="800x360" title="Lined up by its second input"
port:SRC "IN" at (90, 200) #emerald
diode:DF "clip" right-of SRC by 110 #rose
xor:GQ "XOR" right-of DF by 110 aligned-y with DF.cathode at in2 #purple [inputs=2]
port:QX "Y" right-of GQ by 110 #emerald

SRC.out -> DF.anode #amber [ortho]
DF.cathode -> GQ.in2 #purple [ortho]
GQ.out1 -> QX.in #purple [ortho]
```

<!-- /schemd-section -->
