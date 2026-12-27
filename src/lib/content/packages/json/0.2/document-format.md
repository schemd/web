<!-- schemd-doc: id=document-format; label=Document format; title=Every field of the JSON document; summary=The fence, parts, relative positions, connections and subcircuits that a schemd JSON document can hold, with the limits on each value.; category=Guides; order=20 -->

The document mirrors the text language: one object for each declaration, and one property for each thing the declaration can say. No other property is accepted. A misspelt name is therefore reported and never ignored.

<!-- schemd-section: id=top; title=The top level -->

| Property      | Required | Contents                                            |
| ------------- | -------- | --------------------------------------------------- |
| `components`  | yes      | At least one part or subcircuit instance            |
| `connections` | no       | The wires between them                              |
| `annotations` | no       | Voltage and current references                      |
| `subcircuits` | no       | Blocks that `components` can use by name            |
| `fence`       | no       | Title, sheet size, label mode and drafting standard |

The four properties of `fence` are all optional.

| Property   | Value                                              | When omitted                   |
| ---------- | -------------------------------------------------- | ------------------------------ |
| `title`    | One line of 1 to 256 characters                    | `Schematic`, or `defaultTitle` |
| `bounds`   | `"auto"`, or `width` and `height` as whole numbers | `"auto"`                       |
| `labels`   | `both`, `value`, `id` or `none`                    | The compiler shows both        |
| `standard` | `ieee` or `iec`                                    | The compiler uses IEEE symbols |

<!-- /schemd-section -->

<!-- schemd-section: id=components; title=Parts -->

`kind` and `id` are required. The kind is one of the [parts the compiler knows](/components), or the name of a subcircuit in the same document. An `id` starts with a letter and continues with letters, digits, `_` or `-`.

| Property    | Value                                                                    |
| ----------- | ------------------------------------------------------------------------ |
| `label`     | One line of text without double quotes. Math such as `\Omega` is allowed |
| `at`        | `x` and `y`, the centre of the part                                      |
| `placement` | A list of relations to other parts, used in place of `at`                |
| `color`     | One colour: `#amber`, a hex colour, `rgb(...)` or `hsl(...)`             |
| `options`   | The part's own options, with text or numbers as values                   |

In JSON a backslash is written twice, so one kilohm is `"1 k\\Omega"`. The options are those of the text language. An `ic` must declare at least one side of pins there, for example `"left": "VIN,GND"`.

A part has either `at` or `placement`. Having both is an issue, while having neither leaves the position to the compiler.

<!-- /schemd-section -->

<!-- schemd-section: id=placement; title=Positions relative to another part -->

Every relation has a `kind` and a `ref`, the part it is measured from. The kinds `right-of`, `left-of`, `above` and `below` accept a `gap`. The other two, `aligned-x` and `aligned-y`, accept `at`, the part's own port that should line up with `port` on the reference.

```ts
import { jsonToSchemd } from '@schemd/json';

const result = jsonToSchemd({
	fence: { title: 'Divider placed by relations' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{
			kind: 'resistor',
			id: 'R1',
			label: '22 k\\Omega',
			placement: [{ kind: 'right-of', ref: 'IN', gap: 100 }],
			color: '#amber'
		},
		{
			kind: 'port',
			id: 'OUT',
			label: 'Output',
			placement: [
				{ kind: 'right-of', ref: 'R1', gap: 120 },
				{ kind: 'aligned-y', ref: 'R1', port: 'out', at: 'in' }
			],
			color: '#emerald'
		}
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald' }
	]
});
if (result.ok) process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider placed by relations"
port:IN "Input" at (80, 100) #blue
resistor:R1 "22 k\Omega" right-of IN by 100 #amber
port:OUT "Output" right-of R1 by 120 aligned-y with R1.out at in #emerald

IN.out -> R1.in #blue
R1.out -> OUT.in #emerald
```

[Placement](/docs/latest/placement) in the compiler's documentation gives the exact meaning of each relation.

<!-- /schemd-section -->

<!-- schemd-section: id=connections; title=Connections -->

`from` and `to` are required and have the form `ID.port`. All other properties change how the wire is drawn or what it stands for.

