<!-- schemd-doc: id=setup; label=Set up; title=Connect schemd to an AI client; summary=Start the @schemd/mcp server from an MCP client, check that it answers, and give a model the steps that lead to a correct drawing.; category=Guides; order=10 -->

`@schemd/mcp` is a server for the Model Context Protocol (MCP). It gives an AI client the schemd compiler as a set of tools, so the model can test a circuit before it shows you one. The server runs on your computer and makes no network requests of its own.

<!-- schemd-section: id=client; title=Add the server to a client -->

Node.js 24 or later is required. Most clients read a JSON file with an `mcpServers` object. Add this entry and restart the client:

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

`npx` downloads the package the first time and keeps it in its cache. The name and place of the file depend on the client, whose documentation gives both. For Claude Code there is a command:

```sh
claude mcp add schemd -- npx -y @schemd/mcp
```

<!-- /schemd-section -->

<!-- schemd-section: id=version; title=Use a fixed version -->

A team should use the same release everywhere. Install the server in the project together with the packages it works on:

```sh
npm install --save-dev @schemd/mcp @schemd/core @schemd/json @schemd/layout
```

The entry then becomes `"args": ["--no", "schemd-mcp"]`. With `--no`, `npx` uses the copy in the project or fails, and the version follows your lockfile. The client must start the command in the project folder.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Check that it answers -->

The server reads one JSON message per line and writes one line for each answer. You can test it without a client:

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

The program below makes the same request from Node.js, with the server from your project.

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

Protocol revisions `2025-03-26` and `2024-11-05` are supported. If a client asks for another one, the server offers the newer of these.

<!-- /schemd-section -->

<!-- schemd-section: id=workflow; title=Steps that work well -->

Models tend to guess coordinates, and guessed coordinates overlap. Ask for the circuit first and leave the positions to the server:

1. The model writes parts and wires without coordinates.
2. `schemd_layout` places them and returns the new source.
3. `schemd_inspect` lists the nets and any broken design rules, and the model compares them with your request.
4. `schemd_compile` returns the SVG.

The `design_circuit` prompt contains these steps. If the client shows prompts, choose it and describe the circuit. Otherwise write a request such as: "Draw a 5 V supply, a 330 Ω resistor and an LED in series. Use schemd_layout, then check the nets with schemd_inspect."

[The ten tools](/docs/mcp/latest/tools) describes what each tool takes and returns.

<!-- /schemd-section -->

<!-- schemd-section: id=problems; title=If the client shows no tools -->

- Run `node --version` in the same environment. A client started from a desktop icon may find an older Node.js.
- Run the `npx` command in a terminal. It waits for input when it works, and prints an error when it does not.
- Read the client's own log for the message the server gave when it stopped.

<!-- /schemd-section -->
