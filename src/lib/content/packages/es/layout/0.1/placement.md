<!-- schemd-doc: id=placement; label=Cómo se eligen las posiciones; title=Cómo elige las posiciones; summary=Las reglas para columnas, alimentaciones, filas y dirección de los componentes, lo que se conserva de su código fuente y lo que ocurre cuando una hoja está demasiado llena.; category=Guías; order=20 -->

La colocación sigue reglas fijas y no usa números aleatorios. Conocerlas ayuda cuando un componente aparece donde no lo esperaba, porque lo que más influye es el orden y el sentido de sus declaraciones.

<!-- schemd-section: id=columns; title=Las columnas siguen la señal -->

Cada cable se lee de su primer extremo al segundo. Un componente ocupa la columna situada a la derecha del que lo alimenta, y si hay varios caminos decide el más largo. Escriba `VIN.positive -> R1.in` y la fuente quedará a la izquierda de la resistencia. Si invierte el cable, también se invierte el orden.

Un lazo no tiene principio, así que uno de sus cables se ignora en este paso, aunque se dibuja igualmente. Las fuentes, los relojes y las entradas lógicas que nada alimenta quedan a la izquierda, mientras que las cargas y los instrumentos de medida van a la derecha.

<!-- /schemd-section -->

<!-- schemd-section: id=rails; title=Alimentaciones arriba y tierras abajo -->

Los componentes `power` se colocan encima del circuito y los `ground` debajo. No ocupan una columna propia. Una alimentación con `[type=vss]` o `[type=negative]` va abajo, con las tierras.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`power:VCC "5 V" #rose
resistor:R1 "330 \\Omega" #amber
diode:D1 "LED" #emerald [type=led]
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> GND.in #slate [ortho]`);

if (result.ok) {
	for (const { id, role, x, y } of result.placements) console.log(id, role, x, y);
}
```

<!-- schemd-output -->

```text
R1 main 150 310
D1 main 150 490
VCC power 150 160
GND ground 150 690
```

El `role` de cada posición es `main`, `power` o `ground`.

<!-- /schemd-section -->

<!-- schemd-section: id=rows; title=Filas y circuitos separados -->

Dentro de una columna, los componentes se ordenan para reducir los cruces de cables. Las columnas se recorren de izquierda a derecha y a la inversa, cuatro veces de forma predeterminada. Si dos órdenes son igual de buenos, queda arriba el componente que usted declaró primero.

Los circuitos que no comparten ningún cable se apilan uno debajo de otro, en el orden del código fuente. En un circuito cuántico, las puertas de un mismo cúbit permanecen en una sola línea horizontal.

<!-- /schemd-section -->

<!-- schemd-section: id=direction; title=Componentes que giran hacia tierra -->

Una resistencia, un condensador, una inductancia o un diodo conectados directamente a tierra se giran para apuntar hacia abajo. Para que un componente mantenga su dirección, escriba `orientation` en sus opciones, por ejemplo `[orientation=right]`. Una orientación escrita en el código fuente nunca se cambia. Indique `autoOrient: false` para desactivar la regla en toda la hoja.

<!-- /schemd-section -->

<!-- schemd-section: id=kept; title=Lo que se conserva -->

Solo se escriben posiciones y dos opciones. Los comentarios, las líneas en blanco, las etiquetas, los colores y todas las demás opciones quedan como están, igual que el orden de las líneas.

| En el código fuente              | Después de la colocación                                                |
| -------------------------------- | ----------------------------------------------------------------------- |
| Sin posición, o con una relativa | `at (x, y)`                                                             |
| `at (x, y)`                      | Se sustituye                                                            |
| `orientation`                    | Se conserva, o se añade como `down` en un componente conectado a tierra |
| `label-pos`                      | Cambia si la etiqueta está tapada y existe un lado libre                |
| Definición de subcircuito        | Sin cambios                                                             |
| Instancia de subcircuito         | Conserva su propia posición                                             |

Como una instancia no se mueve, otro componente puede quedar encima de ella. Dé a la instancia una posición alejada del circuito, como `at (100, 1200)`, o escriba sus componentes uno por uno.

<!-- /schemd-section -->

<!-- schemd-section: id=crowded; title=Cuando la hoja está llena -->

Una vez colocados los componentes, el compilador dibuja la hoja como prueba. Si un componente se superpone a otro o un cable no encuentra paso, se amplían todas las separaciones y se repite el intento con 1,35, 1,75 y 2,25 veces la separación original. `relaxationStep` indica en el resultado qué intento funcionó, con `0` para el primero.

Las etiquetas van al final. Cuando una queda sobre un cable, el compilador propone un lado libre y se escribe como `label-pos`. El cambio se descarta si la hoja deja de compilar con él.

<!-- /schemd-section -->
