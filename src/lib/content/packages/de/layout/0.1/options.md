<!-- schemd-doc: id=options; label=Optionen und Ergebnis; title=Optionen und Ergebnis des Layouts; summary=Alle Optionen von layoutSchematic mit Standardwert, die Felder eines guten und eines fehlgeschlagenen Ergebnisses und die Grenzen, die Sie kennen sollten.; category=Anleitungen; order=30 -->

`layoutSchematic(source, options)` nimmt den Text und ein Objekt entgegen. Alle Optionen haben Standardwerte, und die meisten Blätter brauchen nur `fence`.

<!-- schemd-section: id=options; title=Optionen -->

| Option           | Standard                | Bedeutung                                                           |
| ---------------- | ----------------------- | ------------------------------------------------------------------- |
| `fence`          | `Schematic`, `auto`     | Titel, Größe, Beschriftungen, Norm und Grenzen wie beim Compiler    |
| `origin`         | `{ x: 100, y: 120 }`    | Wo die erste Spalte und Zeile beginnen                              |
| `columnGap`      | `80`                    | Freier Raum zwischen zwei Spalten                                   |
| `rowGap`         | `70`                    | Freier Raum zwischen zwei Zeilen                                    |
| `groupGap`       | `110`                   | Abstand zwischen Schaltungen ohne gemeinsame Leitung                |
| `snap`           | `10`                    | Koordinaten sind Vielfache dieser Zahl                              |
| `crossingSweeps` | `4`                     | Wie oft die Zeilen neu geordnet werden, um Kreuzungen zu verringern |
| `autoOrient`     | `true`                  | Dreht passive Bauteile, die an Masse liegen                         |
| `resolveLabels`  | `true`                  | Verschiebt eine verdeckte Beschriftung auf eine freie Seite         |
| `relaxScales`    | `[1, 1.35, 1.75, 2.25]` | Faktoren für die Abstände, die der Reihe nach versucht werden       |

Übergeben Sie dasselbe `fence`, mit dem Sie kompilieren. Die Größe einer Beschriftung hängt von `labels` ab, die mancher Symbole von `standard`. Mit anderen Einstellungen passt das Blatt daher womöglich nicht mehr.

Die Werte werden nicht geprüft. Bei einem negativen Abstand etwa überlappen sich die Bauteile, und das Ergebnis schlägt fehl.

<!-- /schemd-section -->

<!-- schemd-section: id=spacing; title=Abstände ändern -->

Die Abstände werden zwischen den Rändern der Bauteile samt Beschriftung gemessen. Ein größerer `columnGap` lässt Platz für Netznamen auf den Leitungen.

```ts
import { layoutSchematic } from '@schemd/layout';

const source = `port:IN "In" #blue
resistor:R1 "1 k" #amber
port:OUT "Out" #emerald
IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho]`;

for (const columnGap of [40, 80, 160]) {
	const result = layoutSchematic(source, { columnGap });
	if (result.ok)
		console.log(
			columnGap,
			result.sheet.width,
			result.placements.map(({ x }) => x)
		);
}
```

<!-- schemd-output -->

```text
40 400 [ 150, 280, 410 ]
80 480 [ 150, 320, 490 ]
160 640 [ 150, 400, 650 ]
```

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Ergebnis lesen -->

Prüfen Sie zuerst `ok`. Ein gutes Ergebnis hat diese Felder:

| Feld               | Inhalt                                                                      |
| ------------------ | --------------------------------------------------------------------------- |
| `source`, `fence`  | Was Sie an `compileSchematic` übergeben                                     |
| `placements`       | `id`, `x`, `y`, `layer`, `row`, `role` und nach einer Drehung `orientation` |
| `relaxationStep`   | Index des Faktors, mit dem es gelang                                        |
| `labelAdjustments` | Verschobene Beschriftungen mit ihrer neuen Seite                            |
| `labelOverlaps`    | Beschriftungen, die noch verdeckt sind                                      |
| `sheet`            | Position und Größe der Zeichnung                                            |
| `netlist`, `rules` | Die Netze und die Befunde der Entwurfsregeln                                |
| `routing`          | Der Bericht des Compilers zu den Leitungen                                  |

Sehen Sie sich `labelOverlaps` an, denn auch ein Blatt mit einer verdeckten Beschriftung gilt als gutes Ergebnis. Verschieben Sie eine solche Beschriftung mit `label-pos`, oder kürzen Sie sie.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Wenn es fehlschlägt -->

Ein fehlgeschlagenes Ergebnis hat `diagnostics`, jeweils mit einer Zeile und einer Meldung des Compilers. Ist der Text selbst falsch, so ist `source` Ihr eigener Text, und nichts wurde platziert. Ergab kein Faktor ein passendes Blatt, enthalten `source` und `placements` den letzten Versuch. Sie können ihn zeichnen, um zu sehen, wo der Platz fehlt.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`resistor:R1 #amber
resistor:R2 #amber
R1.gate -> R2.in #amber [ortho]`);

if (!result.ok)
	for (const { line, subcode, message, hint } of result.diagnostics)
		console.log(line, subcode, message, hint);
```

<!-- schemd-output -->

```text
3 invalid-port Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

In Version 0.1 löst ein Fall eine Ausnahme aus. Überlappen sich Bauteile, die bereits Koordinaten haben, untereinander oder mit einer Instanz einer Teilschaltung, wird vor Beginn des Layouts ein `SchematicSyntaxError` ausgelöst. Entfernen Sie vorher die alten Koordinaten, oder fangen Sie den Fehler ab.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Grenzen für Eingaben -->

Es gelten die Grenzen des Compilers, und `fence.limits` setzt sie herab. Legen Sie sie fest, wenn der Quelltext von außerhalb Ihres Programms kommt. Große Schaltungen dauern länger, weil jeder Versuch das ganze Blatt kompiliert. Führen Sie das Layout in einem Worker aus, wenn eine Seite bedienbar bleiben muss.

<!-- /schemd-section -->
