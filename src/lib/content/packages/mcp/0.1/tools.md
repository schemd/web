<!-- schemd-doc: id=tools; label=The ten tools; title=What each tool does; summary=Arguments, results and errors of the ten tools in @schemd/mcp, grouped by the work they do.; category=Guides; order=20 -->

Every tool returns its result as structured content, with the same data as JSON text for clients that show only text. No tool writes a file. The client decides what to do with the source or the SVG.

<!-- schemd-section: id=arguments; title=Arguments they share -->

`source` is schemd text without a fence line. `fence` is an object with the settings that would stand on that line:

| Field      | Value                                            |
| ---------- | ------------------------------------------------ |
| `title`    | Text                                             |
| `bounds`   | `"auto"`, or an object with `width` and `height` |
| `labels`   | `both`, `value`, `id` or `none`                  |
| `standard` | `ieee` or `iec`                                  |

A missing fence means an automatic size and the title `Schematic`.

<!-- /schemd-section -->

<!-- schemd-section: id=learn; title=Learn the language -->

`schemd_schema` answers questions about the grammar. Without arguments it lists every kind of part. With `kind` it returns the options and ports of one part, and `options` gives the ports for a certain setting. `family` limits the list to `electrical`, `digital`, `quantum` or `uml`. `section` returns one chapter of the grammar, for example `placement` or `limits`.

A model should call it before it uses a part for the first time. Port names are the most frequent mistake.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Draw -->

| Tool               | Takes                                                                   | Returns                                                       |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------- |
| `schemd_layout`    | `source`, `fence`, `columnGap`, `rowGap`, `autoOrient`, `resolveLabels` | Source with coordinates, positions, nets and rule findings    |
| `schemd_compile`   | `source`, `fence`, `mode`, `idPrefix`, `includeSourceMap`, `autoLayout` | SVG, source, sheet size, positions and measurements           |
| `schemd_from_json` | `document`, `compile`, `mode`, `defaultColor`                           | Source and, unless `compile` is `false`, the compiled drawing |

`mode` is `full` by default in `schemd_compile`. Such an SVG contains the data that `schemd_decompile` needs. Set `autoLayout` to place the parts and compile in one call. The document for `schemd_from_json` is described in the [`@schemd/json` guides](/docs/json/latest/document-format).

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Check -->

| Tool              | Returns                                                                               |
| ----------------- | ------------------------------------------------------------------------------------- |
| `schemd_diagnose` | Compiler errors with line, column and a hint, and labels that are covered             |
| `schemd_inspect`  | The nets, the findings of the seven design rules, covered labels, wires and positions |
| `schemd_describe` | An English description made from the nets                                             |
| `schemd_snapshot` | All positions and routes as text, to compare two versions                             |

All four take `source` and `fence`. Use `schemd_inspect` to compare a drawing with a request, because a sheet that compiles may still connect the wrong pins.

<!-- /schemd-section -->

<!-- schemd-section: id=change; title=Change -->

`schemd_patch` changes single declarations and leaves the rest of the text as it is, including comments. Each entry in `edits` has an `op`: `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` or `remove-connection`. All of them are checked before the first is applied. The new source is compiled and inspected, and both results come back.

`schemd_decompile` takes an `svg` that was compiled in full mode and returns the source, with a list of what could not be recovered.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = `resistor:R1 "1 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (300, 100) #amber
R1.out -> R2.in #amber`;

const result = server.callTool('schemd_patch', {
	source,
	edits: [
		{ op: 'set-label', id: 'R1', label: '47 k' },
		{ op: 'move-component', id: 'R2', x: 340, y: 100 }
	]
});
console.log(result.structuredContent.source);
```

<!-- schemd-output -->

```text
resistor:R1 "47 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (340, 100) #amber
R1.out -> R2.in #amber
```

<!-- /schemd-section -->

<!-- schemd-section: id=errors; title=Errors -->

A tool that could not do its work sets `isError`. Its content still has the full diagnostics, so the model can correct the source and try again. `schemd_diagnose` is different: finding errors is its purpose, and it returns a normal result with `ok: false`.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = 'resistr:R1 #amber';
for (const tool of ['schemd_diagnose', 'schemd_compile']) {
	const { isError = false, structuredContent } = server.callTool(tool, { source });
	console.log(tool, isError, structuredContent.ok);
}
const { structuredContent } = server.callTool('schemd_patch', {
	source: 'resistor:R1 #amber',
	edits: [{ op: 'rename', id: 'R1' }]
});
console.log(structuredContent.issues);
```

<!-- schemd-output -->

```text
schemd_diagnose false false
schemd_compile true false
[
  {
    path: '/edits/0/op',
    message: 'op must be one of: add-component, remove-component, move-component, set-label, set-option, add-connection, remove-connection.'
  }
]
```

<!-- /schemd-section -->
