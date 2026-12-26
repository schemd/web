<!-- schemd-doc: id=options; label=Etiquetas y opciones; title=Etiquetas, polaridad y opciones; summary=Decida dónde van las etiquetas y cuáles se muestran, qué extremo de una fuente es positivo y si los avisos de estilo detienen una conversión.; category=Guías; order=30 -->

Algunas decisiones corresponden al TeX y otras a la llamada a `convertCircuitikz`. Lo que el dibujo significa, como el lado de una etiqueta o la dirección de una batería, se escribe en el TeX, mientras que las opciones de la llamada fijan el rigor de la conversión y lo que muestra la hoja terminada.

<!-- schemd-section: id=options; title=Opciones de la llamada -->

| Opción            | Valor predeterminado           | Significado                                                        |
| ----------------- | ------------------------------ | ------------------------------------------------------------------ |
| `title`           | `Converted CircuiTikZ circuit` | Nombre accesible del dibujo, de hasta 120 caracteres               |
| `labels`          | `both`                         | Muestra ambos (`both`), solo `value`, solo `id` o ninguno (`none`) |
| `strict`          | `false`                        | Trata todos los avisos como errores                                |
| `maxSourceLength` | `100000`                       | Entrada más larga, hasta `1000000` caracteres                      |

Una opción desconocida o un valor incorrecto lanza un `TypeError`. Es un error del programa y no tiene relación con el dibujo, por lo que no aparece entre los diagnósticos.

CircuiTikZ solo muestra la etiqueta de un componente, mientras que schemd muestra también su ID. Use `labels: 'value'` para obtener una hoja más parecida al original:

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, fence } = convertCircuitikz(
	String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) to[C, l_=$C_1$] (3,-3);
\end{circuitikz}`,
	{ title: 'Labels only', labels: 'value' }
);
console.log(fence);
console.log(source);
```

<!-- schemd-output -->

```text
{ bounds: 'auto', title: 'Labels only', labels: 'value' }
resistor:R1 "R_1" at (230, 80) #amber
capacitor:C1 "C_1" at (380, 230) #cyan [orientation=down label-pos=left]

R1.out -> C1.in #amber [ortho]

```

<!-- /schemd-section -->

<!-- schemd-section: id=label-sides; title=El lado de una etiqueta -->

`R=text` y `l=text` dejan el lado a criterio del compilador. Las demás claves lo fijan, visto en el sentido en que se traza el segmento:

| Clave              | Lado del trazado | Trazado hacia la derecha | Trazado hacia abajo |
| ------------------ | ---------------- | ------------------------ | ------------------- |
| `l^=`, `a^=`       | Izquierda        | Arriba                   | Derecha             |
| `l_=`, `a=`, `a_=` | Derecha          | Abajo                    | Izquierda           |

El lado se escribe en el código fuente como `label-pos`. Ni `invert` ni la dirección de la tensión lo cambian.

<!-- /schemd-section -->

<!-- schemd-section: id=polarity; title=Qué extremo es positivo -->

Una batería o una fuente de tensión tiene el extremo positivo donde empieza el segmento, salvo que `voltage dir` lo invierta en el entorno, igual que en CircuiTikZ:

| `voltage dir` | Batería, positivo en | `V` y `sV`, positivo en |
| ------------- | -------------------- | ----------------------- |
| Sin definir   | Inicio               | Inicio                  |
| `old`         | Inicio               | Fin                     |
| `noold`       | Inicio               | Inicio                  |
| `RP`          | Fin                  | Fin                     |
| `EF`          | Fin                  | Inicio                  |

Las fuentes de corriente siempre van del inicio al fin. Para invertir un solo componente, añada `invert`:

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

for (const [environment, keys] of [
	['', 'battery1'],
	['[voltage dir=RP]', 'battery1'],
	['', 'battery1, invert']
]) {
	const { source } = convertCircuitikz(`\\begin{circuitikz}${environment}
\\draw (0,0) to[${keys}] (3,0) to[R] (6,0);
\\end{circuitikz}`);
	console.log(source?.split('\n').at(-2));
}
```

<!-- schemd-output -->

```text
B1.negative -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
```

Una fuente con `V=$E$` o `I=$J$` no se puede invertir, porque CircuiTikZ mantiene hacia delante la flecha de ese texto. Escriba `to[V, invert, l=$E$]`, que tiene una etiqueta simple.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Símbolos europeos y americanos -->

`[european resistors]` en el entorno dibuja `R` como un rectángulo, y `[american resistors]` como un zigzag. La pareja para las inductancias funciona igual. Si aparecen las dos, cuenta la última. El componente convertido lleva `[standard=iec]`, así que una hoja mixta conserva su mezcla.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Avisos y modo estricto -->

Los colores, los grosores de línea, `dashed`, `mirror` y los puntos de `*-*` no tienen equivalente en la hoja convertida. Se ignoran con un aviso, y `ok` sigue siendo true. Con `strict: true` cada uno de ellos es un error y no hay código fuente.

El modo estricto conviene en una prueba que deba demostrar que no se ha perdido nada. En los demás casos, muestre los avisos y revise el dibujo.

<!-- /schemd-section -->
