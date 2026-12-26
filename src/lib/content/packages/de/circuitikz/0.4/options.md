<!-- schemd-doc: id=options; label=Beschriftungen und Optionen; title=Beschriftungen, Polarität und Optionen; summary=Bestimmen Sie, wo Beschriftungen stehen und welche erscheinen, welches Ende einer Quelle positiv ist und ob Stilwarnungen eine Umwandlung anhalten.; category=Anleitungen; order=30 -->

Manche Entscheidungen gehören in das TeX, andere in den Aufruf von `convertCircuitikz`. Was die Zeichnung bedeutet, etwa die Seite einer Beschriftung oder die Richtung einer Batterie, steht im TeX. Die Optionen des Aufrufs legen fest, wie streng die Umwandlung ist und was das fertige Blatt zeigt.

<!-- schemd-section: id=options; title=Optionen des Aufrufs -->

| Option            | Standard                       | Bedeutung                                                         |
| ----------------- | ------------------------------ | ----------------------------------------------------------------- |
| `title`           | `Converted CircuiTikZ circuit` | Zugänglicher Name der Zeichnung, bis 120 Zeichen                  |
| `labels`          | `both`                         | Zeigt beides (`both`), nur `value`, nur `id` oder nichts (`none`) |
| `strict`          | `false`                        | Behandelt jede Warnung als Fehler                                 |
| `maxSourceLength` | `100000`                       | Längste Eingabe, bis `1000000` Zeichen                            |

Eine unbekannte Option oder ein falscher Wert löst einen `TypeError` aus. Das ist ein Fehler im Programm, der mit der Zeichnung nichts zu tun hat, und steht deshalb nicht unter den Diagnosen.

CircuiTikZ zeigt nur die Beschriftung eines Bauteils, schemd auch seine ID. Mit `labels: 'value'` sieht das Blatt dem Original ähnlicher:

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, fence } = convertCircuitikz(
	String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) to[C, l_=$C_1$] (3,-3);
\end{circuitikz}`,
	{ title: 'Labels only', labels: 'value' }
);
console.log(fence);
console.log(source);
```

<!-- schemd-output -->

```text
{ bounds: 'auto', title: 'Labels only', labels: 'value' }
resistor:R1 "R_1" at (230, 80) #amber
capacitor:C1 "C_1" at (380, 230) #cyan [orientation=down label-pos=left]

R1.out -> C1.in #amber [ortho]

```

<!-- /schemd-section -->

<!-- schemd-section: id=label-sides; title=Seite einer Beschriftung -->

`R=text` und `l=text` überlassen die Seite dem Compiler. Die anderen Schlüssel legen sie fest, gesehen in Zeichenrichtung des Segments:

| Schlüssel          | Seite des Pfads | Nach rechts gezeichnet | Nach unten gezeichnet |
| ------------------ | --------------- | ---------------------- | --------------------- |
| `l^=`, `a^=`       | Links           | Oben                   | Rechts                |
| `l_=`, `a=`, `a_=` | Rechts          | Unten                  | Links                 |

Die Seite steht im Quelltext als `label-pos`. Weder `invert` noch die Spannungsrichtung ändert sie.

<!-- /schemd-section -->

<!-- schemd-section: id=polarity; title=Welches Ende positiv ist -->

Eine Batterie oder Spannungsquelle hat ihr positives Ende am Anfang des Segments, sofern `voltage dir` an der Umgebung es nicht wie in CircuiTikZ umkehrt:

| `voltage dir` | Batterie, positiv am | `V` und `sV`, positiv am |
| ------------- | -------------------- | ------------------------ |
| Nicht gesetzt | Anfang               | Anfang                   |
| `old`         | Anfang               | Ende                     |
| `noold`       | Anfang               | Anfang                   |
| `RP`          | Ende                 | Ende                     |
| `EF`          | Ende                 | Anfang                   |

Stromquellen verlaufen immer vom Anfang zum Ende. Um ein einzelnes Bauteil umzukehren, ergänzen Sie `invert`:

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

for (const [environment, keys] of [
	['', 'battery1'],
	['[voltage dir=RP]', 'battery1'],
	['', 'battery1, invert']
]) {
	const { source } = convertCircuitikz(`\\begin{circuitikz}${environment}
\\draw (0,0) to[${keys}] (3,0) to[R] (6,0);
\\end{circuitikz}`);
	console.log(source?.split('\n').at(-2));
}
```

<!-- schemd-output -->

```text
B1.negative -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
```

Eine Quelle mit `V=$E$` oder `I=$J$` lässt sich nicht umkehren, weil CircuiTikZ den Pfeil dieses Texts nach vorn zeigen lässt. Schreiben Sie `to[V, invert, l=$E$]`, das eine einfache Beschriftung hat.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Europäische und amerikanische Symbole -->

`[european resistors]` an der Umgebung zeichnet `R` als Rechteck, `[american resistors]` als Zickzack. Das Paar für Spulen wirkt genauso. Sind beide vorhanden, zählt die letzte Angabe. Das umgewandelte Bauteil trägt `[standard=iec]`, sodass ein gemischtes Blatt gemischt bleibt.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Warnungen und strenger Modus -->

Farben, Linienstärken, `dashed`, `mirror` und die Punkte von `*-*` haben im umgewandelten Blatt keine Entsprechung. Sie werden mit einer Warnung übergangen, und `ok` bleibt true. Mit `strict: true` ist jede davon ein Fehler, und es gibt keinen Quelltext.

Der strenge Modus eignet sich für einen Test, der zeigen muss, dass nichts verloren ging. Geben Sie sonst die Warnungen aus und prüfen Sie die Zeichnung.

<!-- /schemd-section -->
