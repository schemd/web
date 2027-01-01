<!-- schemd-doc: id=diagnostics; label=Diagnosen; title=Erkennen Sie alle Probleme auf einen Blick; summary=diagnoseSchematic meldet alle Probleme eines Dokuments in einem einzigen Aufruf – jeweils mit Zeile, Spaltenbereich und stabilem Code.; category=Diagramme erstellen; order=47 -->

<!-- schemd-section: id=all-at-once; eyebrow=01 / Bericht; title=Alle Probleme in Quelltextreihenfolge; example-title=Der korrigierte Hochpass; example-summary=Das untenstehende Dokument nach Behebung beider Diagnosen. -->

`compileSchematic` bricht beim ersten Problem ab, denn ein Compiler, der bereits einen Fehler festgestellt hat, kann das Dokument nicht zeichnen. Ein Editor benötigt jedoch sämtliche Fehler auf einmal – jeweils mit exaktem Verweis auf die zu unterstreichenden Zeichen. Genau das liefert `diagnoseSchematic`.

```ts
import { diagnoseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="760x420" title="Filter"')!;
const diagnostics = diagnoseSchematic(source, fence);
// [{ code, message, line, column, endColumn, severity }, …]
```

Es wirft nur dann eine Ausnahme, wenn die übergebenen Argumente gar kein Dokument darstellen. Für jeden Fehler innerhalb des Dokuments liefert es eine Liste in Quelltextreihenfolge zurück; eine leere Liste bedeutet, dass das Dokument fehlerfrei kompiliert. Für folgenden Quelltext:

```text
source:VAC "V_{ac}" at (90, 170) #blue [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan [rating=50V]
resistor:R4 "10 k\Omega" below C9 by 80 #amber [orientation=down]
```

werden beide Probleme gemeinsam zurückgegeben, jeweils mit dem Spaltenbereich des fehlerhaften Tokens:

```text
2:37–55  option     Option rating is not supported.
3:32–34  placement  R4 is placed relative to C9, which the document never declares.
                    Declare C9 anywhere in the document, or place R4 with at (x, y).
```

Spalten sind einsbasiert und `endColumn` ist exklusiv. Damit liefert `line.slice(column - 1, endColumn - 1)` exakt den beanstandeten Textausschnitt. In Zeile 2 ist dies das Ende der Deklaration, `#cyan [rating=50V]`, wo die ungültige Option steht, und in Zeile 3 ist es `C9`. Jede Meldung beschreibt zusätzlich zum eigentlichen Fehler, wie er sich beheben lässt.

```schemd bounds="760x600" title="The corrected high-pass filter"
source:VAC "V_{ac}" at (90, 170) #emerald [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan
resistor:R4 "10 k\Omega" below C4 by 80 #amber [orientation=down]
ground:G4 "0 V" below R4 by 20 aligned-x with R4 #slate

VAC.positive -> C4.in #purple [ortho]
C4.out -> R4.in #purple [ortho]
R4.out -> G4.in #slate [ortho]
VAC.negative -> G4.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=codes; eyebrow=02 / Codes; title=Ein stabiler Code für jede Fehlerart; example-title=Ein fehlerfreies Dokument; example-summary=Deklarationen, Referenzen und Topologie bestehen die Prüfung, sodass Platzierung, Geometrie und Leitungsführung ausgeführt werden. -->

Jede Diagnose trägt einen `code`, nach dem eine Host-Anwendung verzweigen kann, ohne Fließtext parsen zu müssen. `SCHEMATIC_DIAGNOSTIC_CODES` listet die Codes in der Reihenfolge auf, in der der Compiler ihnen begegnet:

| Code        | Ausgelöst durch                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `syntax`    | eine Zeile, die weder eine Deklaration noch eine Verbindung noch Blocksyntax ist                      |
| `option`    | eine unbekannte, doppelte oder falsch typisierte Option für den angegebenen Bauteiltyp                |
| `limit`     | ein Dokument, das eines seiner [Ressourcenbudgets](/docs/1.12/limits) überschreitet                   |
| `reference` | eine Verbindung zu einem nicht existierenden Bauteil oder Anschluss                                   |
| `topology`  | widersprüchliche Netze an einem Anschluss oder eine nicht passende Busbreite                          |
| `placement` | eine Beziehung ins Leere, einen Zyklus, einen negativen Abstand oder eine zu lange Kette              |
| `geometry`  | ein Bauteil außerhalb der Abmessungen, überlappende Bauteilkörper oder eine unmögliche Anpassung      |
| `routing`   | eine Leitung, die der Router nicht verlegen konnte, samt Hinweis darauf, was verschoben werden sollte |

Zwei Regeln halten die Liste verlässlich. Erstens zieht eine fehlerhafte Deklaration keine Folgefehler nach sich. Ihre ID wird vorgemerkt, sodass ein verschriebener Bauteiltyp in einer Zeile nicht auf jeder damit verdrahteten Zeile erneut als unbekanntes Bauteil gemeldet wird. Zweitens laufen Geometrie und Leitungsführung nur für ein Dokument mit fehlerfreien Deklarationen. Ein Dokument mit defekter Deklaration zu zeichnen, würde etwas darstellen, das der Autor so nie geschrieben hat.

Referenzen werden anders behandelt. Der Name eines Anschlusses hängt allein vom Typ seines Bauteils ab und niemals von dessen Position. Eine fehlerhafte relative Platzierung verdeckt daher keinen falsch geschriebenen Anschluss an anderer Stelle, und sämtliche Verbindungen werden weiterhin geprüft.

```schemd bounds="760x440" title="A sound document"
port:ACK2 at (100, 120) #emerald
xnor:G9 "XNOR" right-of ACK2 by 160 #purple [inputs=2]
port:SAME right-of G9 by 160 #emerald
clock:STB "CLK_EN" below G9 by 110 aligned-x with G9 #amber

