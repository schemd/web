<!-- schemd-doc: id=resources-and-prompts; label=Resources and prompts; title=Resources and prompts; summary=The five reference files and three prompts that the server offers, and when a client or a person should use them.; category=Guides; order=30 -->

Tools are called by the model. MCP has two more kinds of content: resources, which a client reads and can add to a conversation, and prompts, which a person chooses. Not every client shows both. The tools work without them.

<!-- schemd-section: id=resources; title=Resources -->

| Address                              | Contents                                                   |
| ------------------------------------ | ---------------------------------------------------------- |
| `schemd://reference/grammar.ebnf`    | The whole language as an EBNF grammar                      |
| `schemd://reference/grammar.gbnf`    | The grammar in GBNF, for constrained output with llama.cpp |
| `schemd://reference/schema.json`     | The JSON Schema of an `@schemd/json` document              |
| `schemd://reference/descriptor.json` | Every part, option, port, fence setting and limit as data  |
| `ui://schemd/preview.html`           | A page that shows a compiled drawing                       |

They are made from the installed packages and so always agree with the tools.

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

The descriptor is long. A model that needs one part should call `schemd_schema`, which returns only that part.

<!-- /schemd-section -->

<!-- schemd-section: id=preview; title=The preview page -->

`ui://schemd/preview.html` is one HTML file with no external scripts. It has buttons for the zoom, and shows the ID of a part or the net of a wire under the pointer. The hover text needs an SVG compiled in full mode.

The page waits for a message from the window that holds it. Send an object with `svg` and, if you like, `title`:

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

The page puts the SVG in its document as it is. Send it only output from the compiler, and keep the `sandbox` attribute as shown.

<!-- /schemd-section -->

<!-- schemd-section: id=prompts; title=Prompts -->

| Prompt             | Arguments                             | Use                                                |
| ------------------ | ------------------------------------- | -------------------------------------------------- |
| `design_circuit`   | `description`, and `domain` if wanted | A new drawing from a description                   |
| `repair_schematic` | `source`                              | Source with errors, broken rules or covered labels |
| `explain_svg`      | `svg`                                 | An explanation of a drawing compiled in full mode  |

`domain` is `electrical`, `digital`, `quantum` or `uml`. Each prompt returns one message that names the tools to use and their order. A client that has no menu for prompts can still request the text:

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
