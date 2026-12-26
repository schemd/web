<!-- schemd-doc: id=placement; label=Wie Positionen gewählt werden; title=Wie das Layout Positionen wählt; summary=Die Regeln für Spalten, Versorgungen, Zeilen und Bauteilrichtung, was von Ihrem Quelltext bleibt und was bei einem überfüllten Blatt geschieht.; category=Anleitungen; order=20 -->

Das Layout folgt festen Regeln und verwendet keine Zufallszahlen. Sie zu kennen hilft, wenn ein Bauteil an unerwarteter Stelle steht, denn maßgeblich sind vor allem Reihenfolge und Richtung Ihrer Deklarationen.

<!-- schemd-section: id=columns; title=Spalten folgen dem Signal -->

Jede Leitung wird vom ersten zum zweiten Ende gelesen. Ein Bauteil steht eine Spalte rechts von dem, das es speist, und bei mehreren Wegen entscheidet der längste. Schreiben Sie `VIN.positive -> R1.in`, so steht die Quelle links vom Widerstand. Drehen Sie die Leitung um, kehrt sich auch die Reihenfolge um.

Eine Schleife hat keinen Anfang, daher wird eine ihrer Leitungen bei diesem Schritt übergangen. Gezeichnet wird sie trotzdem. Quellen, Takte und Logikeingänge, die von nichts gespeist werden, bleiben links, Lasten und Messgeräte stehen rechts.

<!-- /schemd-section -->

<!-- schemd-section: id=rails; title=Versorgung oben, Masse unten -->

Bauteile vom Typ `power` stehen über der Schaltung, solche vom Typ `ground` darunter. Eine eigene Spalte belegen sie nicht. Eine Versorgung mit `[type=vss]` oder `[type=negative]` steht unten bei den Massesymbolen.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`power:VCC "5 V" #rose
resistor:R1 "330 \\Omega" #amber
diode:D1 "LED" #emerald [type=led]
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> GND.in #slate [ortho]`);

if (result.ok) {
	for (const { id, role, x, y } of result.placements) console.log(id, role, x, y);
}
```

<!-- schemd-output -->

```text
R1 main 150 310
D1 main 150 490
VCC power 150 160
GND ground 150 690
```

Die `role` jeder Position ist `main`, `power` oder `ground`.

<!-- /schemd-section -->

<!-- schemd-section: id=rows; title=Zeilen und getrennte Schaltungen -->

Innerhalb einer Spalte werden die Bauteile so geordnet, dass sich weniger Leitungen kreuzen. Dafür werden die Spalten von links nach rechts und zurück durchlaufen, standardmäßig viermal. Sind zwei Reihenfolgen gleich gut, steht das zuerst deklarierte Bauteil oben.

Schaltungen ohne gemeinsame Leitung stehen untereinander, in der Reihenfolge des Quelltexts. In einer Quantenschaltung bleiben die Gatter eines Qubits auf einer waagerechten Linie.

<!-- /schemd-section -->

<!-- schemd-section: id=direction; title=Bauteile, die sich zur Masse drehen -->

Ein Widerstand, ein Kondensator, eine Spule oder eine Diode direkt an Masse wird so gedreht, dass das Bauteil nach unten zeigt. Soll es seine Richtung behalten, schreiben Sie `orientation` in seine Optionen, zum Beispiel `[orientation=right]`. Eine Ausrichtung im Quelltext wird nie geändert. Mit `autoOrient: false` schalten Sie die Regel für das ganze Blatt ab.

<!-- /schemd-section -->

<!-- schemd-section: id=kept; title=Was erhalten bleibt -->

Geschrieben werden nur Positionen und zwei Optionen. Kommentare, Leerzeilen, Beschriftungen, Farben und alle anderen Optionen bleiben unverändert, ebenso die Reihenfolge der Zeilen.

| Im Quelltext                      | Nach dem Layout                                                             |
| --------------------------------- | --------------------------------------------------------------------------- |
| Keine oder eine relative Position | `at (x, y)`                                                                 |
| `at (x, y)`                       | Ersetzt                                                                     |
| `orientation`                     | Bleibt, oder wird bei einem Bauteil an Masse als `down` ergänzt             |
| `label-pos`                       | Geändert, wenn die Beschriftung verdeckt ist und eine freie Seite existiert |
| Definition einer Teilschaltung    | Unverändert                                                                 |
| Instanz einer Teilschaltung       | Behält ihre eigene Position                                                 |

Da sich eine Instanz nicht bewegt, kann ein anderes Bauteil auf ihr landen. Geben Sie der Instanz eine Position weit neben der Schaltung, etwa `at (100, 1200)`, oder schreiben Sie ihre Bauteile einzeln auf.

<!-- /schemd-section -->

<!-- schemd-section: id=crowded; title=Wenn das Blatt überfüllt ist -->

Nachdem die Bauteile platziert sind, zeichnet der Compiler das Blatt zur Probe. Überlappen sich Bauteile oder findet eine Leitung keinen Weg, werden alle Abstände vergrößert und das Blatt wird erneut versucht, mit dem 1,35-, 1,75- und 2,25-Fachen des ursprünglichen Abstands. `relaxationStep` im Ergebnis nennt den Versuch, der gelang, mit `0` für den ersten.

Die Beschriftungen kommen zuletzt. Liegt eine auf einer Leitung, schlägt der Compiler eine freie Seite vor, die als `label-pos` geschrieben wird. Kompiliert das Blatt damit nicht mehr, wird die Änderung verworfen.

<!-- /schemd-section -->
