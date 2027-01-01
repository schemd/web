<!-- schemd-doc: id=reading-back; label=Wiedereinlesen; title=Lesen Sie ein kompiliertes Diagramm wieder aus; summary=Eine textuelle Zusammenfassung der Geometrie sowie die Wiederherstellung von Deklarationen direkt aus dem SVG.; category=Ausgabe bereitstellen; order=75 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

<!-- schemd-section: id=snapshot; eyebrow=01 / Auszug; title=Prüfen Sie Geometrie als Text statt als Bild; example-title=Das zusammengefasste Diagramm; example-summary=Fünf Bauteile und vier Leiterbahnen in Quelltextreihenfolge. -->

Pixel-Referenzbilder zeigen, ob eine Zeichnung korrekt gerendert wird, und nur ein Browser kann dies endgültig klären. Sie zeigen jedoch schlecht, ob sich etwas verschoben hat. Ein verschobener Stützpunkt erscheint als roter Fleck, und man muss zwei Bilder nebeneinander öffnen, um die Änderung zu erkennen.

`snapshotSchematic` beantwortet die zweite Frage in Textform:

```ts
import { snapshotSchematic } from '@schemd/core/snapshot';

const digest = snapshotSchematic(document, fence);
```

Für die nebenstehende Abbildung beginnt der Auszug wie folgt:

```text
schemd-snapshot 1
bounds 900x560
component RB resistor rect=(284.000,110.000,92.000,82.000) at=(330.000,150.000) color=token:amber
component CB capacitor rect=(535.540,256.000,48.920,130.000) at=(560.000,320.000) orient=down color=token:purple
trace VB.positive->RB.in curve=ortho markers=none/none color=token:blue net=$1 vertices=[(152.000,150.000),(288.000,150.000)]
```

Er führt jedes Rechteck und jeden Stützpunkt in Quelltextreihenfolge mit den drei Nachkommastellen auf, die der SVG-Generator verwendet. Als Referenzdatei versioniert, macht er eine Änderung der Leitungsführung zu einer Prüfung der wenigen Koordinaten, die sich tatsächlich verschoben haben.

Zwei Details sind wichtig. Das vorangestellte `schemd-snapshot 1` ist eine Formatversion. Eine versionierte Referenzdatei überdauert den Code, der sie erzeugt hat, und ohne diese Zeile würde eine spätere Formatänderung auf einmal als Differenz in jedem Snapshot erscheinen. Zudem erscheint eine Ausrichtung nur dann, wenn die Deklaration eine solche angegeben hat, denn ein Bauteil ohne Ausrichtungsangabe ist eine andere Deklaration als eines, das seine Standardrichtung explizit benennt.

Ein Auszug ersetzt keinen Renderer. Er kann weder zeigen, dass eine Pfeilspitze fehlt, noch dass eine Beschriftung kollidiert – genau für solche Fälle behält der Compiler seine Chromium-Referenzbilder bei.

```schemd bounds="900x560" title="The digested diagram"
source:VB "5 V" at (110, 150) #emerald [type=voltage-dc]
resistor:RB "4.7 k\Omega" at (330, 150) #amber
junction:NB at (560, 150) #emerald
capacitor:CB "68 \mu F" at (560, 320) #purple [type=polarized orientation=down]
ground:GB "0 V" at (560, 470) #slate

VB.positive -> RB.in #blue [ortho]
RB.out -> NB.node #amber [ortho]
NB.node -> CB.in #purple [ortho]
CB.out -> GB.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=recover; eyebrow=02 / Wiederherstellung; title=Die Ausgabe lässt sich wieder einlesen; example-title=Was erhalten bleibt; example-summary=Platzierung, Farbgebung, Kurvenform und Topologie bleiben erhalten, ebenso das fit=wires eines angepassten CNOT und seine fehlende Beschriftung. -->

Der Modus `full` schreibt bereits eine Fülle von Metadaten in das Markup. Jede Knotengruppe trägt ihre ID, ihren Bauteiltyp, ihre Beschriftung, ihre Quelltextzeile und ihre Ausrichtung, steht an einer `translate`-Transformation und wird mit einem Farb-Token gezeichnet. Eine Leitungsgruppe trägt ihre Endpunkte und ihr Netz sowie ihre Signaldomäne und Busbreite. Der Großteil einer Deklaration steckt also bereits ungelesen im Markup.

```ts
import { parseSchematicSvg } from '@schemd/core/decompile';

