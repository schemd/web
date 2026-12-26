<!-- schemd-doc: id=getting-started; label=First conversion; title=Convert a CircuiTikZ drawing; summary=Install @schemd/circuitikz, convert one circuitikz environment to schemd source and compile it to SVG without a TeX installation.; category=Guides; order=10 -->

`@schemd/circuitikz` reads a drawing written for the LaTeX package CircuiTikZ and returns schemd source for the same circuit. No TeX installation is involved. Before it returns, the converter compiles its own output and compares the connections with those in the TeX.

<!-- schemd-section: id=install; title=Install the package -->

Version 0.4.0 needs `@schemd/core` from 1.9.0 up to, but excluding, 2.0.0. It runs in Node.js 24 or later, in browsers and in web workers.

```sh
npm install @schemd/circuitikz @schemd/core
```

To try it first, open a `.tex` file on the [package page](/packages/circuitikz).

<!-- /schemd-section -->

<!-- schemd-section: id=convert; title=Convert and compile -->

Save the drawing as `filter.tex`. The file has one `circuitikz` environment and nothing else.

<!-- schemd-file: filter.tex -->

```tex
\begin{circuitikz}
  \draw (0,3) to[battery1, l_=$5\,V$] (0,0) node[ground] {};
  \draw (0,3) to[R=$R_1$] (3,3)
              to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}
```

Then save this program beside it as `convert.mts` and run `node convert.mts`.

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

One unit in TikZ becomes 100 units in schemd, and the vertical axis is reversed because SVG counts downwards. The point where the battery, the capacitor and the ground meet has become a junction. Corners are not kept, since the compiler routes the wires again.

<!-- /schemd-section -->

<!-- schemd-section: id=paper; title=Take a drawing from a paper -->

The input must be one environment, from `\begin{circuitikz}` to `\end{circuitikz}`. Space and `%` comments around it are allowed, but a whole document is refused. The program below takes each environment out of a longer file.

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

Macros that the preamble defines are not expanded. Replace them in the drawing before the conversion.

<!-- /schemd-section -->

<!-- schemd-section: id=refused; title=When a drawing is refused -->

Nothing is dropped in silence. If the converter meets a construct it does not know, `ok` is false and there is no source at all, only the line and column of each problem. Details of style, such as a colour, are the exception. They give a warning and the conversion continues.

[Supported syntax](/docs/circuitikz/latest/supported-syntax) lists what can be converted. [Options](/docs/circuitikz/latest/options) covers labels and polarity, and [Checking a conversion](/docs/circuitikz/latest/checking) covers the messages.

<!-- /schemd-section -->
