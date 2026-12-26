<!-- schemd-doc: id=setup; label=Einrichtung; title=Verbinden Sie schemd mit einem KI-Client; summary=Starten Sie den Server @schemd/mcp aus einem MCP-Client, prüfen Sie, ob er antwortet, und geben Sie einem Modell die Schritte vor, die zu einer richtigen Zeichnung führen.; category=Anleitungen; order=10 -->

`@schemd/mcp` ist ein Server für das Model Context Protocol (MCP). Er stellt einem KI-Client den schemd-Compiler als Satz von Werkzeugen bereit, sodass das Modell eine Schaltung testen kann, bevor es sie Ihnen zeigt. Der Server läuft auf Ihrem Rechner und stellt selbst keine Netzwerkanfragen.

<!-- schemd-section: id=client; title=Server in einem Client eintragen -->

Erforderlich ist Node.js 24 oder neuer. Die meisten Clients lesen eine JSON-Datei mit einem Objekt `mcpServers`. Ergänzen Sie diesen Eintrag und starten Sie den Client neu:

```json
{
	"mcpServers": {
		"schemd": {
			"command": "npx",
			"args": ["-y", "@schemd/mcp"]
		}
	}
}
```

`npx` lädt das Paket beim ersten Mal herunter und behält es im Cache. Name und Ort der Datei hängen vom Client ab, dessen Dokumentation beides nennt. Für Claude Code gibt es einen Befehl:

```sh
claude mcp add schemd -- npx -y @schemd/mcp
```

<!-- /schemd-section -->

<!-- schemd-section: id=version; title=Feste Version verwenden -->

Ein Team sollte überall dieselbe Version verwenden. Installieren Sie den Server im Projekt zusammen mit den Paketen, auf denen er aufbaut:

```sh
npm install --save-dev @schemd/mcp @schemd/core @schemd/json @schemd/layout
```

Der Eintrag lautet dann `"args": ["--no", "schemd-mcp"]`. Mit `--no` verwendet `npx` die Kopie im Projekt oder schlägt fehl, und die Version folgt Ihrem Lockfile. Der Client muss den Befehl im Projektordner starten.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Prüfen, ob er antwortet -->

Der Server liest eine JSON-Nachricht pro Zeile und schreibt eine Zeile für jede Antwort. Sie können ihn ohne Client testen:

<!-- schemd-file: requests.jsonl -->

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}
```

<!-- schemd-run -->

```sh
npx -y @schemd/mcp < requests.jsonl
```

<!-- schemd-output -->

```json
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-03-26","serverInfo":{"name":"@schemd/mcp","version":"0.1.2"},"capabilities":{"tools":{},"resources":{},"prompts":{}}}}
```

Das folgende Programm stellt dieselbe Anfrage aus Node.js, mit dem Server aus Ihrem Projekt.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';
import { readFileSync } from 'node:fs';

const server = createSchemdMcpServer();
console.log(server.handleLine(readFileSync('requests.jsonl', 'utf8').trim()));
```

<!-- schemd-output -->

```json
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-03-26","serverInfo":{"name":"@schemd/mcp","version":"0.1.2"},"capabilities":{"tools":{},"resources":{},"prompts":{}}}}
```

Unterstützt werden die Protokollrevisionen `2025-03-26` und `2024-11-05`. Verlangt ein Client eine andere, bietet der Server die neuere dieser beiden an.

<!-- /schemd-section -->

<!-- schemd-section: id=workflow; title=Schritte, die sich bewähren -->

Modelle neigen dazu, Koordinaten zu raten, und geratene Koordinaten überlappen sich. Fragen Sie zuerst nach der Schaltung und überlassen Sie die Positionen dem Server:

1. Das Modell schreibt Bauteile und Leitungen ohne Koordinaten.
2. `schemd_layout` platziert sie und gibt den neuen Quelltext zurück.
3. `schemd_inspect` listet die Netze und verletzte Entwurfsregeln auf, und das Modell vergleicht sie mit Ihrer Anfrage.
4. `schemd_compile` gibt das SVG zurück.

Der Prompt `design_circuit` enthält diese Schritte. Zeigt der Client Prompts an, wählen Sie ihn aus und beschreiben Sie die Schaltung. Schreiben Sie sonst eine Anfrage wie: „Zeichne eine 5-V-Versorgung, einen Widerstand mit 330 Ω und eine LED in Reihe. Verwende schemd_layout und prüfe dann die Netze mit schemd_inspect.“

[Die zehn Werkzeuge](/docs/mcp/latest/tools) beschreibt, was jedes Werkzeug annimmt und zurückgibt.

<!-- /schemd-section -->

<!-- schemd-section: id=problems; title=Wenn der Client keine Werkzeuge zeigt -->

- Führen Sie `node --version` in derselben Umgebung aus. Ein über ein Desktopsymbol gestarteter Client findet womöglich ein älteres Node.js.
- Führen Sie den `npx`-Befehl in einem Terminal aus. Er wartet auf Eingaben, wenn alles funktioniert, und gibt sonst einen Fehler aus.
- Suchen Sie im Protokoll des Clients nach der Meldung, die der Server beim Beenden ausgegeben hat.

<!-- /schemd-section -->
