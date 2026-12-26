<!-- schemd-doc: id=resources-and-prompts; label=Ressourcen und Prompts; title=Ressourcen und Prompts; summary=Die fünf Referenzdateien und drei Prompts, die der Server anbietet, und wann ein Client oder ein Mensch sie verwenden sollte.; category=Anleitungen; order=30 -->

Werkzeuge ruft das Modell auf. MCP kennt zwei weitere Arten von Inhalten: Ressourcen, die ein Client liest und einem Gespräch hinzufügen kann, und Prompts, die ein Mensch auswählt. Nicht jeder Client zeigt beide an. Die Werkzeuge funktionieren auch ohne sie.

<!-- schemd-section: id=resources; title=Ressourcen -->

| Adresse                              | Inhalt                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------- |
| `schemd://reference/grammar.ebnf`    | Die ganze Sprache als EBNF-Grammatik                                                    |
| `schemd://reference/grammar.gbnf`    | Die Grammatik in GBNF, für eingeschränkte Ausgaben mit llama.cpp                        |
| `schemd://reference/schema.json`     | Das JSON Schema eines `@schemd/json`-Dokuments                                          |
| `schemd://reference/descriptor.json` | Alle Bauteile, Optionen, Anschlüsse, Einstellungen des Blockkopfs und Grenzen als Daten |
| `ui://schemd/preview.html`           | Eine Seite, die eine kompilierte Zeichnung zeigt                                        |

Sie entstehen aus den installierten Paketen und stimmen daher immer mit den Werkzeugen überein.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
for (const { uri, mimeType } of server.resources) console.log(mimeType, uri);

const reply = server.handleMessage({
	jsonrpc: '2.0',
	id: 1,
	method: 'resources/read',
	params: { uri: 'schemd://reference/grammar.ebnf' }
});
const { contents } = reply?.result as { contents: { text: string }[] };
console.log(contents[0]!.text.length > 1000);
```

<!-- schemd-output -->

```text
text/plain schemd://reference/grammar.ebnf
text/plain schemd://reference/grammar.gbnf
application/schema+json schemd://reference/schema.json
application/json schemd://reference/descriptor.json
text/html ui://schemd/preview.html
true
```

Der Deskriptor ist lang. Ein Modell, das nur ein Bauteil braucht, sollte `schemd_schema` aufrufen, das nur diesen Teil zurückgibt.

<!-- /schemd-section -->

<!-- schemd-section: id=preview; title=Die Vorschauseite -->

`ui://schemd/preview.html` ist eine einzelne HTML-Datei ohne externe Skripte. Sie hat Schaltflächen für die Vergrößerung und zeigt die ID des Bauteils oder das Netz der Leitung unter dem Mauszeiger. Dieser Text setzt ein SVG voraus, das im Modus full kompiliert wurde.

Die Seite wartet auf eine Nachricht des Fensters, das sie enthält. Senden Sie ein Objekt mit `svg` und bei Bedarf `title`:

<!-- schemd-typecheck -->

```ts
import { PREVIEW_HTML } from '@schemd/mcp';

export function preview(frame: HTMLIFrameElement, svg: string, title: string) {
	frame.addEventListener('load', () => frame.contentWindow?.postMessage({ svg, title }, '*'), {
		once: true
	});
	frame.sandbox.add('allow-scripts');
	frame.srcdoc = PREVIEW_HTML;
}
```

Die Seite fügt das SVG unverändert in ihr Dokument ein. Senden Sie ihr nur Ausgaben des Compilers, und behalten Sie das Attribut `sandbox` wie gezeigt bei.

<!-- /schemd-section -->

<!-- schemd-section: id=prompts; title=Prompts -->

| Prompt             | Argumente                             | Verwendung                                                              |
| ------------------ | ------------------------------------- | ----------------------------------------------------------------------- |
| `design_circuit`   | `description` und bei Bedarf `domain` | Eine neue Zeichnung nach einer Beschreibung                             |
| `repair_schematic` | `source`                              | Quelltext mit Fehlern, verletzten Regeln oder verdeckten Beschriftungen |
| `explain_svg`      | `svg`                                 | Die Erklärung einer Zeichnung, die im Modus full kompiliert wurde       |

`domain` ist `electrical`, `digital`, `quantum` oder `uml`. Jeder Prompt gibt eine Nachricht zurück, die die nötigen Werkzeuge und ihre Reihenfolge nennt. Auch ein Client ohne Menü für Prompts kann den Text anfordern:

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const reply = createSchemdMcpServer().handleMessage({
	jsonrpc: '2.0',
	id: 1,
	method: 'prompts/get',
	params: { name: 'design_circuit', arguments: { description: 'An LED with a resistor' } }
});
const { messages } = reply?.result as { messages: { role: string; content: { text: string } }[] };
console.log(messages[0]!.role);
console.log(messages[0]!.content.text);
```

<!-- schemd-output -->

```text
user
Design a schemd diagram for: An LED with a resistor. Query schemd_schema if unsure about ports, emit coordinate-free DSL or run schemd_layout, verify zero diagnostics and zero label overlaps with schemd_inspect, then compile with schemd_compile.
```

<!-- /schemd-section -->
