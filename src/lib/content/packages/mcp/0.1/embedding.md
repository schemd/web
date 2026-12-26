<!-- schemd-doc: id=embedding; label=Use it in your own program; title=Run the server inside your program; summary=Create the server with createSchemdMcpServer, call its tools directly, connect it to a stream and set limits for untrusted input.; category=Guides; order=40 -->

The command-line program is a few lines around `createSchemdMcpServer`. The server itself uses no Node.js modules, so it can run in a browser, a worker or behind an HTTP route. Your code passes messages in and sends the answers back.

<!-- schemd-section: id=tools; title=Call a tool directly -->

An application that already talks to a model may need only the tools. `tools` has the definitions in the form that model providers expect, with a name, a description and a JSON Schema. `callTool` runs one of them.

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

An unknown name does not throw. The result has `isError` and a message.

<!-- /schemd-section -->

<!-- schemd-section: id=messages; title=Handle MCP messages -->

`handleMessage` takes a parsed JSON-RPC message, while `handleLine` takes the text of one. Both return the answer, or `undefined` for a notification, which has none. Everything runs at once and in the same thread.

| Code     | Meaning                            |
| -------- | ---------------------------------- |
| `-32700` | The line is not JSON               |
| `-32600` | The message is not a valid request |
| `-32601` | Unknown method                     |
| `-32602` | Wrong parameters                   |
| `-32002` | The resource does not exist        |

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

<!-- schemd-section: id=stream; title=Connect a stream -->

`attachStdioTransport` reads lines from one stream and writes the answers to another. It accepts any pair with `on('data')`, `on('end')` and `write`. With the streams of the process, this is a complete server:

<!-- schemd-typecheck -->

```ts
import { attachStdioTransport, createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer({ limits: { components: 100 } });
attachStdioTransport(server, process.stdin, process.stdout);
```

Standard output belongs to the protocol. Write your own messages to standard error, since a single `console.log` breaks the connection.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limits -->

A model can send a very large circuit by mistake. The server therefore starts with lower limits than the compiler, and `limits` replaces the ones you name.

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

These limits bound the size of one call. They do not limit how many calls arrive, or how long the program may run. A public service needs its own limit on requests and a worker that can be stopped.

<!-- /schemd-section -->
