<!-- schemd-doc: id=getting-started; label=Primer dibujo desde JSON; title=Dibuje un circuito a partir de JSON; summary=Instale @schemd/json, describa un filtro como objeto JSON y compílelo a SVG con una sola llamada.; category=Guías; order=10 -->

Un programa que construye circuitos ya tiene los componentes en memoria, y un modelo de lenguaje con salida estructurada devuelve JSON. En ambos casos resulta más fácil producir un objeto que texto schemd. `@schemd/json` recibe ese objeto, lo comprueba, escribe el código fuente schemd y compila el dibujo.

<!-- schemd-section: id=install; title=Instale el paquete -->

El paquete no tiene dependencias propias. Usa la copia de `@schemd/core` de su proyecto, así que debe instalar ambos. Se requiere Node.js 24 o posterior.

```sh
npm install @schemd/json @schemd/core
```

Se admite cualquier versión de core desde la 1.6.0 hasta la 2.0.0, esta última excluida. Use la 1.7.0 o una posterior si una hoja necesita símbolos IEC, porque el campo `standard` depende de ella. Use la 1.10.0 o una posterior para `annotations`, que marca tensiones y corrientes.

<!-- /schemd-section -->

<!-- schemd-section: id=compile; title=Compile el objeto -->

Un documento solo necesita `components`. La mayoría incluye también `connections`, cuyos extremos se escriben `ID.port`, y un `fence` que da nombre al dibujo. Guarde el programa siguiente como `filter.mts` y ejecútelo con `node filter.mts`.

```ts
import { compileSchemdJson, type SchemdJsonDocument } from '@schemd/json';
import { writeFileSync } from 'node:fs';

const filter: SchemdJsonDocument = {
	fence: { title: 'RC low-pass filter', bounds: 'auto' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{ kind: 'resistor', id: 'R1', label: '1 k\\Omega', at: { x: 240, y: 100 }, color: '#amber' },
		{ kind: 'port', id: 'OUT', label: 'Output', at: { x: 480, y: 100 }, color: '#emerald' },
		{
			kind: 'capacitor',
			id: 'C1',
			label: '100 nF',
			at: { x: 360, y: 200 },
			color: '#cyan',
			options: { orientation: 'down', 'label-pos': 'left' }
		},
		{ kind: 'ground', id: 'G1', at: { x: 360, y: 320 }, options: { 'label-pos': 'bottom' } }
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue', curve: 'ortho' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'R1.out', to: 'C1.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'C1.out', to: 'G1.in', curve: 'ortho' }
	]
};

const result = compileSchemdJson(filter);
if (!result.ok) {
	for (const { path, message } of result.issues) console.error(path, message);
	for (const { line, message } of result.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', result.svg);
process.stdout.write(result.source);
```

El programa escribe `filter.svg` y muestra el código fuente del que procede el dibujo:

<!-- schemd-output -->

```schemd bounds="auto" title="RC low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
port:OUT "Output" at (480, 100) #emerald
capacitor:C1 "100 nF" at (360, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (360, 320) #slate [label-pos=bottom]

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho net=VOUT]
R1.out -> C1.in #emerald [ortho net=VOUT]
C1.out -> G1.in #slate [ortho]
```

La tierra no tiene color en el objeto, por lo que recibió `#slate`, el valor predeterminado. Indique `defaultColor` para elegir otro.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Dos clases de fallo -->

`compileSchemdJson` no lanza una excepción cuando el documento es incorrecto. Devuelve `ok: false`, y el motivo aparece en una de estas dos listas:

- `issues` contiene los fallos del propio JSON, como una propiedad desconocida o un color que no se puede leer. Cada uno incluye un JSON Pointer al campo.
- `diagnostics` contiene los fallos que encuentra después el compilador, como un terminal que el componente no tiene o dos componentes superpuestos. Indican una línea y una columna del código fuente generado, que se devuelve junto con ellos.

Solo una de las listas tiene entradas en cada caso, porque un documento con fallos en el JSON nunca llega a compilarse. [Validación](/docs/json/latest/validation) explica cómo usar ambas.

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Contenido de un resultado correcto -->

Además de `svg` y `source`, el resultado incluye lo que midió el compilador. `netlist` enumera las redes, `rules` los avisos de las reglas de diseño y `labelOverlaps` las etiquetas situadas sobre un cable o sobre otro componente. Revise los dos últimos antes de publicar un dibujo generado, ya que ninguno detiene la compilación.

También puede omitir las coordenadas. En ese caso el compilador coloca los componentes, lo que basta para una cadena corta. Si el circuito tiene ramas, pase `source` a [`@schemd/layout`](/docs/layout/latest/getting-started) y compile lo que devuelve.

<!-- /schemd-section -->
