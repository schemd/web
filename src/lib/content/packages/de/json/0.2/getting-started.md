<!-- schemd-doc: id=getting-started; label=Erste Zeichnung aus JSON; title=Zeichnen Sie eine Schaltung aus JSON; summary=Installieren Sie @schemd/json, beschreiben Sie ein Filter als JSON-Objekt und kompilieren Sie es mit einem Aufruf zu SVG.; category=Anleitungen; order=10 -->

Ein Programm, das Schaltungen erzeugt, hat die Bauteile bereits im Speicher, und ein Sprachmodell mit strukturierter Ausgabe liefert JSON. In beiden Fällen lässt sich ein Objekt leichter erzeugen als schemd-Text. `@schemd/json` nimmt dieses Objekt entgegen, prüft es, schreibt den schemd-Quelltext und kompiliert die Zeichnung.

<!-- schemd-section: id=install; title=Paket installieren -->

Das Paket hat keine eigenen Abhängigkeiten. Es verwendet die Kopie von `@schemd/core` in Ihrem Projekt, installieren Sie daher beide. Erforderlich ist Node.js 24 oder neuer.

```sh
npm install @schemd/json @schemd/core
```

Jede Core-Version ab 1.6.0 und vor 2.0.0 wird akzeptiert. Verwenden Sie 1.7.0 oder neuer, wenn ein Blatt IEC-Symbole braucht, denn das Feld `standard` setzt diese Version voraus. Verwenden Sie 1.10.0 oder neuer für `annotations`, die Spannungen und Ströme kennzeichnen.

<!-- /schemd-section -->

<!-- schemd-section: id=compile; title=Objekt kompilieren -->

Ein Dokument braucht nur `components`. Die meisten haben außerdem `connections`, deren Enden als `ID.port` geschrieben werden, und ein `fence`, das der Zeichnung einen Namen gibt. Speichern Sie das folgende Programm als `filter.mts` und führen Sie es mit `node filter.mts` aus.

```ts
import { compileSchemdJson, type SchemdJsonDocument } from '@schemd/json';
import { writeFileSync } from 'node:fs';

const filter: SchemdJsonDocument = {
	fence: { title: 'RC low-pass filter', bounds: 'auto' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{ kind: 'resistor', id: 'R1', label: '1 k\\Omega', at: { x: 240, y: 100 }, color: '#amber' },
		{ kind: 'port', id: 'OUT', label: 'Output', at: { x: 480, y: 100 }, color: '#emerald' },
		{
			kind: 'capacitor',
			id: 'C1',
			label: '100 nF',
			at: { x: 360, y: 200 },
			color: '#cyan',
			options: { orientation: 'down', 'label-pos': 'left' }
		},
		{ kind: 'ground', id: 'G1', at: { x: 360, y: 320 }, options: { 'label-pos': 'bottom' } }
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue', curve: 'ortho' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'R1.out', to: 'C1.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'C1.out', to: 'G1.in', curve: 'ortho' }
	]
};

const result = compileSchemdJson(filter);
if (!result.ok) {
	for (const { path, message } of result.issues) console.error(path, message);
	for (const { line, message } of result.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', result.svg);
process.stdout.write(result.source);
```

Es schreibt `filter.svg` und gibt den Quelltext aus, aus dem die Zeichnung entstanden ist:

<!-- schemd-output -->

```schemd bounds="auto" title="RC low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
port:OUT "Output" at (480, 100) #emerald
capacitor:C1 "100 nF" at (360, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (360, 320) #slate [label-pos=bottom]

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho net=VOUT]
R1.out -> C1.in #emerald [ortho net=VOUT]
C1.out -> G1.in #slate [ortho]
```

Das Massesymbol hat im Objekt keine Farbe und erhielt daher den Standard `#slate`. Mit `defaultColor` wählen Sie eine andere.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Zwei Arten von Fehlern -->

`compileSchemdJson` löst keine Ausnahme aus, wenn das Dokument falsch ist. Die Funktion gibt `ok: false` zurück, und der Grund steht in einer von zwei Listen:

- `issues` enthält die Fehler im JSON selbst, etwa eine unbekannte Eigenschaft oder eine nicht lesbare Farbe. Jeder Eintrag hat einen JSON Pointer auf das Feld.
- `diagnostics` enthält die Fehler, die der Compiler danach findet, etwa einen Anschluss, den das Bauteil nicht hat, oder zwei übereinanderliegende Bauteile. Sie nennen Zeile und Spalte im erzeugten Quelltext, der mit zurückgegeben wird.

Es ist immer nur eine der beiden Listen gefüllt, denn ein Dokument mit Fehlern im JSON wird nicht kompiliert. [Validierung](/docs/json/latest/validation) erklärt, wie Sie beide verwenden.

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Inhalt eines guten Ergebnisses -->

Neben `svg` und `source` enthält das Ergebnis, was der Compiler gemessen hat. `netlist` listet die Netze auf, `rules` die Befunde der Entwurfsregeln und `labelOverlaps` die Beschriftungen, die auf einer Leitung oder einem anderen Bauteil liegen. Prüfen Sie die letzten beiden, bevor Sie eine erzeugte Zeichnung veröffentlichen, denn keine davon hält die Kompilierung an.

Koordinaten dürfen auch fehlen. Der Compiler platziert die Bauteile dann selbst, was für eine kurze Kette genügt. Bei einer Schaltung mit Verzweigungen übergeben Sie `source` an [`@schemd/layout`](/docs/layout/latest/getting-started) und kompilieren das Ergebnis.

<!-- /schemd-section -->