| Property                   | Value                                                            |
| -------------------------- | ---------------------------------------------------------------- |
| `color`                    | As for a part                                                    |
| `curve`                    | `line` (the default), `ortho` or `bezier`                        |
| `net`                      | A name of 1 to 64 characters that joins connections into one net |
| `width`                    | Number of bus lines, from 1 to 256                               |
| `label`                    | 1 to 256 characters beside the wire                              |
| `signal`                   | The signal domain, such as `digital` or `quantum`                |
| `relation`                 | A UML relation, such as `dependency`                             |
| `markerStart`, `markerEnd` | The arrowhead at each end                                        |
| `dashed`, `trunk`          | `true` or `false`                                                |

Use `ortho` for electrical circuits. A plain `line` runs straight from one pin to the other and is refused when a part is in its way.

<!-- /schemd-section -->

<!-- schemd-section: id=annotations; title=Voltages and currents -->

`annotations` marks a voltage or a current on the drawing, without any effect on the circuit. It belongs to the document or to a subcircuit and holds one object for each reference.

| Property     | Value                                                                  |
| ------------ | ---------------------------------------------------------------------- |
| `quantity`   | `voltage` or `current`, required                                       |
| `from`, `to` | Two terminals of the form `ID.port`, both required                     |
| `label`      | 1 to 256 characters. Without it, only the arrow or the signs are drawn |
| `color`      | As for a part                                                          |
| `side`       | `auto` (the default), `top`, `bottom`, `left` or `right`               |
| `style`      | `arrow` (the default) or `signs`, for a voltage only                   |
| `pos`        | `before`, `mid` (the default) or `after`, for a current only           |

A voltage is positive at `from`, and a current points toward `to`. When the two terminals of a current are on different parts, exactly one connection must join them.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Shunt with its voltage and current' },
	components: [{ kind: 'resistor', id: 'RS', label: '0.1 \\Omega', at: { x: 150, y: 120 } }],
	annotations: [
		{ quantity: 'voltage', from: 'RS.in', to: 'RS.out', label: 'V_S', style: 'signs' },
		{ quantity: 'current', from: 'RS.in', to: 'RS.out', label: 'I_S', side: 'top' }
	]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Shunt with its voltage and current"
resistor:RS "0.1 \Omega" at (150, 120) #slate

voltage "V_S" across RS.in -> RS.out #slate [style=signs]
current "I_S" along RS.in -> RS.out #slate [side=top]
```

The property needs `@schemd/json` 0.2.0 and `@schemd/core` 1.10.0. An earlier compiler still accepts every other document, and `annotations` is then an issue at its own path. [Voltages and currents](/docs/latest/references) in the compiler's documentation describes the marks themselves.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Subcircuits -->

A block has a `name`, its own `components` and `connections`, and `expose`, which gives an outside name to a port within the block. `params` lists the values an instance may set. A parameter with a string has that string as its default, and one with `null` must be set each time.

Inside the block, `{{name}}` stands for a parameter. The instance uses the block's name as its `kind` and passes values in `options`. It must have `at`, and it can have neither a label nor a colour.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Divider from a subcircuit' },
	subcircuits: [
		{
			name: 'divider',
			params: { top: null, bottom: '10 k\\Omega' },
			components: [
				{
					kind: 'resistor',
					id: 'RT',
					label: '{{top}}',
					at: { x: 0, y: 0 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				},
				{
					kind: 'resistor',
					id: 'RB',
					label: '{{bottom}}',
					at: { x: 0, y: 140 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				}
			],
			connections: [{ from: 'RT.out', to: 'RB.in', color: '#emerald' }],
			expose: { vin: 'RT.in', mid: 'RT.out', gnd: 'RB.out' }
		}
	],
	components: [
		{ kind: 'divider', id: 'U1', at: { x: 200, y: 100 }, options: { top: '22 k\\Omega' } },
		{ kind: 'testpoint', id: 'TP', label: 'V_{mid}', at: { x: 340, y: 170 }, color: '#emerald' }
	],
	connections: [{ from: 'U1.mid', to: 'TP.node', color: '#emerald', curve: 'ortho' }]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider from a subcircuit"
subcircuit divider [top bottom="10 k\Omega"] {
  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down label-pos=left]
  resistor:RB "{{bottom}}" at (0, 140) #amber [orientation=down label-pos=left]
  RT.out -> RB.in #emerald
  expose vin = RT.in
  expose mid = RT.out
  expose gnd = RB.out
}

divider:U1 at (200, 100) [top="22 k\Omega"]
testpoint:TP "V_{mid}" at (340, 170) #emerald

U1.mid -> TP.node #emerald [ortho]
```

<!-- /schemd-section -->
