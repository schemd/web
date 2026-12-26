<!-- schemd-doc: id=validation; label=Validierung und Schema; title=Prüfen Sie ein Dokument und melden Sie seine Fehler; summary=Lesen Sie die Fehler, die validateSchemdJson meldet, geben Sie sie an ein Sprachmodell zurück und nutzen Sie das JSON Schema für strukturierte Ausgaben.; category=Anleitungen; order=30 -->

Bei JSON aus einem Modell oder einer Webanfrage können Sie sich nicht auf die richtige Form verlassen. `validateSchemdJson` nimmt jeden beliebigen Wert an und gibt eine Liste von Fehlern zurück. Sie ist leer, wenn `jsonToSchemd` den Quelltext schreiben kann.

<!-- schemd-section: id=issues; title=Fehler lesen -->

Jeder Eintrag hat zwei Felder. `path` ist ein JSON Pointer wie `/components/0/kind`, und `message` sagt, was dort erwartet wird. Alle Fehler kommen zusammen zurück, sodass meist eine weitere Runde genügt, um sie zu korrigieren.

```ts
import { validateSchemdJson } from '@schemd/json';

const answer: unknown = JSON.parse(`{
  "components": [
    { "kind": "resistr", "id": "R1", "at": { "x": 100, "y": 100 } },
    { "kind": "capacitor", "id": "C1", "colour": "#cyan" },
    { "kind": "source", "id": "V1", "options": { "type": "battry" } }
  ],
  "connections": [{ "from": "R1", "to": "C1.in" }]
}`);

for (const { path, message } of validateSchemdJson(answer)) console.log(path, message);
```

<!-- schemd-output -->

```text
/components/0/kind Unknown component kind "resistr".
/components/1/colour Unknown property "colour".
/components/2/options Option type must be one of: voltage-dc, voltage-ac, voltage-pulse, current-dc, current-ac, battery, vcvs, vccs, ccvs, cccs.
/connections/0/from from must be of the form ID.port.
```

Ist der Wert überhaupt kein Objekt, so ist der Pfad leer. In JSON Pointer bezeichnet das das ganze Dokument.

<!-- /schemd-section -->

<!-- schemd-section: id=stages; title=Was wann geprüft wird -->

Die Validierung liest Namen, Typen und Werte. Sie kennt die Optionen jedes Bauteiltyps und meldet eine falsche unter `/components/N/options`, folgt aber keinen Verweisen zwischen Bauteilen. Eine Verbindung zu einem fehlenden Bauteil besteht daher diesen Schritt und scheitert im nächsten.

| Fehler                                                                                                | Gemeldet von                                              |
| ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Unbekannte Eigenschaft, unbekannter Bauteiltyp, unbekannte Option, falscher Datentyp, ungültige Farbe | `validateSchemdJson`, `jsonToSchemd`, `compileSchemdJson` |
| Fehlendes Bauteil, nicht vorhandener Anschluss, doppelte ID                                           | `compileSchemdJson`, in `diagnostics`                     |
| Überlappende Bauteile, Leitung ohne möglichen Weg                                                     | `compileSchemdJson`, in `diagnostics`                     |
| Kurzgeschlossene Versorgung, Bauteil ohne Verbindung                                                  | `compileSchemdJson`, in `rules` eines guten Ergebnisses   |

Ein Programm sollte eine Zeichnung deshalb nur von `compileSchemdJson` übernehmen. Das Beispiel nennt einen Anschluss, den ein Widerstand nicht hat:

```ts
import { compileSchemdJson, validateSchemdJson } from '@schemd/json';

const document = {
	components: [
		{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
		{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
	],
	connections: [{ from: 'R1.gate', to: 'R2.in' }]
};

console.log(validateSchemdJson(document).length, 'issues');
const result = compileSchemdJson(document);
if (!result.ok)
	for (const { subcode, line, message, hint } of result.diagnostics)
		console.log(`${subcode}, line ${line}: ${message} ${hint}`);
```

<!-- schemd-output -->

```text
0 issues
invalid-port, line 4: Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

Die Zeilennummer bezieht sich auf `result.source`, den Text, der aus dem Dokument erzeugt wurde.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; title=Schema für strukturierte Ausgaben -->

`getSchemdJsonSchema()` gibt ein JSON Schema (Entwurf 2020-12) zurück, das aus der Grammatik des installierten Compilers entsteht. Übergeben Sie es als Parameter eines Werkzeugs oder als Antwortformat eines Modells.

```ts
import { getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
console.log(schema.$schema);
console.log(schema.required);

const tool = {
	name: 'draw_circuit',
	description: 'Draw a circuit from its parts and connections.',
	parameters: schema
};
console.log(JSON.stringify(tool).length < 4096);
```

<!-- schemd-output -->

```text
https://json-schema.org/draft/2020-12/schema
[ 'components' ]
true
```

Das Schema legt die Form fest. Regeln, die zwei Felder betreffen, etwa `at` und `placement`, und die Optionen der einzelnen Bauteiltypen prüfen nur die oben genannten Funktionen. Manche Anbieter akzeptieren nur einen Teil von JSON Schema. Welche Schlüsselwörter sie ablehnen, steht in deren Dokumentation.

<!-- /schemd-section -->

<!-- schemd-section: id=repair; title=Fehler an ein Modell zurückgeben -->

Senden Sie die Liste unverändert zurück und fordern Sie das ganze Dokument neu an. Da die Pfade genau sind, kann das Modell jeden einem Feld zuordnen, das es geschrieben hat.

```ts
import { compileSchemdJson } from '@schemd/json';

/** The faults in a form that a model can act on, or the drawing. */
export function review(answer: unknown): { svg: string } | { faults: string[] } {
	const result = compileSchemdJson(answer);
	if (result.ok) return { svg: result.svg };
	return {
		faults: [
			...result.issues.map(({ path, message }) => `${path || '/'}: ${message}`),
			...result.diagnostics.map(({ message, hint }) => [message, hint].filter(Boolean).join(' '))
		]
	};
}

console.log(review({ components: [{ kind: 'resistor', id: '1R' }] }));
```

<!-- schemd-output -->

```text
{
  faults: [ '/components/0/id: id must match ^[A-Za-z][A-Za-z0-9_-]*$.' ]
}
```

Begrenzen Sie die Anzahl der Runden. [`@schemd/mcp`](/docs/mcp/latest/setup) bietet einem KI-Client dieselbe Prüfung als Werkzeug an.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Nicht vertrauenswürdige Eingaben begrenzen -->

`compileSchemdJson` nimmt `limits` mit denselben Namen wie der Compiler an. Ein Dokument über einer Grenze liefert eine Diagnose und keine Zeichnung. Bei den anderen Funktionen gibt es die Option nicht, da sie nichts kompilieren.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson(
	{
		components: [
			{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
			{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
		]
	},
	{ limits: { components: 1 } }
);
if (!result.ok) console.log(result.diagnostics[0]!.code, result.diagnostics[0]!.message);
```

<!-- schemd-output -->

```text
limit Schematic exceeds the 1 component limit.
```

[Grenzen](/docs/latest/limits) nennt alle Namen mit ihrem Standardwert.

<!-- /schemd-section -->
