<!-- schemd-doc: id=setup; label=Configuración; title=Conecte schemd a un cliente de IA; summary=Inicie el servidor @schemd/mcp desde un cliente MCP, compruebe que responde y dé a un modelo los pasos que llevan a un dibujo correcto.; category=Guías; order=10 -->

`@schemd/mcp` es un servidor para el Model Context Protocol (MCP). Ofrece a un cliente de IA el compilador schemd como un conjunto de herramientas, de modo que el modelo puede probar un circuito antes de mostrárselo. El servidor funciona en su ordenador y no hace peticiones de red por su cuenta.

<!-- schemd-section: id=client; title=Añada el servidor a un cliente -->

Se requiere Node.js 24 o posterior. La mayoría de los clientes lee un archivo JSON con un objeto `mcpServers`. Añada esta entrada y reinicie el cliente:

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

`npx` descarga el paquete la primera vez y lo guarda en su caché. El nombre y la ubicación del archivo dependen del cliente, cuya documentación indica ambos. Para Claude Code existe una orden:

```sh
claude mcp add schemd -- npx -y @schemd/mcp
```

<!-- /schemd-section -->

<!-- schemd-section: id=version; title=Use una versión fija -->

Un equipo debería usar la misma versión en todas partes. Instale el servidor en el proyecto junto con los paquetes con los que trabaja:

```sh
npm install --save-dev @schemd/mcp @schemd/core @schemd/json @schemd/layout
```

La entrada pasa a ser entonces `"args": ["--no", "schemd-mcp"]`. Con `--no`, `npx` usa la copia del proyecto o falla, y la versión sigue su lockfile. El cliente debe ejecutar la orden en la carpeta del proyecto.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Compruebe que responde -->

El servidor lee un mensaje JSON por línea y escribe una línea por cada respuesta. Puede probarlo sin un cliente:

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

El programa siguiente hace la misma petición desde Node.js, con el servidor de su proyecto.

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

Se admiten las revisiones `2025-03-26` y `2024-11-05` del protocolo. Si un cliente pide otra, el servidor ofrece la más reciente de estas dos.

<!-- /schemd-section -->

<!-- schemd-section: id=workflow; title=Pasos que dan buen resultado -->

Los modelos tienden a adivinar las coordenadas, y así los componentes se superponen. Pida primero el circuito y deje las posiciones al servidor:

1. El modelo escribe componentes y cables sin coordenadas.
2. `schemd_layout` los coloca y devuelve el nuevo código fuente.
3. `schemd_inspect` enumera las redes y las reglas de diseño incumplidas, y el modelo las compara con su petición.
4. `schemd_compile` devuelve el SVG.

El prompt `design_circuit` contiene estos pasos. Si el cliente muestra los prompts, elíjalo y describa el circuito. Si no, escriba una petición como esta: «Dibuja una alimentación de 5 V, una resistencia de 330 Ω y un LED en serie. Usa schemd_layout y comprueba después las redes con schemd_inspect».

[Las diez herramientas](/docs/mcp/latest/tools) describe lo que recibe y devuelve cada una.

<!-- /schemd-section -->

<!-- schemd-section: id=problems; title=Si el cliente no muestra herramientas -->

- Ejecute `node --version` en el mismo entorno. Un cliente iniciado desde un icono del escritorio puede encontrar un Node.js más antiguo.
- Ejecute la orden `npx` en una terminal. Si funciona, se queda esperando una entrada; si no, muestra un error.
- Consulte en el registro del propio cliente el mensaje que dio el servidor al detenerse.

<!-- /schemd-section -->
