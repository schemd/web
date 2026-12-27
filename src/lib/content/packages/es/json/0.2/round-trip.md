<!-- schemd-doc: id=round-trip; label=De schemd a JSON y a la inversa; title=Convierta schemd en JSON y a la inversa; summary=Qué conserva schemdToJson, qué detalles del código fuente no puede conservar y cómo confirmar que ambas formas dibujan el mismo circuito.; category=Guías; order=40 -->

`schemdToJson` lee código fuente schemd y devuelve el mismo circuito como documento. Otro programa puede entonces cambiar un valor o enumerar los componentes sin un analizador propio. `jsonToSchemd` vuelve a escribir el resultado como código fuente.

<!-- schemd-section: id=convert; title=Convierta en ambos sentidos -->

```ts
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const source = `// Feedback network
resistor:RF "47 k\\Omega" at (120, 100) #amber
resistor:RG "10 k\\Omega" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho net=FB]`;

const document = schemdToJson(source, { title: 'Feedback network', bounds: 'auto' });
console.log(JSON.stringify(document.components[1]));

const back = jsonToSchemd(document);
if (back.ok) process.stdout.write(back.source);
```

<!-- schemd-output -->

```text
{"kind":"resistor","id":"RG","label":"10 k\\Omega","at":{"x":332,"y":100},"color":"#amber"}
resistor:RF "47 k\Omega" at (120, 100) #amber
resistor:RG "10 k\Omega" at (332, 100) #amber

RF.out -> RG.in #cyan [ortho net=FB]
```

A diferencia de las demás funciones, `schemdToJson` lanza excepciones. Necesita un código fuente que compile, y cualquier error en él produce el `SchematicSyntaxError` del compilador con un número de línea.

<!-- /schemd-section -->

<!-- schemd-section: id=lost; title=Lo que no se conserva -->

El documento describe el circuito una vez leído por el compilador. Como muestra el ejemplo, el comentario ha desaparecido y `right-of RF by 120` se ha convertido en un par de coordenadas. Se pierden estos detalles del código fuente:

- Los comentarios, las líneas en blanco y los espacios.
- Las posiciones relativas y los componentes sin posición. En ambos casos se devuelve `at`.
- Las definiciones de subcircuitos. Cada instancia se devuelve como sus componentes por separado, con nombres como `U1_RT`.
- Las opciones que tienen su valor predeterminado y el orden en que se escribieron.
- La diferencia entre un `net` escrito y uno que se deduce de los cables. Solo se devuelven los nombres escritos.

Permanece todo lo que afecta al dibujo: etiquetas, colores, opciones, estilos de cable, nombres de red, anchos de bus y los ajustes de la cabecera. Conserve el archivo original si alguien lo edita a mano y considere el JSON como algo derivado de él.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Hojas con símbolos IEC -->

En una hoja con `standard: 'iec'`, un componente concreto puede seguir pidiendo su símbolo IEEE. Esa elección se conserva en `options`, así que el componente tiene el mismo aspecto después de la doble conversión.

```ts
import { schemdToJson } from '@schemd/json';

const { fence, components } = schemdToJson(
	`resistor:R1 "1 k" at (100, 100) #amber
resistor:R2 "1 k" at (260, 100) #amber [standard=ieee]`,
	{ title: 'Two symbols', bounds: 'auto', standard: 'iec' }
);
console.log(
	fence?.standard,
	components.map(({ id, options }) => [id, options])
);
```

<!-- schemd-output -->

```text
iec [ [ 'R1', undefined ], [ 'R2', { standard: 'ieee' } ] ]
```

Con una versión de core anterior a la 1.7.0 la llamada lanza una excepción, porque esa versión descartaría la elección.

<!-- /schemd-section -->

<!-- schemd-section: id=confirm; title=Confirme que nada ha cambiado -->

Compare los dibujos y no el texto, ya que es normal que el código fuente difiera. Una instantánea de `@schemd/core` enumera como texto todas las posiciones y recorridos, sin colores ni marcado.

```ts
import { parseSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const fence = { title: 'Feedback network', bounds: 'auto' } as const;
const source = `resistor:RF "47 k" at (120, 100) #amber
resistor:RG "10 k" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho]`;

const back = jsonToSchemd(schemdToJson(source, fence));
if (!back.ok) throw new Error(back.issues[0]!.message);

const snapshot = (text: string) => snapshotSchematic(parseSchematic(text, fence), fence);
console.log(snapshot(back.source) === snapshot(source));
```

<!-- schemd-output -->

```text
true
```

<!-- /schemd-section -->
