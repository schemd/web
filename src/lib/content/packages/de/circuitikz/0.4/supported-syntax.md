<!-- schemd-doc: id=supported-syntax; label=Unterstützte Syntax; title=CircuiTikZ-Syntax, die umgewandelt wird; summary=Bauteile, Koordinaten, Pfadoperationen und Beschriftungen, die Version 0.4 umwandelt, dazu das, was abgelehnt wird, und was Sie an seiner Stelle schreiben.; category=Anleitungen; order=20 -->

Der Konverter kennt einen festen Teil von CircuiTikZ und lehnt den Rest ab. Diese Seite listet diesen Teil auf. Jeden Namen aus CircuiTikZ 1.8.7 mit seinem Status finden Sie in der [Übersicht](https://github.com/schemd/circuitikz#support-matrix) im Repository.

<!-- schemd-section: id=statements; title=Anweisungen -->

Innerhalb der Umgebung werden zwei Anweisungen gelesen:

- `\draw[options] path;`
- `\coordinate (name) at (x,y);`

Eine `\node`-Anweisung wird abgelehnt, ebenso Schleifen und andere TikZ-Befehle. Jede Anweisung endet mit einem Semikolon.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Bauteile -->

Bauteile stehen in `to[...]`. Die Anschlüsse sind vom Anfang bis zum Ende des Segments angegeben.

| CircuiTikZ                                                      | schemd                        | Anfang → Ende           |
| --------------------------------------------------------------- | ----------------------------- | ----------------------- |
| `R`, `resistor`, `american resistor`                            | `resistor`                    | `in` → `out`            |
| `european resistor`                                             | `resistor [standard=iec]`     | `in` → `out`            |
| `C`, `capacitor`                                                | `capacitor`                   | `in` → `out`            |
| `L`, `inductor`, `american inductor`, `cute inductor`           | `inductor`                    | `in` → `out`            |
| `european inductor`                                             | `inductor [standard=iec]`     | `in` → `out`            |
| `battery`, `battery1`, `battery2`                               | `source [type=battery]`       | `positive` → `negative` |
| `V`, `vsource`, `voltage source`, `european voltage source`     | `source [type=voltage-dc]`    | `positive` → `negative` |
| `sV`, `vsourcesin`, `sinusoidal voltage source`                 | `source [type=voltage-ac]`    | `positive` → `negative` |
| `I`, `isource`, `current source`, `european current source`     | `source [type=current-dc]`    | `positive` → `negative` |
| `sI`, `isourcesin`, `sinusoidal current source`                 | `source [type=current-ac]`    | `positive` → `negative` |
| `D`, `diode`, `empty diode`, `full diode`                       | `diode`                       | `anode` → `cathode`     |
| `zD`                                                            | `diode [type=zener]`          | `anode` → `cathode`     |
| `leD`                                                           | `diode [type=led]`            | `anode` → `cathode`     |
| `nos`, `normal open switch`, `ospst`, `cspst`, `switch`, `spst` | `switch [type=spst]`          | `in` → `out`            |
| `ncs`, `normal closed switch`                                   | `switch [type=spst-closed]`   | `in` → `out`            |
| `push button`, `nopb`, `normally open push button`              | `switch [type=pushbutton]`    | `in` → `out`            |
| `ncpb`, `normally closed push button`                           | `switch [type=pushbutton-nc]` | `in` → `out`            |
| `lamp`, `bulb`                                                  | `load [type=lamp]`            | `in` → `out`            |
| `fuse`                                                          | `protection [type=fuse]`      | `in` → `out`            |
| `ammeter` oder `rmeter` mit `t=A`                               | `meter [type=ammeter]`        | `in` → `out`            |
| `voltmeter` oder `rmeter` mit `t=V`                             | `meter [type=voltmeter]`      | `in` → `out`            |

`short` ist eine einfache Leitung. `open` zeichnet nichts und lässt beide Seiten unverbunden. Massesymbole sind Nodes, die direkt nach einem Punkt stehen: `node[ground] {}`, `node[sground] {}` oder `node[cground] {}`.

Einige Symbole sehen anders aus als in CircuiTikZ, obwohl die Verbindungen gleich sind. Die europäische Spannungsquelle etwa wird als Kreis mit Plus- und Minuszeichen gezeichnet.

<!-- /schemd-section -->

<!-- schemd-section: id=paths; title=Koordinaten und Pfade -->

| Schreibweise            | Bedeutung                                                            |
| ----------------------- | -------------------------------------------------------------------- |
| `(3,2)`, `(3cm,2cm)`    | Ein Punkt mit höchstens zwei Nachkommastellen                        |
| `+(1,0)`, `++(1,0)`     | Relativ zum letzten Punkt, ohne und mit dessen Verschiebung          |
| `(a)`, `coordinate (a)` | Ein benannter Punkt und seine Definition innerhalb eines Pfads       |
| `cycle`                 | Zurück zum Anfang des Pfads, nach einer Leitung                      |
| `--`                    | Eine gerade Leitung                                                  |
| `\|-`, `-\|`            | Eine Leitung mit einer Ecke, zuerst senkrecht oder zuerst waagerecht |

Ein Bauteil muss auf einem waagerechten oder senkrechten Segment von mindestens 0,84 Einheiten liegen, weil das Symbol eine feste Größe hat. Überlappende Leitungen werden abgelehnt. Das gilt auch für eine Leitung, die in der Mitte einer anderen endet, da TikZ beide berührend zeichnet, ohne sie zu verbinden. Teilen Sie die längere Leitung an diesem Punkt:

```tex
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) -- (4,0) -- (6,0) to[R=$R_2$] (9,0);
  \draw (4,0) to[C=$C_1$] (4,-3) node[ground] {};
\end{circuitikz}
```

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Text in Beschriftungen -->

Außerhalb des Mathematikmodus darf eine Beschriftung Buchstaben und Ziffern jeder Sprache, Leerzeichen und die Zeichen `. , - + / ( ) : '` enthalten. Auch Symbole wie `°`, `±` und `≤` sind erlaubt.

Formeln stehen zwischen Dollarzeichen oder in `\ensuremath{...}`. Tief- und Hochstellung funktionieren, ebenso griechische Buchstaben und die anderen Befehle, die der Compiler kennt. `\mathrm` wird entfernt, da schemd Buchstaben aufrecht zeichnet. Ein Index außerhalb der Formel, wie in `R=R_1`, wird wie in LaTeX abgelehnt.

<!-- /schemd-section -->

<!-- schemd-section: id=not-supported; title=Was abgelehnt wird -->

Dies sind die häufigen Fälle mit einer Änderung, nach der sich die Zeichnung umwandeln lässt:

| Konstrukt                                       | Was Sie tun können                                                 |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| Transistoren, Operationsverstärker, Logikgatter | Ergänzen Sie sie von Hand im schemd-Quelltext                      |
| Gesteuerte, amerikanische und Rauschquellen     | Verwenden Sie `V` oder `I`, wo die Bedeutung es zulässt            |
| Pfeile mit `v=` und `i=` neben einem Bauteil    | Entfernen Sie sie, oder schreiben Sie den Text in die Beschriftung |
| `[european]` an der Umgebung                    | Schreiben Sie `[european resistors, european inductors]`           |
| `n=` oder `name=` an einem Bauteil              | Entfernen Sie die Angabe                                           |
| Mehr als zwei Nachkommastellen                  | Runden Sie die Koordinate                                          |
| Eine Leitung mit offenem Ende                   | Führen Sie sie zu einem Bauteil, oder entfernen Sie sie            |

Die Ablehnung nennt das Konstrukt und seine Position. Fehlt ein Name, den Sie brauchen, eröffnen Sie ein Issue im [Repository](https://github.com/schemd/circuitikz/issues).

<!-- /schemd-section -->
