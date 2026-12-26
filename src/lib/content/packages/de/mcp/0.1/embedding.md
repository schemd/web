<!-- schemd-doc: id=embedding; label=Im eigenen Programm verwenden; title=Betreiben Sie den Server in Ihrem Programm; summary=Erzeugen Sie den Server mit createSchemdMcpServer, rufen Sie seine Werkzeuge direkt auf, verbinden Sie ihn mit einem Datenstrom und setzen Sie Grenzen für nicht vertrauenswürdige Eingaben.; category=Anleitungen; order=40 -->

Das Kommandozeilenprogramm besteht aus wenigen Zeilen um `createSchemdMcpServer`. Der Server selbst verwendet keine Node.js-Module und kann daher in einem Browser, in einem Worker oder hinter einer HTTP-Route laufen. Ihr Code übergibt die Nachrichten und sendet die Antworten zurück.

<!-- schemd-section: id=tools; title=Werkzeug direkt aufrufen -->

Eine Anwendung, die bereits mit einem Modell spricht, braucht womöglich nur die Werkzeuge. `tools` enthält die Definitionen in der Form, die Modellanbieter erwarten, mit Name, Beschreibung und JSON Schema. `callTool` führt eines davon aus.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const definitions = server.tools.map(({ name, description, inputSchema }) => ({
	name,
	description,
	parameters: inputSchema
}));
console.log(definitions.length);

const { structuredContent } = server.callTool('schemd_layout', {
	source: `power:VCC "5 V" #rose
resistor:R1 "330" #amber
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> GND.in #slate [ortho]`
});
console.log(structuredContent.source);
```

<!-- schemd-output -->

```text
10
power:VCC "5 V" at (120, 160) #rose
resistor:R1 "330" at (120, 340) #amber [orientation=down label-pos=left]
ground:GND at (120, 540) #slate [label-pos=bottom]
VCC.in -> R1.in #rose [ortho]
R1.out -> GND.in #slate [ortho]
```

Ein unbekannter Name löst keine Ausnahme aus. Das Ergebnis hat `isError` und eine Meldung.

<!-- /schemd-section -->

<!-- schemd-section: id=messages; title=MCP-Nachrichten verarbeiten -->

`handleMessage` nimmt eine eingelesene JSON-RPC-Nachricht entgegen, `handleLine` ihren Text. Beide geben die Antwort zurück, oder `undefined` bei einer Benachrichtigung, die keine hat. Alles läuft sofort und im selben Thread.

| Code     | Bedeutung                               |
| -------- | --------------------------------------- |
| `-32700` | Die Zeile ist kein JSON                 |
| `-32600` | Die Nachricht ist keine gültige Anfrage |
| `-32601` | Unbekannte Methode                      |
| `-32602` | Falsche Parameter                       |
| `-32002` | Die Ressource existiert nicht           |

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
console.log(server.handleLine('{"jsonrpc":"2.0","id":1,"method":"ping"}'));
console.log(server.handleLine('{"jsonrpc":"2.0","id":2,"method":"draw"}'));
console.log(server.handleLine('{"jsonrpc":"2.0","method":"notifications/initialized"}'));
```

<!-- schemd-output -->

```text
{"jsonrpc":"2.0","id":1,"result":{}}
{"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"Method not found: draw"}}
undefined
```

<!-- /schemd-section -->

<!-- schemd-section: id=stream; title=Datenstrom anschließen -->

`attachStdioTransport` liest Zeilen aus einem Datenstrom und schreibt die Antworten in einen anderen. Es nimmt jedes Paar mit `on('data')`, `on('end')` und `write` an. Mit den Datenströmen des Prozesses ist dies ein vollständiger Server:

<!-- schemd-typecheck -->

```ts
import { attachStdioTransport, createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer({ limits: { components: 100 } });
attachStdioTransport(server, process.stdin, process.stdout);
```

Die Standardausgabe gehört dem Protokoll. Schreiben Sie eigene Meldungen in die Standardfehlerausgabe, denn schon ein einziges `console.log` stört die Verbindung.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Grenzen -->

Ein Modell kann versehentlich eine sehr große Schaltung senden. Der Server beginnt deshalb mit niedrigeren Grenzen als der Compiler, und `limits` ersetzt die von Ihnen genannten.

```ts
import { createSchemdMcpServer, DEFAULT_MCP_LIMITS } from '@schemd/mcp';

console.log(DEFAULT_MCP_LIMITS);

const small = createSchemdMcpServer({ limits: { components: 2 } });
const { structuredContent } = small.callTool('schemd_diagnose', {
	source: 'resistor:R1 #amber\nresistor:R2 #amber\nresistor:R3 #amber'
});
console.log(structuredContent.diagnostics);
```

<!-- schemd-output -->

```text
{
  components: 512,
  connections: 2048,
  sourceCharacters: 262144,
  wireCrossings: 2048,
  svgOutputBytes: 2097152,
  placementDepth: 64,
  routingAttempts: 16
}
[
  {
    code: 'limit',
    subcode: 'other',
    message: 'Schematic exceeds the 2 component limit.',
    line: 3,
    data: {}
  }
]
```

Diese Grenzen beschränken die Größe eines Aufrufs. Wie viele Aufrufe eingehen und wie lange das Programm läuft, begrenzen sie nicht. Ein öffentlicher Dienst braucht eine eigene Grenze für Anfragen und einen Worker, der sich beenden lässt.

<!-- /schemd-section -->
