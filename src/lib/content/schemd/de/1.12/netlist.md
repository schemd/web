<!-- schemd-doc: id=netlist; label=Netzlisten-API; title=Die Schaltung hinter der Zeichnung prüfen; summary=Extrahieren Sie Knoten, Netze und Kanten aus einem validierten Dokument und prüfen Sie sieben Entwurfsregeln dagegen.; category=Diagramme erstellen; order=45 -->

Die meisten Werkzeuge zur Umwandlung von Text in Diagramme hören beim fertigen Bild auf. schemd muss dort nicht stehen bleiben, da der Parser die Netztopologie bereits auflöst und der Layout-Durchlauf die Ports bereits auflistet, sodass derselbe Quelltext, der gerendert wird, auch geprüft werden kann. `buildNetlist` liefert diese Konnektivität zurück und `verifyNetlist` wendet Entwurfsregeln darauf an. `inspectSchematic` erledigt beides in einem einzigen Aufruf. Alle drei sind reine Funktionen, die nichts rendern, keine Geometrie berechnen und keine Ein-/Ausgabe durchführen.

<!-- schemd-section: id=model; eyebrow=01 / Modell; title=Was der Compiler bereits weiß; example-title=Versorgung, Heizlast und Rückleitung -->

Eine Netzliste besteht aus drei Teilen. `nodes` sind die deklarierten Bauteile mit ihren stabilen Portnamen. `nets` sind die Mengen von Anschlüssen, die das Dokument miteinander verbindet. Jedes Netz enthält den vom Autor vergebenen Netznamen (sofern angegeben), die darauf beobachteten Signaldomänen und Busbreiten sowie die beteiligten Quelltextzeilen. `edges` sind die deklarierten Verbindungen selbst; sie bleiben erhalten, damit eine Diagnose gezielt auf die verursachende Zeile verweisen kann.

Anschlüsse, die denselben Knoten teilen, bilden ein einziges Netz – exakt so, wie es auch der Renderer sieht. Wie ein Netz gezeichnet wird, ändert daran nichts. Jedes Netz mit mehreren Anschlüssen wird als [Baum](/docs/1.12/nets) gezeichnet, und eine Leitung, die ihr eigenes Netz kreuzt, erhält einen Verbindungspunkt, doch jeder Punkt auf dieser Leiterbahn gehört zu demselben Knoten. Netze, Kanten und Regelergebnisse hängen daher ausschließlich davon ab, was deklariert wurde. Ein ohne Beschriftung deklariertes Bauteil erscheint mit einem leeren `label`.

```schemd bounds="900x400" title="Supply, heater and return"
source:VH2 "12 V" at (110, 150) #emerald [type=voltage-dc]
load:HT2 "heater" at (390, 150) #amber [type=lamp]
ground:HR2 "return" at (680, 150) #slate

VH2.positive -> HT2.in #purple [line]
HT2.out -> HR2.in #slate [line]
VH2.negative -> HR2.in #slate [ortho]
```

```ts
import { inspectSchematic, parseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="900x400" title="Heater"')!;
const { netlist, diagnostics } = inspectSchematic(parseSchematic(source, fence));

netlist.nodes[0].ports; // ['negative', 'positive']
netlist.nets.length; // 2
diagnostics; // []
```

<!-- /schemd-section -->

<!-- schemd-section: id=rules; eyebrow=02 / Regeln; title=Sieben Prüfungen mit jeweils stabilem Code; example-title=Eine kurzgeschlossene Versorgungsschiene -->

Eine Diagnose enthält einen Code für gezielte Prüfungen, einen Schweregrad und die beteiligten Elemente. Außerdem gibt sie die Quelltextzeile an, sofern der Fehler auf eine bestimmte Deklaration zurückgeht. Diagnosen werden nach Schweregrad, dann nach Zeile und schließlich nach Code sortiert ausgegeben, sodass das Prüfergebnis stabil genug für einen Snapshot-Test oder ein CI-Protokoll ist.

