<!-- schemd-doc: id=getting-started; label=Primera colocación; title=Coloque los componentes de un circuito; summary=Instale @schemd/layout, entréguele un circuito sin coordenadas y compile el código fuente que devuelve.; category=Guías; order=10 -->

`@schemd/layout` elige una posición para cada componente y la escribe en el código fuente como `at (x, y)`. El resultado es texto schemd corriente. Puede leerlo, cambiar una coordenada a mano y confirmarlo en el repositorio con el resto de sus archivos.

<!-- schemd-section: id=install; title=Instale el paquete -->

El paquete trabaja con la copia de `@schemd/core` de su proyecto, desde la versión 1.6.0 hasta la 2.0.0, esta última excluida. No tiene otras dependencias y necesita Node.js 24 o posterior. También funciona en un navegador.

```sh
npm install @schemd/layout @schemd/core
```

<!-- /schemd-section -->

<!-- schemd-section: id=place; title=Coloque un circuito -->

Escriba los componentes y los cables y omita las coordenadas. Use `[ortho]` en los cables, para que cada uno pueda rodear los componentes. Guarde este programa como `place.mts` y ejecútelo con `node place.mts`.

```ts
import { compileSchematic } from '@schemd/core';
import { layoutSchematic } from '@schemd/layout';
import { writeFileSync } from 'node:fs';

const source = `source:VIN "5 V" #blue [type=voltage-dc]
resistor:R1 "1 k\\Omega" #amber
capacitor:C1 "100 nF" #cyan
load:RL "Load" #emerald
ground:GND #slate

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]`;

const placed = layoutSchematic(source, { fence: { bounds: 'auto', title: 'Filter with a load' } });
if (!placed.ok) {
	for (const { line, message } of placed.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', compileSchematic(placed.source, placed.fence).svg);
console.log(placed.source);
```

El programa escribe el dibujo en `filter.svg` y muestra el nuevo código fuente:

<!-- schemd-output -->

```schemd bounds="auto" title="Filter with a load"
source:VIN "5 V" at (150, 180) #blue [type=voltage-dc]
resistor:R1 "1 k\Omega" at (320, 180) #amber
capacitor:C1 "100 nF" at (320, 370) #cyan [orientation=down label-pos=left]
load:RL "Load" at (490, 180) #emerald
ground:GND at (320, 570) #slate [label-pos=bottom]

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Han cambiado tres cosas. Cada componente tiene una coordenada, el condensador apunta hacia la tierra y dos etiquetas se movieron a un lado donde nada las tapa.

<!-- /schemd-section -->

<!-- schemd-section: id=keep; title=Conserve el resultado -->

El mismo código fuente con las mismas opciones da siempre las mismas coordenadas. Si otras personas van a editar el diagrama, colóquelo una vez y guarde el resultado en lugar del original. Una herramienta que genera un circuito nuevo cada vez puede llamar a `layoutSchematic` justo antes de compilar.

Si lo ejecuta de nuevo sobre una hoja ya colocada, se sustituyen todas las coordenadas, incluidas las que usted cambió. Por eso conviene mover componentes a mano solo después de la última ejecución.

<!-- /schemd-section -->

<!-- schemd-section: id=when; title=Cuándo lo necesita -->

El compilador también coloca los componentes sin coordenadas, de una forma más sencilla que sirve para una cadena corta. Use este paquete cuando un circuito tenga ramas, realimentación o una tierra compartida por varios componentes. [`@schemd/json`](/docs/json/latest/getting-started) y las importaciones de netlists producen a menudo circuitos así.

[Cómo se eligen las posiciones](/docs/layout/latest/placement) explica las reglas, y [Opciones y resultado](/docs/layout/latest/options) enumera todos los ajustes.

<!-- /schemd-section -->
