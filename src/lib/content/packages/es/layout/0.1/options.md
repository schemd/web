<!-- schemd-doc: id=options; label=Opciones y resultado; title=Opciones y resultado de la colocación; summary=Todas las opciones de layoutSchematic con su valor predeterminado, los campos de un resultado correcto y de uno fallido, y los límites que conviene conocer.; category=Guías; order=30 -->

`layoutSchematic(source, options)` recibe el texto y un objeto. Todas las opciones tienen un valor predeterminado, y la mayoría de las hojas solo necesita `fence`.

<!-- schemd-section: id=options; title=Opciones -->

| Opción           | Valor predeterminado    | Significado                                                       |
| ---------------- | ----------------------- | ----------------------------------------------------------------- |
| `fence`          | `Schematic`, `auto`     | Título, tamaño, etiquetas, norma y límites, como en el compilador |
| `origin`         | `{ x: 100, y: 120 }`    | Dónde empiezan la primera columna y la primera fila               |
| `columnGap`      | `80`                    | Espacio libre entre dos columnas                                  |
| `rowGap`         | `70`                    | Espacio libre entre dos filas                                     |
| `groupGap`       | `110`                   | Espacio entre circuitos que no comparten ningún cable             |
| `snap`           | `10`                    | Las coordenadas son múltiplos de este número                      |
| `crossingSweeps` | `4`                     | Cuántas veces se reordenan las filas para reducir los cruces      |
| `autoOrient`     | `true`                  | Gira los componentes pasivos conectados a tierra                  |
| `resolveLabels`  | `true`                  | Mueve una etiqueta tapada a un lado libre                         |
| `relaxScales`    | `[1, 1.35, 1.75, 2.25]` | Factores de separación que se prueban, en este orden              |

Pase el mismo `fence` con el que compila. El tamaño de una etiqueta depende de `labels` y el de algunos símbolos, de `standard`, por lo que con otra cabecera la hoja podría dejar de caber.

Los valores no se comprueban. Con una separación negativa, por ejemplo, los componentes se superponen y el resultado es un fallo.

<!-- /schemd-section -->

<!-- schemd-section: id=spacing; title=Cambie la separación -->

Las separaciones se miden entre los bordes de los componentes con sus etiquetas. Un `columnGap` mayor deja sitio para los nombres de red sobre los cables.

```ts
import { layoutSchematic } from '@schemd/layout';

const source = `port:IN "In" #blue
resistor:R1 "1 k" #amber
port:OUT "Out" #emerald
IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho]`;

for (const columnGap of [40, 80, 160]) {
	const result = layoutSchematic(source, { columnGap });
	if (result.ok)
		console.log(
			columnGap,
			result.sheet.width,
			result.placements.map(({ x }) => x)
		);
}
```

<!-- schemd-output -->

```text
40 400 [ 150, 280, 410 ]
80 480 [ 150, 320, 490 ]
160 640 [ 150, 400, 650 ]
```

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Lea el resultado -->

Compruebe primero `ok`. Un resultado correcto tiene estos campos:

| Campo              | Contenido                                                           |
| ------------------ | ------------------------------------------------------------------- |
| `source`, `fence`  | Lo que debe pasar a `compileSchematic`                              |
| `placements`       | `id`, `x`, `y`, `layer`, `row`, `role` y, si se giró, `orientation` |
| `relaxationStep`   | Índice del factor de separación que funcionó                        |
| `labelAdjustments` | Etiquetas que se movieron, con su nuevo lado                        |
| `labelOverlaps`    | Etiquetas que siguen tapadas                                        |
| `sheet`            | Posición y tamaño del dibujo                                        |
| `netlist`, `rules` | Las redes y los avisos de las reglas de diseño                      |
| `routing`          | El informe del compilador sobre los cables                          |

`labelOverlaps` es el campo que debe revisar, ya que una hoja con una etiqueta tapada sigue siendo un resultado correcto. Mueva esa etiqueta con `label-pos` o acórtela.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Cuando falla -->

Un resultado fallido tiene `diagnostics`, cada uno con una línea y un mensaje del compilador. Si el propio texto es incorrecto, `source` es el texto que usted entregó y no se colocó nada. Si ningún factor dio una hoja en la que todo cabe, `source` y `placements` contienen el último intento, que puede dibujar para ver dónde falta espacio.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`resistor:R1 #amber
resistor:R2 #amber
R1.gate -> R2.in #amber [ortho]`);

if (!result.ok)
	for (const { line, subcode, message, hint } of result.diagnostics)
		console.log(line, subcode, message, hint);
```

<!-- schemd-output -->

```text
3 invalid-port Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

Hay un caso que lanza un error en la versión 0.1. Si unos componentes que ya tienen coordenadas se superponen entre sí o a una instancia de subcircuito, se produce un `SchematicSyntaxError` antes de empezar la colocación. Elimine antes las coordenadas antiguas o capture el error.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Límites de la entrada -->

Se aplican los límites del compilador, y `fence.limits` los reduce. Fíjelos cuando el código fuente proceda de fuera de su programa. Los circuitos grandes tardan más porque cada intento compila toda la hoja, así que ejecute la colocación en un worker si una página debe seguir respondiendo.

<!-- /schemd-section -->
