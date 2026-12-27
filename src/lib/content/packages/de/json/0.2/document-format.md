<!-- schemd-doc: id=document-format; label=Dokumentformat; title=Alle Felder des JSON-Dokuments; summary=Blockkopf, Bauteile, relative Positionen, Verbindungen und Teilschaltungen, die ein schemd-JSON-Dokument enthalten kann, mit den Grenzen für jeden Wert.; category=Anleitungen; order=20 -->

Das Dokument bildet die Textsprache nach: ein Objekt für jede Deklaration und eine Eigenschaft für alles, was die Deklaration ausdrücken kann. Andere Eigenschaften werden nicht angenommen. Ein falsch geschriebener Name wird daher gemeldet und nie übergangen.

<!-- schemd-section: id=top; title=Die oberste Ebene -->

| Eigenschaft   | Pflicht | Inhalt                                                       |
| ------------- | ------- | ------------------------------------------------------------ |
| `components`  | ja      | Mindestens ein Bauteil oder eine Instanz einer Teilschaltung |
| `connections` | nein    | Die Leitungen dazwischen                                     |
| `annotations` | nein    | Spannungs- und Stromreferenzen                               |
| `subcircuits` | nein    | Blöcke, die `components` über ihren Namen verwenden kann     |
| `fence`       | nein    | Titel, Blattgröße, Beschriftungsmodus und Zeichennorm        |

Alle vier Eigenschaften von `fence` sind optional.

| Eigenschaft | Wert                                                | Wenn sie fehlt                      |
| ----------- | --------------------------------------------------- | ----------------------------------- |
| `title`     | Eine Zeile mit 1 bis 256 Zeichen                    | `Schematic` oder `defaultTitle`     |
| `bounds`    | `"auto"` oder `width` und `height` als ganze Zahlen | `"auto"`                            |
| `labels`    | `both`, `value`, `id` oder `none`                   | Der Compiler zeigt beide            |
| `standard`  | `ieee` oder `iec`                                   | Der Compiler verwendet IEEE-Symbole |

<!-- /schemd-section -->

<!-- schemd-section: id=components; title=Bauteile -->

`kind` und `id` sind Pflicht. Der Bauteiltyp ist eines der [Bauteile, die der Compiler kennt](/components), oder der Name einer Teilschaltung im selben Dokument. Eine `id` beginnt mit einem Buchstaben, danach folgen Buchstaben, Ziffern, `_` oder `-`.

| Eigenschaft | Wert                                                                                    |
| ----------- | --------------------------------------------------------------------------------------- |
| `label`     | Eine Textzeile ohne doppelte Anführungszeichen. Formelzeichen wie `\Omega` sind erlaubt |
| `at`        | `x` und `y`, die Mitte des Bauteils                                                     |
| `placement` | Eine Liste von Beziehungen zu anderen Bauteilen, die an die Stelle von `at` tritt       |
| `color`     | Eine Farbe: `#amber`, eine Hexfarbe, `rgb(...)` oder `hsl(...)`                         |
| `options`   | Die eigenen Optionen des Bauteils mit Texten oder Zahlen als Werten                     |

In JSON wird ein umgekehrter Schrägstrich doppelt geschrieben, ein Kiloohm ist also `"1 k\\Omega"`. Die Optionen sind die der Textsprache. Ein `ic` muss dort mindestens eine Seite mit Pins angeben, zum Beispiel `"left": "VIN,GND"`.

Ein Bauteil hat entweder `at` oder `placement`. Beide zusammen sind ein Fehler. Fehlen beide, bestimmt der Compiler die Position.

<!-- /schemd-section -->

<!-- schemd-section: id=placement; title=Positionen relativ zu einem anderen Bauteil -->

Jede Beziehung hat ein `kind` und ein `ref`, das Bauteil, von dem aus gemessen wird. Die Arten `right-of`, `left-of`, `above` und `below` nehmen einen `gap` an. Die beiden anderen, `aligned-x` und `aligned-y`, nehmen `at` an: den eigenen Anschluss des Bauteils, der auf einer Linie mit `port` des Bezugsbauteils liegen soll.

```ts
import { jsonToSchemd } from '@schemd/json';

const result = jsonToSchemd({
	fence: { title: 'Divider placed by relations' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{
			kind: 'resistor',
			id: 'R1',
			label: '22 k\\Omega',
			placement: [{ kind: 'right-of', ref: 'IN', gap: 100 }],
			color: '#amber'
		},
		{
			kind: 'port',
			id: 'OUT',
			label: 'Output',
			placement: [
				{ kind: 'right-of', ref: 'R1', gap: 120 },
				{ kind: 'aligned-y', ref: 'R1', port: 'out', at: 'in' }
			],
			color: '#emerald'
		}
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald' }
	]
});
if (result.ok) process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider placed by relations"
port:IN "Input" at (80, 100) #blue
resistor:R1 "22 k\Omega" right-of IN by 100 #amber
port:OUT "Output" right-of R1 by 120 aligned-y with R1.out at in #emerald

IN.out -> R1.in #blue
R1.out -> OUT.in #emerald
```

[Platzierung](/docs/latest/placement) in der Dokumentation des Compilers nennt die genaue Bedeutung jeder Beziehung.

<!-- /schemd-section -->

<!-- schemd-section: id=connections; title=Verbindungen -->

`from` und `to` sind Pflicht und haben die Form `ID.port`. Alle anderen Eigenschaften ändern, wie die Leitung gezeichnet wird oder wofür sie steht.

