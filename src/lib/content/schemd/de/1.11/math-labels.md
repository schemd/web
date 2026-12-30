<!-- schemd-doc: id=math-labels; label=Mathematische Beschriftungen; title=Technische Beschriftungen gestochen scharf halten; summary=Steuern Sie Sichtbarkeit und Platzierung von Beschriftungen und rendern Sie 96 integrierte Mathematikbefehle mit aufrechtem Text und Abständen ohne Textmessung im Browser.; category=Diagramme erstellen; order=30 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Diese Beispiele demonstrieren Typografie und Platzierung von Beschriftungen, keine Konnektivität. -->

<!-- schemd-section: id=scripts; eyebrow=01 / Text; title=Indizes, Exponenten und Symbole ohne Grundlinienversatz setzen; example-title=Mathematische Notation, die aufrecht bleibt -->

schemd benötigt keine TeX-Laufzeitumgebung, und dennoch lesen sich seine Beschriftungen wie technische Fachnotation. Gruppierte `_`- und `^`-Ausdrücke lassen sich verschachteln. In Version 1.5.0 wächst die integrierte Symboltabelle von 23 auf 96 Befehle: alle 49 griechischen Befehle (25 Kleinbuchstaben einschließlich `\varsigma` und 24 Großbuchstaben unter Auslassung des nicht belegten `U+03A2`, erzeugt aus Unicode-Codepunkt-Offsets) sowie 35 zusätzliche Befehle aus Elektrotechnik, Physik, Quantenmechanik und Logik, darunter `\varepsilon`, `\varphi`, `\ohm`, `\div`, `\mp`, `\circ`, `\degree`, `\leq`, `\geq`, `\ne`, `\approx`, `\propto`, `\equiv`, `\sim`, `\otimes`, `\dagger`, `\angle`, `\parallel`, `\perp`, `\partial`, `\nabla`, `\sum`, `\int`, `\prod`, `\neg`, `\land`, `\lor`, `\hbar`, `\ell`, `\to`, `\leftarrow`, `\leftrightarrow`, `\Rightarrow`, `\dots` und `\ldots`.

Befehle für aufrechten Text (`\text{...}`, `\mathrm{...}` und `\rm{...}`) entfernen ihren Befehlsnamen sowohl im Fließtext als auch direkt nach `_` oder `^` (wie in `V_\text{in}` und `R_{\mathrm{th}}`). Mathematische Abstandssequenzen (`\,`, `\;`, `\:` und `\ `) werden zu Leerzeichen expandiert. Jedes erzeugte `tspan`-Element trägt eine explizite Grundlinienkorrektur, sodass Text nach einem verschachtelten Index oder Exponenten exakt zur übergeordneten Grundlinie zurückkehrt und niemals abdriftet. Drehungen enden am Vektor: Die Beschriftung liegt außerhalb der gedrehten Gruppe und bleibt aufrecht.

```schemd bounds="940x340" title="Math that stays upright"
source:V9 "V_\text{in}\,\varepsilon" at (110, 150) #cyan [type=current-dc]
resistor:R9 "4.7\,\text{k}\ohm" at (350, 150) #amber [orientation=down]
qgate:Q9 "R_{\mathrm{th}}" at (590, 150) #purple [parameter="\hbar\omega" phase="e^{-i\varphi t}"]
port:O9 "\langle\psi\otimes\phi\rangle" at (820, 150) #emerald
```

Die Textbreite wird anhand einer Tabelle und niemals im Browser gemessen, und es wird zu keinem Zeitpunkt eine Schriftart geladen. Der Compiler enthält die Zeichenbreiten von Arial, die auch von Helvetica, Liberation Sans und Arimo geteilt werden, und gibt diesen Stack als Standardschriftart des SVG an. In Version 1.5.0 wächst die gepackte Symbolbreitentabelle von 19 auf 38 breite und schmale Glyphen, die als Ein-Byte-ASCII-Offsets (`charCode - 24`) gespeichert sind. Text wird nur dann per `textLength` gestaucht, wenn er den verfügbaren Platz überschreiten würde, und wird niemals gedehnt. Eine lange Beschriftung erweitert die Abmessungen des Bauteils bereits vor der Platzierungsprüfung; deshalb funktioniert das gesamte Verfahren ohne `getBBox()`, also ohne einen Aufruf, den serverseitiges Rendering nicht ausführen kann. Eine Seite, deren CSS dem SVG eine breitere Schriftart zuweist, muss damit rechnen, dass Beschriftungen über den für sie vermessenen Platz hinausragen.

