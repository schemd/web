<!-- schemd-doc: id=checking; label=Comprobar una conversión; title=Compruebe un circuito convertido; summary=Cómo compara el conversor las conexiones antes de devolver el resultado, qué significa cada código de diagnóstico, cómo se relacionan las líneas con el TeX y los límites de la entrada.; category=Guías; order=40 -->

Un dibujo que parece correcto puede tener aun así una conexión errónea. Por eso el conversor compara redes, es decir, grupos de terminales unidos por cables, y solo comunica éxito cuando ambos lados tienen las mismas.

<!-- schemd-section: id=connectivity; title=La comprobación de las conexiones -->

Primero se leen las redes a partir de las coordenadas del TeX. Después se compila el código fuente generado y se toman sus redes de la netlist del compilador. Si difieren, el resultado es un error `internal`, que siempre indica un fallo del conversor. En ese caso, comuníquelo junto con el dibujo.

Puede hacer la misma comparación después de sus propios cambios. `connectivityOf` da las redes de una hoja en un orden fijo, y `connectivityDifference` describe la primera diferencia o devuelve `undefined`.

```ts
import { connectivityDifference, connectivityOf, convertCircuitikz } from '@schemd/circuitikz';
import { buildNetlist, parseSchematic } from '@schemd/core';

const { source, fence } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,3) to[battery1] (0,0);
  \draw (0,3) to[R=$R_1$] (3,3) to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}`);
if (!source || !fence) throw new Error('The drawing did not convert.');

const nets = (text: string) => connectivityOf(buildNetlist(parseSchematic(text, fence)));
const original = nets(source);
console.log(original);

const edited = source.replace('C1.out -> B1.negative', 'C1.out -> B1.positive');
console.log(connectivityDifference(original, nets(edited)));
```

<!-- schemd-output -->

```text
[
  [ 'B1.negative', 'C1.out' ],
  [ 'B1.positive', 'R1.in' ],
  [ 'C1.in', 'R1.out' ]
]
B1.negative should be on the net {B1.negative, C1.out}, but is on {B1.negative}.
```

Las uniones no aparecen, porque una red que pasa por una unión es una sola red. Un terminal sin cable forma una red propia.

<!-- /schemd-section -->

<!-- schemd-section: id=scope; title=Lo que no abarca la comprobación -->

Solo compara conexiones. Los valores se copian como texto y no se interpretan, de modo que `$R_1$` sigue siendo un nombre. Tampoco se comprueba el aspecto: un símbolo puede diferir del que imprime LaTeX. Mire el dibujo antes de publicarlo.

<!-- /schemd-section -->

<!-- schemd-section: id=codes; title=Códigos de diagnóstico -->

Cada diagnóstico tiene `code`, `severity`, `message`, `line`, `column` y `endColumn`. Las líneas y columnas se cuentan desde 1.

| Código        | Significado                                                                                     |
| ------------- | ----------------------------------------------------------------------------------------------- |
| `syntax`      | El TeX está incompleto o mal formado, o un número tiene más de dos decimales                    |
| `unsupported` | CircuiTikZ válido que no se convierte o, como aviso, un estilo que se ignora                    |
| `geometry`    | Un componente en diagonal o demasiado corto, cables superpuestos o componentes demasiado juntos |
| `reference`   | Una coordenada con nombre que falta o está definida dos veces                                   |
| `limit`       | La entrada supera uno de los límites indicados más abajo                                        |
| `internal`    | Un fallo del conversor                                                                          |

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { ok, diagnostics } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R] (3,2);
  \draw (3,0) to[C, v=$v_C$] (6,0);
\end{circuitikz}`);
console.log(ok);
for (const { code, line, column, message } of diagnostics)
	console.log(`${line}:${column} ${code}: ${message}`);
```

<!-- schemd-output -->

```text
false
3:21 unsupported: Option v is not supported; use the documented CircuiTikZ subset instead.
```

El conversor trabaja por etapas y se detiene después de la que encontró un problema. La línea 2 también es incorrecta, porque su resistencia está en diagonal, pero ese error `geometry` solo aparece cuando se ha corregido la línea 3.

<!-- /schemd-section -->

<!-- schemd-section: id=source-map; title=De una línea al TeX -->

`sourceMap` tiene una entrada por cada línea del código fuente que no está en blanco. Un editor puede usarla para marcar el TeX que corresponde a un componente o para trasladar un mensaje del compilador al archivo original.

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, sourceMap } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0)
              to[C=$C_1$] (6,0);
\end{circuitikz}`);
const lines = source?.split('\n') ?? [];
for (const { schemdLine, line, column } of sourceMap)
	console.log(`${line}:${column}`, lines[schemdLine - 1]);
```

<!-- schemd-output -->

```text
2:15 resistor:R1 "R_1" at (230, 80) #amber
3:15 capacitor:C1 "C_1" at (530, 80) #cyan
3:15 R1.out -> C1.in #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Límites -->

| Entrada                        | Límite                                   |
| ------------------------------ | ---------------------------------------- |
| Caracteres                     | 100 000, o el valor de `maxSourceLength` |
| Instrucciones                  | 1024                                     |
| Elementos de un trazado        | 4096                                     |
| Componentes, tierras incluidas | 512                                      |
| Uniones                        | 512                                      |
| Profundidad de las llaves      | 32                                       |

El conversor no envía nada por la red ni lee archivos, así que puede usarlo con textos que deban seguir siendo privados.

<!-- /schemd-section -->