ACK2.out -> G9.in1 #purple [ortho digital]
STB.out -> G9.in2 #cyan [ortho digital]
G9.out1 -> SAME.in #emerald [ortho digital]
```

<!-- /schemd-section -->

<!-- schemd-section: id=editors; eyebrow=03 / Editoren; title=Unterstreichen Sie Fehler genau dort, wo sie eingegeben wurden; example-title=Live im Playground; example-summary=Der Playground unterstreicht exakt diese Spalten bereits während der Eingabe. -->

Ein geworfener Fehler trägt dieselben Felder. `SchematicSyntaxError` stellt `line`, `column`, `endColumn` und `code` bereit, sodass eine Host-Anwendung, die direkt kompiliert, das gemeldete Problem unterstreichen kann, ohne die Diagnose-API überhaupt aufzurufen:

```ts
try {
	compileSchematic(source, fence);
} catch (error) {
	if (error instanceof SchematicSyntaxError) {
		underline(error.line, error.column, error.endColumn, error.message);
	}
}
```

Eine Zeile, die durch einen Parameter einer [Teilschaltung](/docs/1.12/subcircuits) umgeschrieben wurde, trägt keine Spaltenangabe, da ihre Spalten auf Text verweisen würden, den der Autor so nie geschrieben hat. Ihre Zeilennummer verweist dennoch auf die Deklaration.

Der [Playground](/playground/1.3.0) verfährt während der Eingabe genau nach diesem Prinzip. Er unterstreicht jeden gemeldeten Bereich und listet die Probleme neben dem Quelltext auf. Bis das Dokument wieder fehlerfrei ist, bleibt die zuletzt erfolgreich kompilierte Zeichnung abgeblendet sichtbar.

```schemd bounds="760x340" title="Live in the playground"
port:AUD "A" at (100, 150) #rose
capacitor:CC9 "47 \mu F" right-of AUD by 150 #slate [type=polarized]
load:SPK "speaker" right-of CC9 by 150 #emerald [type=speaker]

AUD.out -> CC9.in #amber [ortho]
CC9.out -> SPK.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=structured; eyebrow=04 / Strukturiert; title=Subcodes, Korrekturhinweise und Überlappungsprüfungen für Beschriftungen; example-title=Freistehende Beschriftungen nach der Prüfung; example-summary=Durch das Verschieben der Wertbeschriftung eines Querkondensators nach rechts werden Kreuzungen mit benachbarten Leiterbahnen vermieden. -->

Seit **1.6.0** können Host-Anwendungen, die Diagramme programmatisch korrigieren, `@schemd/core/diagnostics` importieren, ohne das Compile-Bundle um ein einziges Byte zu vergrößern. Das Modul ordnet jede Diagnose einem von 41 stabilen Subcodes (`SCHEMATIC_DIAGNOSTIC_SUBCODES`) zu, extrahiert typisierte `data`-Nutzdaten (wie betroffene IDs, Abstände oder `validPorts`), fügt einen Korrekturhinweis (`hint`) an und prüft Beschriftungskollisionen rein geometrisch ohne SVG-Rendering:

```ts
import {
	auditSchematic,
	checkLabelOverlaps,
	diagnoseSchematicStructured
} from '@schemd/core/diagnostics';

const audit = auditSchematic(source, { bounds: 'auto', title: 'RC notch' });
if (!audit.ok) {
	// audit.diagnostics: [{ code, subcode, message, line, column, endColumn, data, hint }]
} else {
	// audit.labelOverlaps: [{ kind, subject, target, suggestedLabelPos }]
}
```

`checkLabelOverlaps` prüft Überschneidungen der Arten `label-label`, `label-component` und `label-wire` anhand derselben kompakten Arial-Schriftmetriken und gerouteten Leiterbahngeometrie, die auch der Renderer nutzt. Kollidiert eine Nicht-UML-Beschriftung, meldet `suggestedLabelPos` die erste freie Seite (`top`, `bottom`, `left` oder `right`), die benachbarte Bauteilkörper und Leitungen meidet. Sowohl `POST /api/verify` als auch der [Inspektor](/inspector/1.6.0) führen diese Prüfungen direkt aus.

Version 1.10 hat die fünf Untercodes für [Spannungs- und Stromreferenzen](/docs/1.12/references#errors) ergänzt. `checkLabelOverlaps` meldet eine Referenz, die etwas verdeckt, mit der Rolle `annotation`.

```schemd title="Clear labels after audit" labels="value"
port:IN6 "V_\text{in}" at (90, 140) #cyan [label-pos=left]
resistor:RA6 "8.2\,\text{k}\ohm" at (260, 140) #amber [label-pos=top]
junction:JN6 at (420, 140) #cyan [labels=none]
capacitor:CA6 "47\,\text{nF}" at (420, 280) #cyan [orientation=down label-pos=right]
port:OUT6 "V_\text{out}" at (590, 140) #emerald [label-pos=right]
ground:GN6 at (420, 410) #blue [labels=none]

IN6.out -> RA6.in #purple [ortho]
RA6.out -> JN6.node #purple [ortho]
JN6.node -> CA6.in #cyan [ortho]
JN6.node -> OUT6.in #emerald [ortho marker-end=arrow]
CA6.out -> GN6.in #slate [ortho]
```

<!-- /schemd-section -->
