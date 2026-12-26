<!-- schemd-doc: id=validation; label=Validation and schema; title=Check a document and return its faults; summary=Read the issues that validateSchemdJson reports, send them back to a language model, and use the JSON Schema for structured output.; category=Guides; order=30 -->

JSON that comes from a model or a web request cannot be trusted to have the right shape. `validateSchemdJson` accepts any value at all and returns a list of faults, which is empty when `jsonToSchemd` can write the source.

<!-- schemd-section: id=issues; title=Read the issues -->

Every issue has two fields. `path` is a JSON Pointer such as `/components/0/kind`, and `message` says what is expected there. All the faults come back together, so one more round is usually enough to correct them.

```ts
import { validateSchemdJson } from '@schemd/json';

const answer: unknown = JSON.parse(`{
  "components": [
    { "kind": "resistr", "id": "R1", "at": { "x": 100, "y": 100 } },
    { "kind": "capacitor", "id": "C1", "colour": "#cyan" },
    { "kind": "source", "id": "V1", "options": { "type": "battry" } }
  ],
  "connections": [{ "from": "R1", "to": "C1.in" }]
}`);

for (const { path, message } of validateSchemdJson(answer)) console.log(path, message);
```

<!-- schemd-output -->

```text
/components/0/kind Unknown component kind "resistr".
/components/1/colour Unknown property "colour".
/components/2/options Option type must be one of: voltage-dc, voltage-ac, voltage-pulse, current-dc, current-ac, battery, vcvs, vccs, ccvs, cccs.
/connections/0/from from must be of the form ID.port.
```

A value that is not an object at all has an empty path, which in JSON Pointer means the whole document.

<!-- /schemd-section -->

<!-- schemd-section: id=stages; title=What is checked, and when -->

Validation reads names, types and values. It knows the options of each kind and reports a wrong one at `/components/N/options`, but it does not follow references between parts, so a connection to a missing part passes this step and fails in the next.

| Fault                                                    | Reported by                                               |
| -------------------------------------------------------- | --------------------------------------------------------- |
| Unknown property, kind or option, wrong type, bad colour | `validateSchemdJson`, `jsonToSchemd`, `compileSchemdJson` |
| Missing part, port that does not exist, duplicate ID     | `compileSchemdJson`, in `diagnostics`                     |
| Parts that overlap, a wire with no route                 | `compileSchemdJson`, in `diagnostics`                     |
| Shorted supply, part with no connection                  | `compileSchemdJson`, in `rules` of a good result          |

Hence a program should accept a drawing only from `compileSchemdJson`. The example has a port that a resistor does not have:

```ts
import { compileSchemdJson, validateSchemdJson } from '@schemd/json';

const document = {
	components: [
		{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
		{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
	],
	connections: [{ from: 'R1.gate', to: 'R2.in' }]
};

console.log(validateSchemdJson(document).length, 'issues');
const result = compileSchemdJson(document);
if (!result.ok)
	for (const { subcode, line, message, hint } of result.diagnostics)
		console.log(`${subcode}, line ${line}: ${message} ${hint}`);
```

<!-- schemd-output -->

```text
0 issues
invalid-port, line 4: Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

The line number belongs to `result.source`, the text that was generated from the document.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; title=Use the schema for structured output -->

`getSchemdJsonSchema()` returns a JSON Schema, draft 2020-12, made from the grammar of the installed compiler. Pass it as the parameters of a tool or as the response format of a model.

```ts
import { getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
console.log(schema.$schema);
console.log(schema.required);

const tool = {
	name: 'draw_circuit',
	description: 'Draw a circuit from its parts and connections.',
	parameters: schema
};
console.log(JSON.stringify(tool).length < 4096);
```

<!-- schemd-output -->

```text
https://json-schema.org/draft/2020-12/schema
[ 'components' ]
true
```

The schema fixes the shape. Rules that join two fields, such as `at` against `placement`, and the options of each kind are checked only by the functions above. Some providers accept only part of JSON Schema, so read their documentation for the keywords they refuse.

<!-- /schemd-section -->

<!-- schemd-section: id=repair; title=Return the faults to a model -->

Send the list back as it is and ask for the whole document again. Since the pointers are exact, a model can match each one to a field it wrote.

```ts
import { compileSchemdJson } from '@schemd/json';

/** The faults in a form that a model can act on, or the drawing. */
export function review(answer: unknown): { svg: string } | { faults: string[] } {
	const result = compileSchemdJson(answer);
	if (result.ok) return { svg: result.svg };
	return {
		faults: [
			...result.issues.map(({ path, message }) => `${path || '/'}: ${message}`),
			...result.diagnostics.map(({ message, hint }) => [message, hint].filter(Boolean).join(' '))
		]
	};
}

console.log(review({ components: [{ kind: 'resistor', id: '1R' }] }));
```

<!-- schemd-output -->

```text
{
  faults: [ '/components/0/id: id must match ^[A-Za-z][A-Za-z0-9_-]*$.' ]
}
```

Set a limit on the number of rounds. [`@schemd/mcp`](/docs/mcp/latest/setup) offers the same check to an AI client as a tool.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limit untrusted input -->

`compileSchemdJson` accepts `limits`, with the same names as the compiler. A document over a limit returns a diagnostic and no drawing. The option is not available on the other functions, which never compile anything.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson(
	{
		components: [
			{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
			{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
		]
	},
	{ limits: { components: 1 } }
);
if (!result.ok) console.log(result.diagnostics[0]!.code, result.diagnostics[0]!.message);
```

<!-- schemd-output -->

```text
limit Schematic exceeds the 1 component limit.
```

[Limits](/docs/latest/limits) lists every name with its default.

<!-- /schemd-section -->
