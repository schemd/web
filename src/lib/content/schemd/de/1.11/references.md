<!-- schemd-doc: id=references; label=Spannungen und Ströme; title=Kennzeichnen Sie Spannungen und Ströme in einer Zeichnung; summary=Ergänzen Sie einen Schaltplan um Spannungspolarität und Stromrichtung, wählen Sie den Platz jeder Markierung und lesen Sie nach, was der Compiler ablehnt.; category=Diagramme erstellen; order=24 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

Eine Analyse beginnt mit gewählten Richtungen: Diese Spannung ist hier positiv, jener Strom fließt dorthin. Seit 1.10 lassen sich beide Festlegungen als Referenzen in den Quelltext schreiben. Eine Referenz ist eine Markierung in der Zeichnung. Sie verändert weder die Netzliste noch die Leitungsführung.

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

Jede Referenz belegt eine Zeile, neben den Bauteilen und den Verbindungen. Beschriftung und Farbe können entfallen, ebenso die Optionen. Eine Referenz ohne Beschriftung zeigt nur ihren Pfeil oder ihre Vorzeichen, und die Standardfarbe ist `#slate`.

<!-- schemd-section: id=voltage; eyebrow=01 / Spannung; title=Legen Sie das positive Ende einer Spannung fest; example-title=Spannungsteiler mit Spannungen und Strom; example-summary=Der Pfeil jeder Spannung zeigt auf ihren positiven Anschluss, der Strompfeil zeigt entlang der Leitung. -->

`voltage across A.port -> B.port` legt fest, dass der erste Anschluss der positive ist. Die Markierung steht also für V(A) − V(B). Standardmäßig ist sie ein Pfeil, dessen Spitze am positiven Anschluss liegt. Mit `style=signs` erscheinen stattdessen ein Plus und ein Minus.

```schemd bounds="auto" title="Divider with its voltages and current"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "2.2 k\Omega" at (290, 90) #amber
resistor:R2 "1 k\Omega" at (480, 200) #amber [orientation=down label-pos=left]
ground:G1 at (290, 350) #slate [labels=none]

V1.positive -> R1.in #purple [ortho]
R1.out -> R2.in #cyan [ortho]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]

voltage "V_1" across R1.in -> R1.out
voltage "V_2" across R2.in -> R2.out
current "I" along V1.positive -> R1.in
```

Die beiden Anschlüsse dürfen zu einem Bauteil oder zu zwei verschiedenen Bauteilen gehören, und keine Leitung muss sie verbinden. Sie müssen nur an verschiedenen Punkten des Blattes liegen.

Eine Referenz hält eine Vereinbarung fest. Sie sagt nichts darüber aus, wie eine Quelle aufgebaut ist. In der folgenden Abbildung liegt das Plus von `V_A` am negativen Pol der Batterie, daher ergibt eine Messung von `V_A` −1,5 V. Die Batterie und ihre Leitungen bleiben, wie sie waren.

```schemd bounds="auto" title="Two conventions on one loop"
source:VB "1.5 V" at (120, 200) #blue [type=battery orientation=up label-pos=left]
load:LP "lamp" at (420, 200) #emerald [type=lamp orientation=down label-pos=right]

VB.positive -> LP.in #purple [ortho]
LP.out -> VB.negative #slate [ortho]

voltage "V_A" across VB.negative -> VB.positive #rose [side=right style=signs]
voltage "V_B" across LP.in -> LP.out #blue [side=left style=signs]
current "I_A" along LP.in -> VB.positive #rose
```

<!-- /schemd-section -->

<!-- schemd-section: id=current; eyebrow=02 / Strom; title=Führen Sie einen Strom entlang einer Leitung oder durch ein Bauteil; example-title=Ströme an einem Knoten; example-summary=Drei Ströme folgen Leitungen, der vierte fließt durch einen Widerstand. -->

`current along A.port -> B.port` zeigt vom ersten Anschluss zum zweiten. Der Weg muss in der Schaltung vorhanden sein: Beide Anschlüsse liegen an einem Bauteil, oder genau eine Verbindung führt vom einen zum anderen. Diese Verbindung darf in umgekehrter Reihenfolge deklariert sein.

