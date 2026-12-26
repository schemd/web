<!-- schemd-doc: id=tools; label=Die zehn Werkzeuge; title=Was jedes Werkzeug tut; summary=Argumente, Ergebnisse und Fehler der zehn Werkzeuge in @schemd/mcp, geordnet nach ihrer Aufgabe.; category=Anleitungen; order=20 -->

Jedes Werkzeug gibt sein Ergebnis als strukturierten Inhalt zurück, dazu dieselben Daten als JSON-Text für Clients, die nur Text anzeigen. Kein Werkzeug schreibt eine Datei. Was mit dem Quelltext oder dem SVG geschieht, entscheidet der Client.

<!-- schemd-section: id=arguments; title=Gemeinsame Argumente -->

`source` ist schemd-Text ohne die Kopfzeile des Codeblocks. `fence` ist ein Objekt mit den Einstellungen, die in dieser Zeile stehen würden:

| Feld       | Wert                                              |
| ---------- | ------------------------------------------------- |
| `title`    | Text                                              |
| `bounds`   | `"auto"` oder ein Objekt mit `width` und `height` |
| `labels`   | `both`, `value`, `id` oder `none`                 |
| `standard` | `ieee` oder `iec`                                 |

Fehlt es, gelten eine automatische Größe und der Titel `Schematic`.

<!-- /schemd-section -->

<!-- schemd-section: id=learn; title=Die Sprache kennenlernen -->

`schemd_schema` beantwortet Fragen zur Grammatik. Ohne Argumente listet es alle Bauteiltypen auf. Mit `kind` gibt es die Optionen und Anschlüsse eines Bauteils zurück, und `options` liefert die Anschlüsse für eine bestimmte Einstellung. `family` beschränkt die Liste auf `electrical`, `digital`, `quantum` oder `uml`. `section` gibt ein Kapitel der Grammatik zurück, etwa `placement` oder `limits`.

Ein Modell sollte es aufrufen, bevor es ein Bauteil zum ersten Mal verwendet. Falsche Anschlussnamen sind der häufigste Fehler.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Zeichnen -->

| Werkzeug           | Nimmt an                                                                | Gibt zurück                                                                  |
| ------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `schemd_layout`    | `source`, `fence`, `columnGap`, `rowGap`, `autoOrient`, `resolveLabels` | Quelltext mit Koordinaten, Positionen, Netze und Befunde der Regeln          |
| `schemd_compile`   | `source`, `fence`, `mode`, `idPrefix`, `includeSourceMap`, `autoLayout` | SVG, Quelltext, Blattgröße, Positionen und Messwerte                         |
| `schemd_from_json` | `document`, `compile`, `mode`, `defaultColor`                           | Quelltext und, sofern `compile` nicht `false` ist, die kompilierte Zeichnung |

`mode` ist in `schemd_compile` standardmäßig `full`. Ein solches SVG enthält die Daten, die `schemd_decompile` braucht. Setzen Sie `autoLayout`, um die Bauteile in einem Aufruf zu platzieren und zu kompilieren. Das Dokument für `schemd_from_json` beschreiben die [Anleitungen zu `@schemd/json`](/docs/json/latest/document-format).

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Prüfen -->

| Werkzeug          | Gibt zurück                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------- |
| `schemd_diagnose` | Compilerfehler mit Zeile, Spalte und Hinweis sowie verdeckte Beschriftungen                          |
| `schemd_inspect`  | Die Netze, die Befunde der sieben Entwurfsregeln, verdeckte Beschriftungen, Leitungen und Positionen |
| `schemd_describe` | Eine englische Beschreibung, die aus den Netzen entsteht                                             |
| `schemd_snapshot` | Alle Positionen und Leitungswege als Text, um zwei Versionen zu vergleichen                          |

Alle vier nehmen `source` und `fence` an. Verwenden Sie `schemd_inspect`, um eine Zeichnung mit einer Anfrage zu vergleichen, denn auch ein Blatt, das kompiliert, kann die falschen Pins verbinden.

<!-- /schemd-section -->

<!-- schemd-section: id=change; title=Ändern -->

`schemd_patch` ändert einzelne Deklarationen und lässt den übrigen Text samt Kommentaren unverändert. Jeder Eintrag in `edits` hat ein `op`: `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` oder `remove-connection`. Alle werden geprüft, bevor der erste angewendet wird. Der neue Quelltext wird kompiliert und untersucht, und beide Ergebnisse kommen zurück.

`schemd_decompile` nimmt ein `svg` an, das im Modus full kompiliert wurde, und gibt den Quelltext zurück, dazu eine Liste dessen, was sich nicht wiederherstellen ließ.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = `resistor:R1 "1 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (300, 100) #amber
R1.out -> R2.in #amber`;

const result = server.callTool('schemd_patch', {
	source,
	edits: [
		{ op: 'set-label', id: 'R1', label: '47 k' },
		{ op: 'move-component', id: 'R2', x: 340, y: 100 }
	]
});
console.log(result.structuredContent.source);
```

<!-- schemd-output -->

```text
resistor:R1 "47 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (340, 100) #amber
R1.out -> R2.in #amber
```

<!-- /schemd-section -->

<!-- schemd-section: id=errors; title=Fehler -->

Ein Werkzeug, das seine Aufgabe nicht erledigen konnte, setzt `isError`. Sein Inhalt umfasst weiterhin die vollständigen Diagnosen, sodass das Modell den Quelltext korrigieren und es erneut versuchen kann. `schemd_diagnose` bildet eine Ausnahme: Fehler zu finden ist seine Aufgabe, und es gibt ein normales Ergebnis mit `ok: false` zurück.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = 'resistr:R1 #amber';
for (const tool of ['schemd_diagnose', 'schemd_compile']) {
	const { isError = false, structuredContent } = server.callTool(tool, { source });
	console.log(tool, isError, structuredContent.ok);
}
const { structuredContent } = server.callTool('schemd_patch', {
	source: 'resistor:R1 #amber',
	edits: [{ op: 'rename', id: 'R1' }]
});
console.log(structuredContent.issues);
```

<!-- schemd-output -->

```text
schemd_diagnose false false
schemd_compile true false
[
  {
    path: '/edits/0/op',
    message: 'op must be one of: add-component, remove-component, move-component, set-label, set-option, add-connection, remove-connection.'
  }
]
```

<!-- /schemd-section -->