const { components, connections, source, lost } = parseSchematicSvg(svg);
```

Es handelt sich um einen begrenzten Scanner über die Attribute, die der Renderer schreibt, und um keinen XML-Parser, da ausschließlich Diagramme unterstützt werden müssen, die dieser Compiler selbst erzeugt hat. Ausgaben im Modus `default` oder `embedded-css` werden abgelehnt, da dieses Markup keinerlei Datenattribute enthält.

Für jedes Bauteil bleiben ID, Bauteiltyp, Beschriftung, Koordinaten, Ausrichtung und Farbe erhalten. Das `fit=wires` eines Bauteils wird aus `data-fit` gelesen, und seine wiederhergestellte Position ist die angepasste Position, sodass eine erneute Kompilierung es an derselben Stelle ausrichtet. Ein ohne Beschriftung deklariertes Bauteil wird auch ohne Beschriftung wiederhergestellt: Der CNOT in der Abbildung wird als `cnot:RQ at (440, 220) #purple [fit=wires]` ausgelesen. Jede Verbindung behält ihre Endpunkte, ihre Kurvenform, ihre Farbe und ihre Markierungen sowie Busbreite und Signaldomäne. Eine mit `trunk` geschriebene Verbindung trägt `data-wire-trunk` und wird als `trunk: true` wieder eingelesen. Da jedes Netz ohnehin als Baum gezeichnet wird, kompiliert der wiederhergestellte Quelltext wieder zu derselben Zeichnung. Spannungs- und Strom-[Referenzen](/docs/1.12/references) kehren in `annotations` mit Größe, Endpunkten, Beschriftung, Farbe, Seite sowie Stil oder Position zurück.

Eine [Teilschaltung](/docs/1.12/subcircuits) bleibt nicht als Block erhalten. Das SVG enthält ausschließlich die abgeflachten Bauteile, sodass das Ergebnis `U1_RT` und `U1_RB` statt `divider:U1` liefert und nichts Gegenteiliges vorgibt. Die Kurvenform wird direkt aus dem gezeichneten Pfad abgelesen. Nur `bezier` erzeugt `C`-Befehle, und `ortho` verläuft in `H`- und `V`-Schritten.

```schemd bounds="880x440" title="What comes back"
prepare:RB0 "|0\rangle" at (120, 140) #emerald
prepare:RB1 "|1\rangle" at (120, 300) #cyan
cnot:RQ at (440, 220) #purple [fit=wires]
port:RO0 "q_0" at (760, 140) #emerald
port:RO1 "y" at (760, 300) #emerald

RB0.out -> RQ.in1 #amber [ortho]
RB1.out -> RQ.in2 #cyan [ortho]
RQ.out1 -> RO0.in #purple [ortho]
RQ.out2 -> RO1.in #purple [ortho marker-end=arrow]
```

<!-- /schemd-section -->

<!-- schemd-section: id=lost; eyebrow=03 / Transparenz; title=Was nicht zurückkehrt, wird klar benannt; example-title=Eine Variante, die nicht erhalten bleibt; example-summary=Beide erscheinen im Markup als `data-node-kind="diode"`. -->

Die Wiederherstellung ist unvollständig und gibt genau an, was fehlt. Optionen der Bauteilfamilie wie `type=` und `variant=` werden an keiner Stelle geschrieben, die ein Scanner auswerten könnte, sondern überleben lediglich als Fließtext im `aria-label` jeder Gruppe. Eine wiederhergestellte Diode ist daher eine Standard-Diode, selbst wenn sie ursprünglich als Schottky-Diode deklariert wurde.

```ts
recovery.lost;
// [{ code: 'component-variant', detail: 'Family options such as type= …' }, …]
```