```schemd bounds="auto" title="Currents at a node"
port:IN at (90, 160) #blue
junction:N1 at (330, 160) #cyan [labels=none]
resistor:RA "470 \Omega" at (560, 160) #amber
resistor:RB "1 k\Omega" at (330, 310) #amber [orientation=down label-pos=right]
port:OUT at (760, 160) #emerald
ground:G2 at (330, 440) #slate [labels=none]

IN.out -> N1.node #purple [ortho]
N1.node -> RA.in #cyan [ortho]
N1.node -> RB.in #cyan [ortho]
RA.out -> OUT.in #emerald [ortho]
RB.out -> G2.in #slate [ortho]

current "I_1" along IN.out -> N1.node
current "I_2" along N1.node -> RA.in
current "I_3" along N1.node -> RB.in [side=left]
current "I_4" along RA.in -> RA.out [side=top pos=after]
```

An `N1` liefert der kirchhoffsche Knotensatz

$$
I_1 = I_2 + I_3
$$

und die Zeichnung zeigt nun die Vorzeichen, von denen die Gleichung ausgeht. Ergibt die Lösung einen negativen Wert, so fließt der tatsächliche Strom gegen die Pfeilrichtung.

Führen zwei Verbindungen zwischen denselben Anschlüssen, ist der Weg nicht eindeutig, und der Compiler meldet dies. Behalten Sie eine der Verbindungen bei, oder führen Sie den Strom durch ein Bauteil.

<!-- /schemd-section -->

<!-- schemd-section: id=position; eyebrow=03 / Position; title=Wählen Sie den Platz der Markierung; example-title=Invertierender Verstärker mit Eingangsstrom; example-summary=Derselbe Strom fließt durch beide Widerstände, weil fast keiner in den Verstärker fließt. -->

| Option  | Gilt für  | Werte                                        | Standard |
| ------- | --------- | -------------------------------------------- | -------- |
| `side`  | beide     | `auto`, `top`, `bottom`, `left` oder `right` | `auto`   |
| `style` | `voltage` | `arrow` oder `signs`                         | `arrow`  |
| `pos`   | `current` | `before`, `mid` oder `after`                 | `mid`    |

`side` bezieht sich auf das Blatt, unabhängig von der Ausrichtung des Bauteils. Eine Markierung an einem waagerechten Weg erlaubt `top` oder `bottom`, eine an einem senkrechten Weg `left` oder `right`. `pos` verschiebt einen Strom auf ein Viertel, die Hälfte oder drei Viertel seines Weges.

```schemd bounds="auto" title="Inverting amplifier with its input current"
port:VI "V_{in}" at (80, 180) #blue
resistor:R1 "10 k\Omega" at (240, 180) #amber
junction:NX at (380, 180) #cyan [labels=none]
resistor:RF "100 k\Omega" at (560, 60) #amber
amplifier:U1 at (560, 200) #purple [type=opamp labels=none]
junction:NO at (720, 200) #purple [labels=none]
port:VO "V_{out}" at (860, 200) #emerald
ground:G3 at (440, 330) #slate [labels=none]

VI.out -> R1.in #rose [ortho]
R1.out -> NX.node #amber [ortho]
NX.node -> U1.negative #cyan [ortho]
NX.node -> RF.in #cyan [ortho]
RF.out -> NO.node #purple [ortho]
U1.out -> NO.node #purple [ortho]
NO.node -> VO.in #emerald [ortho]
U1.positive -> G3.in #slate [ortho]

current "I" along R1.in -> R1.out [side=bottom]
current "I" along RF.in -> RF.out [side=bottom]
voltage "V_{RF}" across RF.in -> RF.out [side=top]
```

Mit `side=auto` sucht der Compiler einen Platz, der weder Bauteil noch Leitung noch Text verdeckt. Er entfernt sich in Schritten von 15 Einheiten vom Weg, höchstens 90, und prüft bei jedem Schritt beide Seiten. Verdeckt jeder Platz etwas, verwendet er den mit der geringsten Überdeckung. Referenzen überlappen einander nie.