<!-- /schemd-section -->

<!-- schemd-section: id=label-control; eyebrow=02 / Beschriftungen; title=Sichtbarkeit und Platzierung pro Blatt oder Bauteil steuern; example-title=Gezielte Sichtbarkeit und seitliche Anker -->

Eine Beschriftung kann weiterhin vollständig weggelassen werden, sodass das Bauteil nur sein Bauteilkennzeichen zeichnet. Seit Version 1.5.0 können Autoren zudem `labels` am Codeblock setzen (`schemd ... labels="value"` oder `labels` in den Compiler-Optionen) sowie `labels` und `label-pos` an jedem Nicht-UML-Bauteil überschreiben:

- `labels=both|value|id|none` steuert, ob sowohl Bauteilkennzeichen als auch Wert, nur der Wert, nur das Bauteilkennzeichen oder keines von beiden gezeichnet wird.
- `label-pos=auto|top|bottom|left|right` behält die Standardaufteilung (`auto`) bei oder platziert den sichtbaren Textblock oben, unten, linksseitig verankert (`text-anchor:end`) bzw. rechtsseitig verankert (`text-anchor:start`).

UML-Bauteiltypen weisen beide Optionen ab. Sowohl die Laufzeit-Wertetupel (`SCHEMATIC_LABEL_MODES`, `SCHEMATIC_LABEL_POSITIONS`) als auch die TypeScript-Typen (`SchematicLabelMode`, `SchematicLabelPosition`) werden aus `@schemd/core` und `@schemd/core/types` exportiert, und `@schemd/core/schema` führt beide Optionen für jeden Nicht-UML-Bauteiltyp auf. Ausgeblendete Texte überspringen die Breitenmessung, beanspruchen keinen Hindernisabstand für den Router, verkleinern Blätter mit `bounds="auto"` und erzeugen keine `<text>`-Elemente.

```schemd title="Selective visibility and side anchors" labels="value"
resistor:RL1 "4.7\,\text{k}\ohm" at (140, 150) #emerald [labels=both label-pos=top]
capacitor:CL1 "33\,nF" at (360, 150) #cyan [label-pos=bottom]
inductor:LL1 "10\,\mu H" at (590, 150) #purple [labels=id label-pos=left]
diode:DL1 "1N914" at (800, 150) #rose [labels=none]
```

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=03 / Quanten; title=Benutzerdefinierte Gatterzeilen sauber nutzen; example-title=Ein benutzerdefiniertes Gatter mit eigener Matrix -->

`qgate` dient als flexible Erweiterungsmöglichkeit und teilt exakt die Hülle von `hadamard`: dieselben Anschlusslängen, denselben Eckenradius, dieselbe Fokusbehandlung und dieselben Ports. Seine Zeilen `parameter`, `phase` und `matrix` vergrößern den Körper jeweils um feste Beträge. Ein benutzerdefinierter Operator kann daher seine eigene Definition tragen und dennoch derselbe Objekttyp bleiben.

```schemd bounds="860x320" title="A custom gate that carries its matrix"
prepare:PH "|1\rangle" at (80, 130) #blue
rz:RZ9 "R_z" at (270, 130) #cyan [parameter="\theta"]
qgate:UH "U^\dagger" at (480, 130) #purple [parameter="\lambda,\,\varphi" matrix="[p,q;r,s]"]
measure:MH "M_{Z0}" at (700, 130) #emerald

PH.out -> RZ9.in #amber [quantum line]
RZ9.out -> UH.in #amber [quantum line]
UH.out -> MH.in #purple [quantum line]
```

<!-- /schemd-section -->