| Eigenschaft                | Wert                                                                        |
| -------------------------- | --------------------------------------------------------------------------- |
| `color`                    | Wie bei einem Bauteil                                                       |
| `curve`                    | `line` (der Standard), `ortho` oder `bezier`                                |
| `net`                      | Ein Name mit 1 bis 64 Zeichen, der Verbindungen zu einem Netz zusammenfasst |
| `width`                    | Anzahl der Busleitungen, von 1 bis 256                                      |
| `label`                    | 1 bis 256 Zeichen neben der Leitung                                         |
| `signal`                   | Der Signalbereich, etwa `digital` oder `quantum`                            |
| `relation`                 | Eine UML-Beziehung, etwa `dependency`                                       |
| `markerStart`, `markerEnd` | Die Pfeilspitze am jeweiligen Ende                                          |
| `dashed`, `trunk`          | `true` oder `false`                                                         |

Verwenden Sie `ortho` für elektrische Schaltungen. Eine einfache `line` verläuft gerade von einem Pin zum anderen und wird abgelehnt, wenn ein Bauteil im Weg liegt.

<!-- /schemd-section -->

<!-- schemd-section: id=annotations; title=Spannungen und Ströme -->

`annotations` kennzeichnet eine Spannung oder einen Strom in der Zeichnung, ohne Wirkung auf die Schaltung. Die Eigenschaft gehört zum Dokument oder zu einer Teilschaltung und enthält ein Objekt für jede Referenz.

| Eigenschaft  | Wert                                                                              |
| ------------ | --------------------------------------------------------------------------------- |
| `quantity`   | `voltage` oder `current`, Pflicht                                                 |
| `from`, `to` | Zwei Anschlüsse der Form `ID.port`, beide Pflicht                                 |
| `label`      | 1 bis 256 Zeichen. Ohne Beschriftung erscheinen nur der Pfeil oder die Vorzeichen |
| `color`      | Wie bei einem Bauteil                                                             |
| `side`       | `auto` (der Standard), `top`, `bottom`, `left` oder `right`                       |
| `style`      | `arrow` (der Standard) oder `signs`, nur für eine Spannung                        |
| `pos`        | `before`, `mid` (der Standard) oder `after`, nur für einen Strom                  |

Eine Spannung ist an `from` positiv, und ein Strom zeigt zu `to`. Liegen die beiden Anschlüsse eines Stroms an verschiedenen Bauteilen, muss genau eine Verbindung zwischen ihnen bestehen.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Shunt with its voltage and current' },
	components: [{ kind: 'resistor', id: 'RS', label: '0.1 \\Omega', at: { x: 150, y: 120 } }],
	annotations: [
		{ quantity: 'voltage', from: 'RS.in', to: 'RS.out', label: 'V_S', style: 'signs' },
		{ quantity: 'current', from: 'RS.in', to: 'RS.out', label: 'I_S', side: 'top' }
	]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Shunt with its voltage and current"
resistor:RS "0.1 \Omega" at (150, 120) #slate

voltage "V_S" across RS.in -> RS.out #slate [style=signs]
current "I_S" along RS.in -> RS.out #slate [side=top]
```

Die Eigenschaft braucht `@schemd/json` 0.2.0 und `@schemd/core` 1.10.0. Ein älterer Compiler akzeptiert weiterhin jedes andere Dokument, und `annotations` ergibt dann einen Fehler am eigenen Pfad. [Spannungen und Ströme](/docs/latest/references) in der Dokumentation des Compilers beschreibt die Markierungen selbst.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Teilschaltungen -->

Ein Block hat einen `name`, eigene `components` und `connections` sowie `expose`, das einem Anschluss im Innern einen Namen nach außen gibt. `params` listet die Werte auf, die eine Instanz setzen darf. Ein Parameter mit einem Text hat diesen Text als Standard, einer mit `null` muss jedes Mal gesetzt werden.

Innerhalb des Blocks steht `{{name}}` für einen Parameter. Die Instanz verwendet den Namen des Blocks als `kind` und übergibt Werte in `options`. Sie braucht `at` und darf weder eine Beschriftung noch eine Farbe haben.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Divider from a subcircuit' },
	subcircuits: [
		{
			name: 'divider',
			params: { top: null, bottom: '10 k\\Omega' },
			components: [
				{
					kind: 'resistor',
					id: 'RT',
					label: '{{top}}',
					at: { x: 0, y: 0 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				},
				{
					kind: 'resistor',
					id: 'RB',
					label: '{{bottom}}',
					at: { x: 0, y: 140 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				}
			],
			connections: [{ from: 'RT.out', to: 'RB.in', color: '#emerald' }],
			expose: { vin: 'RT.in', mid: 'RT.out', gnd: 'RB.out' }
		}
	],
	components: [
		{ kind: 'divider', id: 'U1', at: { x: 200, y: 100 }, options: { top: '22 k\\Omega' } },
		{ kind: 'testpoint', id: 'TP', label: 'V_{mid}', at: { x: 340, y: 170 }, color: '#emerald' }
	],
	connections: [{ from: 'U1.mid', to: 'TP.node', color: '#emerald', curve: 'ortho' }]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider from a subcircuit"
subcircuit divider [top bottom="10 k\Omega"] {
  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down label-pos=left]
  resistor:RB "{{bottom}}" at (0, 140) #amber [orientation=down label-pos=left]
  RT.out -> RB.in #emerald
  expose vin = RT.in
  expose mid = RT.out
  expose gnd = RB.out
}

divider:U1 at (200, 100) [top="22 k\Omega"]
testpoint:TP "V_{mid}" at (340, 170) #emerald

U1.mid -> TP.node #emerald [ortho]
```

<!-- /schemd-section -->
