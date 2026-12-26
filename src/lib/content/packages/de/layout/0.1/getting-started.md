<!-- schemd-doc: id=getting-started; label=Erstes Layout; title=Platzieren Sie die Bauteile einer Schaltung; summary=Installieren Sie @schemd/layout, übergeben Sie eine Schaltung ohne Koordinaten und kompilieren Sie den zurückgegebenen Quelltext.; category=Anleitungen; order=10 -->

`@schemd/layout` wählt für jedes Bauteil eine Position und schreibt sie als `at (x, y)` in den Quelltext. Das Ergebnis ist gewöhnlicher schemd-Text. Sie können ihn lesen, eine Koordinate von Hand ändern und ihn mit Ihren übrigen Dateien einchecken.

<!-- schemd-section: id=install; title=Paket installieren -->

Das Paket arbeitet mit der Kopie von `@schemd/core` in Ihrem Projekt, ab Version 1.6.0 und vor 2.0.0. Weitere Abhängigkeiten hat es nicht, und es braucht Node.js 24 oder neuer. Es läuft auch im Browser.

```sh
npm install @schemd/layout @schemd/core
```

<!-- /schemd-section -->

<!-- schemd-section: id=place; title=Schaltung anordnen -->

Schreiben Sie die Bauteile und Leitungen und lassen Sie die Koordinaten weg. Setzen Sie `[ortho]` an die Leitungen, damit jede um die Bauteile herumgeführt werden kann. Speichern Sie dieses Programm als `place.mts` und führen Sie es mit `node place.mts` aus.

```ts
import { compileSchematic } from '@schemd/core';
import { layoutSchematic } from '@schemd/layout';
import { writeFileSync } from 'node:fs';

const source = `source:VIN "5 V" #blue [type=voltage-dc]
resistor:R1 "1 k\\Omega" #amber
capacitor:C1 "100 nF" #cyan
load:RL "Load" #emerald
ground:GND #slate

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]`;

const placed = layoutSchematic(source, { fence: { bounds: 'auto', title: 'Filter with a load' } });
if (!placed.ok) {
	for (const { line, message } of placed.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', compileSchematic(placed.source, placed.fence).svg);
console.log(placed.source);
```

Es schreibt die Zeichnung nach `filter.svg` und gibt den neuen Quelltext aus:

<!-- schemd-output -->

```schemd bounds="auto" title="Filter with a load"
source:VIN "5 V" at (150, 180) #blue [type=voltage-dc]
resistor:R1 "1 k\Omega" at (320, 180) #amber
capacitor:C1 "100 nF" at (320, 370) #cyan [orientation=down label-pos=left]
load:RL "Load" at (490, 180) #emerald
ground:GND at (320, 570) #slate [label-pos=bottom]

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Drei Dinge haben sich geändert. Jedes Bauteil hat eine Koordinate, der Kondensator zeigt nach unten zur Masse, und zwei Beschriftungen liegen jetzt auf einer Seite, wo nichts sie verdeckt.

<!-- /schemd-section -->

<!-- schemd-section: id=keep; title=Ergebnis behalten -->

Derselbe Quelltext mit denselben Optionen ergibt immer dieselben Koordinaten. Soll das Diagramm von Menschen bearbeitet werden, ordnen Sie es einmal an und speichern Sie das Ergebnis anstelle des Originals. Ein Werkzeug, das jedes Mal eine neue Schaltung erzeugt, kann `layoutSchematic` unmittelbar vor dem Kompilieren aufrufen.

Ein erneuter Lauf auf einem platzierten Blatt ersetzt alle Koordinaten, auch die von Ihnen geänderten. Verschieben Sie Bauteile daher erst nach dem letzten Lauf von Hand.

<!-- /schemd-section -->

<!-- schemd-section: id=when; title=Wann Sie es brauchen -->

Auch der Compiler platziert Bauteile ohne Koordinaten, allerdings auf eine einfachere Weise, die für eine kurze Kette genügt. Verwenden Sie dieses Paket bei Schaltungen mit Verzweigungen, einer Rückkopplung oder einer Masse, die sich mehrere Bauteile teilen. [`@schemd/json`](/docs/json/latest/getting-started) und importierte Netzlisten liefern oft solche Schaltungen.

[Wie Positionen gewählt werden](/docs/layout/latest/placement) erklärt die Regeln, und [Optionen und Ergebnis](/docs/layout/latest/options) nennt jede Einstellung.

<!-- /schemd-section -->
