<!-- schemd-doc: id=getting-started; label=Primera conversión; title=Convierta un dibujo CircuiTikZ; summary=Instale @schemd/circuitikz, convierta un entorno circuitikz en código fuente schemd y compílelo a SVG sin una instalación de TeX.; category=Guías; order=10 -->

`@schemd/circuitikz` lee un dibujo escrito para el paquete de LaTeX CircuiTikZ y devuelve código fuente schemd del mismo circuito. No interviene ninguna instalación de TeX. Antes de devolver el resultado, el conversor lo compila y compara sus conexiones con las del TeX.

<!-- schemd-section: id=install; title=Instale el paquete -->

La versión 0.4.0 necesita `@schemd/core` desde la 1.9.0 hasta la 2.0.0, esta última excluida. Funciona en Node.js 24 o posterior, en navegadores y en web workers.

```sh
npm install @schemd/circuitikz @schemd/core
```

Si desea probarlo antes, abra un archivo `.tex` en la [página del paquete](/packages/circuitikz).

<!-- /schemd-section -->

<!-- schemd-section: id=convert; title=Convierta y compile -->

Guarde el dibujo como `filter.tex`. El archivo contiene un entorno `circuitikz` y nada más.

<!-- schemd-file: filter.tex -->

```tex
\begin{circuitikz}
  \draw (0,3) to[battery1, l_=$5\,V$] (0,0) node[ground] {};
  \draw (0,3) to[R=$R_1$] (3,3)
              to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}
```

Guarde después este programa a su lado como `convert.mts` y ejecute `node convert.mts`.

```ts
import { convertCircuitikz } from '@schemd/circuitikz';
import { compileSchematic } from '@schemd/core';
import { readFileSync, writeFileSync } from 'node:fs';

const result = convertCircuitikz(readFileSync('filter.tex', 'utf8'), { title: 'RC filter' });
for (const { line, column, severity, message } of result.diagnostics)
	console.error(`filter.tex:${line}:${column} ${severity}: ${message}`);
if (!result.ok || !result.source || !result.fence) process.exit(1);

writeFileSync('filter.svg', compileSchematic(result.source, result.fence).svg);
process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="RC filter"
source:B1 "5 V" at (80, 230) #blue [type=battery orientation=up label-pos=left]
ground:G1 at (80, 506) #slate [style=earth label-pos=right]
resistor:R1 "R_1" at (230, 80) #amber
capacitor:C1 "C_1" at (380, 230) #cyan [orientation=down label-pos=left]
junction:J1 at (80, 380) #slate

B1.positive -> R1.in #blue [ortho]
B1.negative -> J1.node #blue [ortho]
J1.node -> G1.in #slate [ortho]
R1.out -> C1.in #amber [ortho]
C1.out -> J1.node #cyan [ortho]
```

Una unidad de TikZ equivale a 100 unidades de schemd, y el eje vertical se invierte porque SVG cuenta hacia abajo. El punto donde se encuentran la batería, el condensador y la tierra se ha convertido en una unión. Las esquinas no se conservan, ya que el compilador vuelve a trazar los cables.

<!-- /schemd-section -->

<!-- schemd-section: id=paper; title=Extraiga un dibujo de un artículo -->

La entrada debe ser un solo entorno, desde `\begin{circuitikz}` hasta `\end{circuitikz}`. Se permiten espacios y comentarios `%` a su alrededor, pero un documento completo se rechaza. El programa siguiente extrae todos los entornos de un archivo más largo.

<!-- schemd-file: paper.tex -->

```tex
\documentclass{article}
\usepackage{circuitikz}
\begin{document}
Two circuits follow.
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) to[C=$C_1$] (6,0);
\end{circuitikz}
\begin{circuitikz}[european resistors]
  \draw (0,0) to[R=$R_2$] (3,0) to[vR] (6,0);
\end{circuitikz}
\end{document}
```

```ts
import { convertCircuitikz } from '@schemd/circuitikz';
import { readFileSync } from 'node:fs';

const paper = readFileSync('paper.tex', 'utf8');
for (const match of paper.matchAll(/\\begin\{circuitikz\}[\s\S]*?\\end\{circuitikz\}/g)) {
	const before = paper.slice(0, match.index).split('\n').length - 1;
	const { ok, diagnostics } = convertCircuitikz(match[0]);
	console.log(`line ${before + 1}: ${ok ? 'converted' : 'refused'}`);
	for (const { line, message } of diagnostics) console.log(`  line ${before + line}: ${message}`);
}
```

<!-- schemd-output -->

```text
line 5: converted
line 8: refused
  line 9: Expected one supported component kind in to[...]; correct the statement before converting it.
  line 9: Option vR is not supported; use the documented CircuiTikZ subset instead.
```

Las macros definidas en el preámbulo no se expanden. Sustitúyalas en el dibujo antes de la conversión.

<!-- /schemd-section -->

<!-- schemd-section: id=refused; title=Cuando se rechaza un dibujo -->

Nada se descarta en silencio. Si el conversor encuentra una construcción que no conoce, `ok` es false y no hay código fuente, solo la línea y la columna de cada problema. Los detalles de estilo, como un color, son la excepción: producen un aviso y la conversión continúa.

[Sintaxis admitida](/docs/circuitikz/latest/supported-syntax) enumera lo que se puede convertir. [Opciones](/docs/circuitikz/latest/options) trata las etiquetas y la polaridad, y [Comprobar una conversión](/docs/circuitikz/latest/checking) explica los mensajes.

<!-- /schemd-section -->