[`checkLabelOverlaps`](/docs/1.11/diagnostics#structured) führt auf, was eine Markierung noch verdeckt, mit der Rolle `annotation`. Eine längere Leitung oder ein anderer Wert für `side` behebt dies meist. Auf einem Blatt fester Größe kann eine Markierung außerdem den Rand erreichen, was ein Fehler ist. `bounds="auto"` schafft den nötigen Platz.

<!-- /schemd-section -->

<!-- schemd-section: id=blocks; eyebrow=04 / Blöcke; title=Schreiben Sie Referenzen in eine Teilschaltung; example-title=Zwei Messwiderstände aus einem Block; example-summary=Jede Instanz gibt dem Strom und der Spannung ihre eigene Nummer. -->

Eine [Teilschaltung](/docs/1.11/subcircuits) kann Referenzen enthalten, und jede Instanz zeichnet ihre eigene Kopie. Parameter wirken auch in ihren Beschriftungen.

```schemd bounds="auto" title="Two sense resistors from one block"
subcircuit sense [n value="0.1 \Omega"] {
  resistor:RS "{{value}}" at (0, 0) #amber
  current "I_{{n}}" along RS.in -> RS.out [side=top]
  voltage "V_{{n}}" across RS.in -> RS.out [side=bottom style=signs]
  expose in = RS.in
  expose out = RS.out
}

port:P1 at (80, 110) #blue
port:P2 at (80, 300) #blue
sense:S1 at (260, 110) [n=1]
sense:S2 at (260, 300) [n=2 value="0.05 \Omega"]
port:Q1 at (440, 110) #emerald
port:Q2 at (440, 300) #emerald

P1.out -> S1.in #purple [ortho]
P2.out -> S2.in #purple [ortho]
S1.out -> Q1.in #emerald [ortho]
S2.out -> Q2.in #emerald [ortho]
```

Außerhalb des Blocks kann eine Referenz einen herausgeführten Anschluss wie `S1.in` verwenden. Der Compiler löst ihn zum inneren Bauteil auf.

<!-- /schemd-section -->

<!-- schemd-section: id=tools; eyebrow=05 / Werkzeuge; title=Lesen und bearbeiten Sie Referenzen im Programm -->

Das kompilierte Dokument führt die Referenzen in der Reihenfolge des Quelltexts auf, und die Source-Map nennt die Zeile jeder einzelnen. Beide Listen fehlen, wenn der Quelltext keine Referenz enthält.

```ts
import { compileSchematic } from '@schemd/core';

const { document, sourceMap } = compileSchematic(source, fence);
document.annotations?.[0];
// { quantity: 'voltage', label: 'V_1', from: { componentId: 'R1', port: 'in' }, … }
sourceMap.annotations?.[0];
```

- [`formatSchematicDocument`](/docs/1.11/machine-interfaces) schreibt sie hinter die Verbindungen, und [`parseSchematicSvg`](/docs/1.11/reading-back) gewinnt sie aus einer Zeichnung im Modus `full` zurück.
- Wenn `patchSchematicSource` eine Verbindung entfernt, entfernt es auch die Ströme, die dieser Verbindung folgen.
- `limits.maxAnnotations` legt fest, wie viele Referenzen ein Dokument enthalten darf. Der Standardwert ist 512, gezählt nach der Expansion der Teilschaltungen.
- [`@schemd/json`](/docs/json/latest/document-format#annotations) besitzt ab Version 0.2.0 eine entsprechende Liste `annotations`.

<!-- /schemd-section -->

<!-- schemd-section: id=errors; eyebrow=06 / Fehler; title=Was der Compiler ablehnt -->

| Untercode                  | Bedeutung                                                                 | Korrektur                                                     |
| -------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `self-annotation`          | Beide Enden sind derselbe Anschluss                                       | Nennen Sie zwei Anschlüsse                                    |
| `missing-current-branch`   | Keine Verbindung führt zwischen den Enden eines Stroms                    | Folgen Sie jeweils einer Leitung oder einem einzelnen Bauteil |
| `ambiguous-current-branch` | Mehrere Verbindungen führen zwischen ihnen                                | Behalten Sie eine der Verbindungen bei                        |
| `competing-annotation`     | Zwei Referenzen derselben Art verlangen denselben Platz an einem Weg      | Ändern Sie `side` oder `pos`, oder entfernen Sie eine davon   |
| `annotation-limit`         | Das Dokument enthält mehr Referenzen, als `limits.maxAnnotations` erlaubt | Entfernen Sie einige, oder erhöhen Sie die Grenze             |

Ein `side`, das in Richtung des Weges liegt, ist ein `geometry`-Fehler. Die Meldung nennt die beiden passenden Seiten.

<!-- /schemd-section -->
