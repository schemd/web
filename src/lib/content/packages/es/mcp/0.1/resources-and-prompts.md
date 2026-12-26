<!-- schemd-doc: id=resources-and-prompts; label=Recursos y prompts; title=Recursos y prompts; summary=Los cinco archivos de referencia y los tres prompts que ofrece el servidor, y cuándo debería usarlos un cliente o una persona.; category=Guías; order=30 -->

A las herramientas las llama el modelo. MCP tiene otros dos tipos de contenido: los recursos, que un cliente lee y puede añadir a una conversación, y los prompts, que elige una persona. No todos los clientes muestran ambos. Las herramientas funcionan sin ellos.

<!-- schemd-section: id=resources; title=Recursos -->

| Dirección                            | Contenido                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `schemd://reference/grammar.ebnf`    | El lenguaje completo como gramática EBNF                                              |
| `schemd://reference/grammar.gbnf`    | La gramática en GBNF, para la salida restringida con llama.cpp                        |
| `schemd://reference/schema.json`     | El JSON Schema de un documento `@schemd/json`                                         |
| `schemd://reference/descriptor.json` | Todos los componentes, opciones, terminales, ajustes de cabecera y límites como datos |
| `ui://schemd/preview.html`           | Una página que muestra un dibujo compilado                                            |

Se crean a partir de los paquetes instalados, de modo que siempre coinciden con las herramientas.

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

El descriptor es largo. Un modelo que necesita un solo componente debería llamar a `schemd_schema`, que devuelve únicamente esa parte.

<!-- /schemd-section -->

<!-- schemd-section: id=preview; title=La página de vista previa -->

`ui://schemd/preview.html` es un archivo HTML sin scripts externos. Tiene botones para la ampliación y muestra el ID del componente o la red del cable que está bajo el puntero. Ese texto necesita un SVG compilado en modo full.

La página espera un mensaje de la ventana que la contiene. Envíe un objeto con `svg` y, si lo desea, `title`:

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

La página inserta el SVG en su documento tal como llega. Envíele solo resultados del compilador y mantenga el atributo `sandbox` como se muestra.

<!-- /schemd-section -->

<!-- schemd-section: id=prompts; title=Prompts -->

| Prompt             | Argumentos                             | Uso                                                               |
| ------------------ | -------------------------------------- | ----------------------------------------------------------------- |
| `design_circuit`   | `description` y, si se desea, `domain` | Un dibujo nuevo a partir de una descripción                       |
| `repair_schematic` | `source`                               | Código fuente con errores, reglas incumplidas o etiquetas tapadas |
| `explain_svg`      | `svg`                                  | La explicación de un dibujo compilado en modo full                |

`domain` es `electrical`, `digital`, `quantum` o `uml`. Cada prompt devuelve un mensaje que indica las herramientas necesarias y su orden. Un cliente sin menú de prompts puede pedir igualmente el texto:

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
