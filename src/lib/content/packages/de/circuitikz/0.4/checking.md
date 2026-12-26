<!-- schemd-doc: id=checking; label=Umwandlung prüfen; title=Prüfen Sie eine umgewandelte Schaltung; summary=Wie der Konverter vor der Rückgabe die Verbindungen vergleicht, was jeder Diagnosecode bedeutet, wie Zeilen auf das TeX verweisen und welche Grenzen für Eingaben gelten.; category=Anleitungen; order=40 -->

Eine Zeichnung, die richtig aussieht, kann trotzdem eine falsche Verbindung enthalten. Der Konverter vergleicht deshalb Netze, also Gruppen von Anschlüssen, die durch Leitungen verbunden sind, und meldet nur dann Erfolg, wenn beide Seiten dieselben haben.

<!-- schemd-section: id=connectivity; title=Prüfung der Verbindungen -->

Zuerst werden die Netze aus den Koordinaten im TeX gelesen. Dann wird der erzeugte Quelltext kompiliert, und seine Netze stammen aus der Netzliste des Compilers. Bei einem Unterschied ist das Ergebnis ein Fehler `internal`, der immer auf einen Fehler im Konverter hinweist. Bitte melden Sie ihn zusammen mit der Zeichnung.

Denselben Vergleich können Sie nach eigenen Änderungen anstellen. `connectivityOf` gibt die Netze eines Blatts in fester Reihenfolge zurück, und `connectivityDifference` beschreibt den ersten Unterschied oder gibt `undefined` zurück.

```ts
import { connectivityDifference, connectivityOf, convertCircuitikz } from '@schemd/circuitikz';
import { buildNetlist, parseSchematic } from '@schemd/core';

const { source, fence } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,3) to[battery1] (0,0);
  \draw (0,3) to[R=$R_1$] (3,3) to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}`);
if (!source || !fence) throw new Error('The drawing did not convert.');

const nets = (text: string) => connectivityOf(buildNetlist(parseSchematic(text, fence)));
const original = nets(source);
console.log(original);

const edited = source.replace('C1.out -> B1.negative', 'C1.out -> B1.positive');
console.log(connectivityDifference(original, nets(edited)));
```

<!-- schemd-output -->

```text
[
  [ 'B1.negative', 'C1.out' ],
  [ 'B1.positive', 'R1.in' ],
  [ 'C1.in', 'R1.out' ]
]
B1.negative should be on the net {B1.negative, C1.out}, but is on {B1.negative}.
```

Knoten erscheinen nicht, weil ein Netz, das durch einen Knoten verläuft, ein einziges Netz ist. Ein Anschluss ohne Leitung bildet ein eigenes Netz.

<!-- /schemd-section -->

<!-- schemd-section: id=scope; title=Was die Prüfung nicht abdeckt -->

Verglichen werden nur Verbindungen. Werte werden als Text kopiert und nicht ausgewertet, `$R_1$` bleibt also ein Name. Auch das Aussehen wird nicht geprüft: Ein Symbol kann von dem abweichen, das LaTeX druckt. Sehen Sie sich die Zeichnung an, bevor Sie sie veröffentlichen.

<!-- /schemd-section -->

<!-- schemd-section: id=codes; title=Diagnosecodes -->

Jede Diagnose hat `code`, `severity`, `message`, `line`, `column` und `endColumn`. Zeilen und Spalten zählen ab 1.

| Code          | Bedeutung                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------- |
| `syntax`      | Das TeX ist unvollständig oder fehlerhaft, oder eine Zahl hat mehr als zwei Nachkommastellen |
| `unsupported` | Gültiges CircuiTikZ, das nicht umgewandelt wird, oder als Warnung ein übergangener Stil      |
| `geometry`    | Ein schräges oder zu kurzes Bauteil, überlappende Leitungen oder zu dicht stehende Bauteile  |
| `reference`   | Eine benannte Koordinate, die fehlt oder doppelt definiert ist                               |
| `limit`       | Die Eingabe überschreitet eine der unten genannten Grenzen                                   |
| `internal`    | Ein Fehler im Konverter                                                                      |

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { ok, diagnostics } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R] (3,2);
  \draw (3,0) to[C, v=$v_C$] (6,0);
\end{circuitikz}`);
console.log(ok);
for (const { code, line, column, message } of diagnostics)
	console.log(`${line}:${column} ${code}: ${message}`);
```

<!-- schemd-output -->

```text
false
3:21 unsupported: Option v is not supported; use the documented CircuiTikZ subset instead.
```

Der Konverter arbeitet in Stufen und hält nach der Stufe an, die ein Problem gefunden hat. Auch Zeile 2 ist falsch, weil ihr Widerstand schräg liegt, doch dieser Fehler `geometry` erscheint erst, wenn Zeile 3 korrigiert ist.

<!-- /schemd-section -->

<!-- schemd-section: id=source-map; title=Von einer Zeile zurück zum TeX -->

`sourceMap` hat einen Eintrag für jede nicht leere Zeile des Quelltexts. Ein Editor kann damit das TeX markieren, das zu einem Bauteil gehört, oder eine Meldung des Compilers auf die Originaldatei übertragen.

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, sourceMap } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0)
              to[C=$C_1$] (6,0);
\end{circuitikz}`);
const lines = source?.split('\n') ?? [];
for (const { schemdLine, line, column } of sourceMap)
	console.log(`${line}:${column}`, lines[schemdLine - 1]);
```

<!-- schemd-output -->

```text
2:15 resistor:R1 "R_1" at (230, 80) #amber
3:15 capacitor:C1 "C_1" at (530, 80) #cyan
3:15 R1.out -> C1.in #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Grenzen -->

| Eingabe                               | Grenze                                      |
| ------------------------------------- | ------------------------------------------- |
| Zeichen                               | 100.000 oder der Wert von `maxSourceLength` |
| Anweisungen                           | 1.024                                       |
| Elemente in einem Pfad                | 4.096                                       |
| Bauteile einschließlich Massesymbolen | 512                                         |
| Knoten                                | 512                                         |
| Tiefe der Klammern                    | 32                                          |

Der Konverter sendet nichts über ein Netzwerk und liest keine Dateien. Sie können ihn daher auf Text anwenden, der vertraulich bleiben muss.

<!-- /schemd-section -->
