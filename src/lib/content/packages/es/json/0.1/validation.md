<!-- schemd-doc: id=validation; label=Validación y esquema; title=Compruebe un documento y devuelva sus fallos; summary=Lea los fallos que comunica validateSchemdJson, devuélvalos a un modelo de lenguaje y use el JSON Schema para la salida estructurada.; category=Guías; order=30 -->

No se puede confiar en que el JSON de un modelo o de una petición web tenga la forma correcta. `validateSchemdJson` acepta cualquier valor y devuelve una lista de fallos, que está vacía cuando `jsonToSchemd` puede escribir el código fuente.

<!-- schemd-section: id=issues; title=Lea los fallos -->

Cada fallo tiene dos campos. `path` es un JSON Pointer como `/components/0/kind`, y `message` indica qué se espera en ese lugar. Todos los fallos llegan juntos, así que suele bastar una ronda más para corregirlos.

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

Si el valor ni siquiera es un objeto, la ruta está vacía, lo que en JSON Pointer designa el documento completo.

<!-- /schemd-section -->

<!-- schemd-section: id=stages; title=Qué se comprueba y cuándo -->

La validación lee nombres, tipos y valores. Conoce las opciones de cada tipo de componente y comunica las incorrectas en `/components/N/options`, pero no sigue las referencias entre componentes, de modo que una conexión con un componente inexistente supera este paso y falla en el siguiente.

| Fallo                                                                                         | Lo comunica                                               |
| --------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Propiedad, tipo de componente u opción desconocidos, tipo de dato incorrecto, color no válido | `validateSchemdJson`, `jsonToSchemd`, `compileSchemdJson` |
| Componente que falta, terminal inexistente, ID duplicado                                      | `compileSchemdJson`, en `diagnostics`                     |
| Componentes superpuestos, cable sin recorrido posible                                         | `compileSchemdJson`, en `diagnostics`                     |
| Alimentación en cortocircuito, componente sin conexión                                        | `compileSchemdJson`, en `rules` de un resultado correcto  |

Por tanto, un programa solo debe aceptar un dibujo que proceda de `compileSchemdJson`. El ejemplo usa un terminal que una resistencia no tiene:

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

El número de línea se refiere a `result.source`, el texto generado a partir del documento.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; title=Use el esquema para la salida estructurada -->

`getSchemdJsonSchema()` devuelve un JSON Schema, borrador 2020-12, creado a partir de la gramática del compilador instalado. Páselo como parámetros de una herramienta o como formato de respuesta de un modelo.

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

El esquema determina la forma. Las reglas que relacionan dos campos, como `at` y `placement`, y las opciones de cada tipo de componente solo las comprueban las funciones anteriores. Algunos proveedores admiten únicamente una parte de JSON Schema, así que consulte en su documentación qué palabras clave rechazan.

<!-- /schemd-section -->

<!-- schemd-section: id=repair; title=Devuelva los fallos a un modelo -->

Envíe la lista tal como está y pida de nuevo el documento completo. Como las rutas son exactas, el modelo puede asociar cada una con un campo que escribió.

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

Limite el número de rondas. [`@schemd/mcp`](/docs/mcp/latest/setup) ofrece la misma comprobación a un cliente de IA en forma de herramienta.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limite la entrada que no es de confianza -->

`compileSchemdJson` acepta `limits`, con los mismos nombres que el compilador. Un documento que supera un límite devuelve un diagnóstico y ningún dibujo. La opción no existe en las demás funciones, que nunca compilan.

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

[Límites](/docs/latest/limits) enumera todos los nombres con su valor predeterminado.

<!-- /schemd-section -->
