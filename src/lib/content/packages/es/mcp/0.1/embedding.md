<!-- schemd-doc: id=embedding; label=Uso en su propio programa; title=Ejecute el servidor dentro de su programa; summary=Cree el servidor con createSchemdMcpServer, llame directamente a sus herramientas, conéctelo a un flujo y fije límites para la entrada que no es de confianza.; category=Guías; order=40 -->

El programa de línea de órdenes son unas pocas líneas alrededor de `createSchemdMcpServer`. El servidor no usa módulos de Node.js, así que puede funcionar en un navegador, en un worker o detrás de una ruta HTTP. Su código entrega los mensajes y envía las respuestas.

<!-- schemd-section: id=tools; title=Llame directamente a una herramienta -->

Una aplicación que ya se comunica con un modelo quizá solo necesite las herramientas. `tools` contiene las definiciones en la forma que esperan los proveedores de modelos, con un nombre, una descripción y un JSON Schema. `callTool` ejecuta una de ellas.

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

Un nombre desconocido no lanza una excepción. El resultado tiene `isError` y un mensaje.

<!-- /schemd-section -->

<!-- schemd-section: id=messages; title=Procese mensajes MCP -->

`handleMessage` recibe un mensaje JSON-RPC ya analizado, mientras que `handleLine` recibe su texto. Ambos devuelven la respuesta, o `undefined` si se trata de una notificación, que no la tiene. Todo se ejecuta de inmediato y en el mismo hilo.

| Código   | Significado                          |
| -------- | ------------------------------------ |
| `-32700` | La línea no es JSON                  |
| `-32600` | El mensaje no es una petición válida |
| `-32601` | Método desconocido                   |
| `-32602` | Parámetros incorrectos               |
| `-32002` | El recurso no existe                 |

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

<!-- schemd-section: id=stream; title=Conecte un flujo -->

`attachStdioTransport` lee líneas de un flujo y escribe las respuestas en otro. Acepta cualquier pareja con `on('data')`, `on('end')` y `write`. Con los flujos del proceso, este es un servidor completo:

<!-- schemd-typecheck -->

```ts
import { attachStdioTransport, createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer({ limits: { components: 100 } });
attachStdioTransport(server, process.stdin, process.stdout);
```

La salida estándar pertenece al protocolo. Escriba sus propios mensajes en la salida de error, ya que un solo `console.log` interrumpe la conexión.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Límites -->

Un modelo puede enviar por error un circuito muy grande. Por eso el servidor empieza con límites más bajos que los del compilador, y `limits` sustituye los que usted indique.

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

Estos límites acotan el tamaño de una llamada. No restringen cuántas llamadas llegan ni cuánto tiempo puede funcionar el programa. Un servicio público necesita su propio límite de peticiones y un worker que se pueda detener.

<!-- /schemd-section -->