Neben dieser Liste gibt es bewusst kein `fidelity: 'exact'`. Jedes Dokument mit mindestens einem Bauteil verliert gewisse Informationen, sodass ein Flag, das ohnehin immer nur einen einzigen Wert annehmen könnte, keinerlei Aussagekraft hätte. Die Liste selbst benennt, was verloren gegangen ist.

Fehlerhafte Eingaben folgen demselben Grundsatz. Eine Gruppe, der ein Element fehlt, das der Modus `full` stets erzeugt, wird übersprungen. Für nachträglich bearbeitetes Markup eine Beschriftung, eine Quelltextzeile oder eine Kurvenform zu erfinden, würde eine frei erfundene Deklaration in den wiederhergestellten Quelltext einschleusen – was schlimmer wäre, als offen einzugestehen, dass die Gruppe nicht gelesen werden konnte.

Das Ergebnis ist eine verlässliche Wiedergabe von Topologie, Platzierung und Farbgebung. Es verspricht nicht, dass eine erneute Kompilierung exakt die ursprünglichen Bytes reproduziert. Die eigenen Tests des Compilers sichern die ehrliche Form dieser Zusage ab: Der wiederhergestellte Quelltext kompiliert erneut zu derselben Topologie und derselben Platzierung und bildet einen Fixpunkt der Wiederherstellung.

```schemd bounds="820x360" title="A variant that does not come back"
diode:DS1 "1N4007" at (250, 180) #blue
diode:DS2 "schottky" right-of DS1 by 200 #rose [type=schottky]

DS1.cathode -> DS2.anode #purple [line]
```

<!-- /schemd-section -->

<!-- schemd-section: id=formatting; eyebrow=04 / Formatierung; title=Geben Sie kanonische DSL aus und patchen Sie Quelltext sicher; example-title=Materialisierte Entwurfskoordinaten; example-summary=Eine Schaltung, deren Entwurfsplatzierungen als explizite Koordinaten eingefroren oder über typisierte Quelltext-Änderungen aktualisiert werden können. -->

Wenn Ihnen bereits ein validiertes `SchematicDocument` vorliegt (statt eines aus dem SVG wiederherzustellen), stellt **1.6.0** das Modul `@schemd/core/format` (`2.934 B` gzip) bereit, um Deklarationen kanonisch zu serialisieren, Entwurfs- oder relative Platzierungen einzufrieren und gezielte Änderungen ohne fehleranfällige Textersetzungen vorzunehmen:

```ts
import { compileSchematic } from '@schemd/core';
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource
} from '@schemd/core/format';

const compiled = compileSchematic(source, { bounds: 'auto', title: 'Bias network' });
const canonical = formatSchematicDocument(compiled.document);
const frozen = materializePlacements(source, compiled.placements, { includeRelative: true });
const patched = patchSchematicSource(frozen, [
	{ op: 'set-option', id: 'RB1', key: 'label-pos', value: 'right' }
]);
```

`materializePlacements` lässt explizite `at (x, y)`-Koordinaten, Kommentare und Formatierungen unverändert, ersetzt jedoch ausgelassene (und optional auch relative) Positionen durch ihre aufgelösten Koordinaten. `patchSchematicSource` unterstützt `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` und `remove-connection`. Die [Format-Stufe des Inspektors](/inspector/1.6.0) sowie `POST /api/format` stellen alle drei Operationen bereit.

```schemd title="Materialized draft coordinates"
power:VCC "3.3 V" at (260, 80) #rose [type=vcc label-pos=top]
resistor:RB1 "47 k\Omega" at (260, 210) #blue [orientation=down label-pos=right]
junction:VB at (260, 330) #cyan [labels=none]
resistor:RB2 "10 k\Omega" at (260, 460) #amber [orientation=down label-pos=right]
ground:GB at (260, 580) #blue [labels=none]
port:BIAS "V_\text{bias}" at (480, 330) #emerald [label-pos=right]

VCC.in -> RB1.in #purple [ortho]
RB1.out -> VB.node #purple [ortho]
VB.node -> RB2.in #cyan [ortho]
RB2.out -> GB.in #slate [ortho]
VB.node -> BIAS.in #emerald [ortho marker-end=arrow]
```

<!-- /schemd-section -->
