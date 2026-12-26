<!-- schemd-doc: id=tools; label=Las diez herramientas; title=Qué hace cada herramienta; summary=Argumentos, resultados y errores de las diez herramientas de @schemd/mcp, agrupadas según el trabajo que realizan.; category=Guías; order=20 -->

Todas las herramientas devuelven su resultado como contenido estructurado, con los mismos datos en texto JSON para los clientes que solo muestran texto. Ninguna escribe archivos. El cliente decide qué hacer con el código fuente o el SVG.

<!-- schemd-section: id=arguments; title=Argumentos comunes -->

`source` es texto schemd sin la línea de cabecera. `fence` es un objeto con los ajustes que figurarían en esa línea:

| Campo      | Valor                                        |
| ---------- | -------------------------------------------- |
| `title`    | Texto                                        |
| `bounds`   | `"auto"`, o un objeto con `width` y `height` |
| `labels`   | `both`, `value`, `id` o `none`               |
| `standard` | `ieee` o `iec`                               |

Si falta, se usan un tamaño automático y el título `Schematic`.

<!-- /schemd-section -->

<!-- schemd-section: id=learn; title=Conocer el lenguaje -->

`schemd_schema` responde preguntas sobre la gramática. Sin argumentos enumera todos los tipos de componente. Con `kind` devuelve las opciones y los terminales de un componente, y `options` da los terminales para un ajuste concreto. `family` limita la lista a `electrical`, `digital`, `quantum` o `uml`. `section` devuelve un capítulo de la gramática, por ejemplo `placement` o `limits`.

Un modelo debería llamarla antes de usar un componente por primera vez. Los nombres de los terminales son el error más frecuente.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Dibujar -->

| Herramienta        | Recibe                                                                  | Devuelve                                                                |
| ------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `schemd_layout`    | `source`, `fence`, `columnGap`, `rowGap`, `autoOrient`, `resolveLabels` | Código fuente con coordenadas, posiciones, redes y avisos de las reglas |
| `schemd_compile`   | `source`, `fence`, `mode`, `idPrefix`, `includeSourceMap`, `autoLayout` | SVG, código fuente, tamaño de la hoja, posiciones y medidas             |
| `schemd_from_json` | `document`, `compile`, `mode`, `defaultColor`                           | Código fuente y, salvo que `compile` sea `false`, el dibujo compilado   |

`mode` es `full` de forma predeterminada en `schemd_compile`. Un SVG así contiene los datos que necesita `schemd_decompile`. Active `autoLayout` para colocar los componentes y compilar en una sola llamada. El documento para `schemd_from_json` se describe en las [guías de `@schemd/json`](/docs/json/latest/document-format).

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Comprobar -->

| Herramienta       | Devuelve                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `schemd_diagnose` | Errores del compilador con línea, columna y una sugerencia, y etiquetas tapadas             |
| `schemd_inspect`  | Las redes, los avisos de las siete reglas de diseño, etiquetas tapadas, cables y posiciones |
| `schemd_describe` | Una descripción en inglés hecha a partir de las redes                                       |
| `schemd_snapshot` | Todas las posiciones y recorridos como texto, para comparar dos versiones                   |

Las cuatro reciben `source` y `fence`. Use `schemd_inspect` para comparar un dibujo con una petición, porque una hoja que compila puede conectar aun así los pines equivocados.

<!-- /schemd-section -->

<!-- schemd-section: id=change; title=Modificar -->

`schemd_patch` cambia declaraciones concretas y deja el resto del texto como está, comentarios incluidos. Cada entrada de `edits` tiene un `op`: `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` o `remove-connection`. Todas se comprueban antes de aplicar la primera. El nuevo código fuente se compila y se inspecciona, y la herramienta devuelve ambos resultados.

`schemd_decompile` recibe un `svg` compilado en modo full y devuelve el código fuente, con una lista de lo que no se pudo recuperar.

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

<!-- schemd-section: id=errors; title=Errores -->

Una herramienta que no pudo hacer su trabajo indica `isError`. Su contenido incluye igualmente los diagnósticos completos, de modo que el modelo puede corregir el código fuente e intentarlo otra vez. `schemd_diagnose` es distinta: su finalidad es encontrar errores, y devuelve un resultado normal con `ok: false`.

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
