<!-- schemd-doc: id=integrations; label=Interaktion; title=Interaktion über eine einzige SVG-Wurzel delegieren; summary=Nutzen Sie semantische Datenattribute aus dem Modus full, ohne den Schaltplan bei jeder Zustandsänderung neu zu erzeugen.; category=Ausgabe bereitstellen; order=70 -->

<!-- schemd-section: id=delegation; eyebrow=01 / Ereignisse; title=Einmal lauschen und Zustandsklassen umschalten; example-title=Ein digitaler Signalpfad bereit zur Messung -->

Ein Diagramm wird einmalig im Modus `full` kompiliert, anschließend wird die Interaktion delegiert. Ein einziger Listener auf der Host-Anwendung löst `event.target.closest('[data-node-id], [data-wire-source], [data-port-id]')` auf – das bildet bereits die gesamte Interaktionsschicht. Eine Simulation schaltet auf dem gefundenen Element lediglich Klassen oder benutzerdefinierte CSS-Eigenschaften um. Nichts wird neu kompiliert. Der Anwendungszustand liegt außerhalb des SVG, und das erneute Kompilieren desselben Quelltextes ist deterministisch, sodass die Zeichnung jederzeit verworfen und neu aufgebaut werden kann.

```schemd bounds="860x340" title="A digital path ready for probing"
port:GNT "GNT" at (80, 130) #emerald
clock:BCK "CLK_0" at (80, 270) #amber
and:ARB4 "AND" at (350, 130) #cyan [inputs=2]
testpoint:TPD at (590, 130) #purple
port:VALID at (790, 130) #emerald

GNT.out -> ARB4.in1 #blue [digital ortho]
BCK.out -> ARB4.in2 #blue [digital ortho]
ARB4.out1 -> TPD.node #blue [digital ortho]
TPD.node -> VALID.in #emerald [digital ortho]
```

Die Zuordnung zwischen Quelltext und Vektorgrafik verwendet die eigenen einsbasierten Zeilennummern des Compilers. Ein zweiter Parser ist nicht erforderlich. Die Antwort enthält bereits die maßgebliche Source-Map, und ein zweiter Parser wäre eine zweite Wahrheit, die früher oder später abweicht.

<!-- /schemd-section -->

<!-- schemd-section: id=accessibility; eyebrow=02 / Barrierefreiheit; title=Zeiger- und Tastaturbedienung gleichwertig halten; example-title=Ein Messpfad mit vollständigen Namen -->

Knoten und Ports tragen im erzeugten SVG stabile Beschriftungen, doch das deckt nur ab, was der Compiler selbst ausgibt. Alles, was eine Host-Anwendung darum herum ergänzt, muss von ihr selbst gleichwertig umgesetzt werden. Dazu gehören semantische Schaltflächen, verlässliche Zustände für `aria-pressed` und `aria-expanded`, sichtbarer Fokus sowie Tastaturaktivierung für jeden Bedienweg, der mit dem Zeiger erreichbar ist.

```schemd bounds="760x320" title="A measurement path with full names"
prepare:QT "|+\rangle" at (80, 130) #emerald
tgate:TT at (300, 130) #cyan
qgate:PT "P" at (520, 130) #purple [parameter="\pi/4"]
measure:MT "M_z" at (700, 130) #emerald

QT.out -> TT.in #amber [quantum line]
TT.out -> PT.in #purple [quantum line]
PT.out -> MT.in #purple [quantum line]
```

Ein ohne Beschriftung deklariertes Bauteil behält im Modus `full` einen vollständigen barrierefreien Namen – etwa `TT, tgate` – ohne leeres Feld.

<!-- /schemd-section -->
