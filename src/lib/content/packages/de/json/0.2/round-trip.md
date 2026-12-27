<!-- schemd-doc: id=round-trip; label=Von schemd zu JSON und zurück; title=Wandeln Sie schemd in JSON um und zurück; summary=Was schemdToJson behält, welche Einzelheiten des Quelltexts verloren gehen und wie Sie prüfen, dass beide Formen dieselbe Schaltung zeichnen.; category=Anleitungen; order=40 -->

`schemdToJson` liest schemd-Quelltext und gibt dieselbe Schaltung als Dokument zurück. Ein anderes Programm kann dann einen Wert ändern oder die Bauteile auflisten, ohne einen eigenen Parser zu brauchen. `jsonToSchemd` schreibt das Ergebnis wieder als Quelltext.

<!-- schemd-section: id=convert; title=In beide Richtungen umwandeln -->

```ts
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const source = `// Feedback network
resistor:RF "47 k\\Omega" at (120, 100) #amber
resistor:RG "10 k\\Omega" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho net=FB]`;

const document = schemdToJson(source, { title: 'Feedback network', bounds: 'auto' });
console.log(JSON.stringify(document.components[1]));

const back = jsonToSchemd(document);
if (back.ok) process.stdout.write(back.source);
```

<!-- schemd-output -->

```text
{"kind":"resistor","id":"RG","label":"10 k\\Omega","at":{"x":332,"y":100},"color":"#amber"}
resistor:RF "47 k\Omega" at (120, 100) #amber
resistor:RG "10 k\Omega" at (332, 100) #amber

RF.out -> RG.in #cyan [ortho net=FB]
```

Anders als die übrigen Funktionen löst `schemdToJson` Ausnahmen aus. Sie braucht Quelltext, der kompiliert, und ein Fehler darin führt zum `SchematicSyntaxError` des Compilers mit einer Zeilennummer.

<!-- /schemd-section -->

<!-- schemd-section: id=lost; title=Was nicht erhalten bleibt -->

Das Dokument beschreibt die Schaltung, nachdem der Compiler sie gelesen hat. Wie das Beispiel zeigt, fehlt der Kommentar, und aus `right-of RF by 120` ist ein Koordinatenpaar geworden. Diese Einzelheiten des Quelltexts gehen verloren:

- Kommentare, Leerzeilen und Abstände.
- Relative Positionen und Bauteile ohne Position. Beide kommen als `at` zurück.
- Definitionen von Teilschaltungen. Jede Instanz kommt in Form ihrer einzelnen Bauteile zurück, mit Namen wie `U1_RT`.
- Optionen, die ihren Standardwert haben, und die Reihenfolge, in der Optionen geschrieben wurden.
- Der Unterschied zwischen einem geschriebenen `net` und einem, das sich aus den Leitungen ergibt. Nur geschriebene Namen kommen zurück.

Alles, was die Zeichnung beeinflusst, bleibt erhalten: Beschriftungen, Farben, Optionen, Leitungsstile, Netznamen, Busbreiten und die Einstellungen im Blockkopf. Behalten Sie die Originaldatei, wenn Menschen sie von Hand bearbeiten, und betrachten Sie das JSON als daraus abgeleitet.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Blätter mit IEC-Symbolen -->

Auf einem Blatt mit `standard: 'iec'` kann ein einzelnes Bauteil weiterhin sein IEEE-Symbol verlangen. Diese Wahl bleibt in `options` erhalten, sodass das Bauteil nach Hin- und Rückweg gleich aussieht.

```ts
import { schemdToJson } from '@schemd/json';

const { fence, components } = schemdToJson(
	`resistor:R1 "1 k" at (100, 100) #amber
resistor:R2 "1 k" at (260, 100) #amber [standard=ieee]`,
	{ title: 'Two symbols', bounds: 'auto', standard: 'iec' }
);
console.log(
	fence?.standard,
	components.map(({ id, options }) => [id, options])
);
```

<!-- schemd-output -->

```text
iec [ [ 'R1', undefined ], [ 'R2', { standard: 'ieee' } ] ]
```

Mit einer Core-Version vor 1.7.0 löst der Aufruf eine Ausnahme aus, weil diese Version die Wahl verlieren würde.

<!-- /schemd-section -->

<!-- schemd-section: id=confirm; title=Prüfen, dass sich nichts geändert hat -->

Vergleichen Sie die Zeichnungen und nicht den Text, denn Unterschiede im Quelltext sind zu erwarten. Ein Snapshot aus `@schemd/core` listet jede Position und jeden Leitungsweg als Text auf, ohne Farben oder Markup.

```ts
import { parseSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const fence = { title: 'Feedback network', bounds: 'auto' } as const;
const source = `resistor:RF "47 k" at (120, 100) #amber
resistor:RG "10 k" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho]`;

const back = jsonToSchemd(schemdToJson(source, fence));
if (!back.ok) throw new Error(back.issues[0]!.message);

const snapshot = (text: string) => snapshotSchematic(parseSchematic(text, fence), fence);
console.log(snapshot(back.source) === snapshot(source));
```

<!-- schemd-output -->

```text
true
```

<!-- /schemd-section -->