| Code                      | Schweregrad | Schlägt fehl, wenn                                                                                        |
| ------------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| `shorted-supply`          | `error`     | Zwei Versorgungsschienen (Pluspol einer Quelle, eine Versorgungsschiene oder eine Masse) teilen ein Netz. |
| `width-mismatch`          | `error`     | Ein Netz enthält Verbindungen mit unterschiedlichen deklarierten Busbreiten.                              |
| `domain-mismatch`         | `error`     | Ein Netz mischt verschiedene Signaldomänen, etwa Quanten- und Digitalsignale.                             |
| `unconnected-component`   | `warning`   | Ein deklariertes Bauteil ist an keiner Verbindung beteiligt.                                              |
| `duplicate-connection`    | `warning`   | Dasselbe Anschlusspaar wird mehrfach verbunden.                                                           |
| `multiple-drivers`        | `warning`   | Zwei digitale Ausgänge treiben dasselbe Netz.                                                             |
| `disconnected-subcircuit` | `info`      | Das Diagramm enthält mehr als eine unabhängige verbundene Gruppe.                                         |

Das folgende Diagramm verbindet die Versorgung über einen gemeinsamen Netznamen direkt mit Masse. Es lässt sich rendern, weil die Geometrie zulässig ist, besteht die Prüfung jedoch nicht:

<!-- schemd-expect: shorted-supply -->

```schemd bounds="900x400" title="A shorted rail"
source:VH2 "12 V" at (110, 150) #emerald [type=voltage-dc]
load:HT2 "heater" at (390, 150) #blue [type=lamp]
ground:HR2 "return" at (680, 150) #slate

VH2.positive -> HT2.in #purple [line net=v48]
HT2.out -> HR2.in #slate [line net=v48]
```

```text
error  shorted-supply  line 5  Net v48 ties supply rails VH2, HR2 together.
```

<!-- /schemd-section -->

<!-- schemd-section: id=discipline; eyebrow=03 / Disziplin; title=Warum die Regeln bewusst eng gefasst bleiben; example-title=Zwei Ausgänge, ein Knoten -->

Eine Prüfung, die Fehlalarme auslöst, ist schlechter als gar keine Prüfung; jede Regel ist daher bewusst konservativ ausgelegt.

Dass der Anschluss `negative` einer Quelle einen Knoten mit Masse teilt, ist der Rückweg fast jeder je gezeichneten Schaltung. Nur zwei Versorgungsschienen in einem Netz gelten als Kurzschluss; eine Schiene und ihr Rückweg niemals. Zwei analoge Anschlüsse an demselben Knoten sind reguläre Topologie und kein Treiberkonflikt, weshalb `multiple-drivers` ausschließlich für digitale Domänen gilt. Auch ungenutzte Ports an einem Bauteil sind völlig normal. Erst ein Bauteil, das an überhaupt keiner Verbindung beteiligt ist, rechtfertigt eine Warnung.

Das folgende Diagramm stellt einen Konflikt dar, weil seine Signaldomäne dies festlegt:

<!-- schemd-expect: multiple-drivers -->

```schemd bounds="900x460" title="Two outputs, one node"
port:IRQA "IRQ_A" at (110, 150) #rose
port:IRQB "INT_B" at (110, 330) #violet
nor:G7N "NOR" at (470, 240) #cyan

IRQA.out -> G7N.in1 #purple [digital]
IRQB.out -> G7N.in1 #purple [digital]
```

```text
warning  multiple-drivers  line 5  Net $1 is driven by IRQA.out, IRQB.out.
```

`SCHEMATIC_RULES` veröffentlicht jeden Regelcode samt Schweregrad und einzeiliger Zusammenfassung. Eine Host-Anwendung kann daraus diese Tabelle erzeugen, nach Schweregrad filtern oder einen Build gezielt nur bei Fehlern abbrechen lassen – ganz ohne fest einkodierte Zeichenketten.

<!-- /schemd-section -->
