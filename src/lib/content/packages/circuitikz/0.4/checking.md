<!-- schemd-doc: id=checking; label=Checking a conversion; title=Check a converted circuit; summary=How the converter compares connections before it returns, what each diagnostic code means, how lines map back to the TeX, and the limits on input.; category=Guides; order=40 -->

A drawing that looks right can still have a wrong connection. The converter therefore compares nets, which are the groups of terminals joined by wires, and reports success only when both sides have the same ones.

<!-- schemd-section: id=connectivity; title=The connectivity check -->

First, the nets are read from the coordinates in the TeX. The generated source is then compiled, and its nets are taken from the compiler's netlist. If they differ, the result is an `internal` error, which always means a fault in the converter. Please report it with the drawing.

You can make the same comparison after your own changes. `connectivityOf` gives the nets of a sheet in a fixed order, and `connectivityDifference` describes the first difference or returns `undefined`.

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

Junctions do not appear, because a net that passes through one is a single net. A terminal with no wire is a net of its own.

<!-- /schemd-section -->

<!-- schemd-section: id=scope; title=What the check does not cover -->

It compares connections and nothing else. Values are copied as text and are not read, so `$R_1$` stays a name. Neither is the appearance checked: a symbol may differ from the one LaTeX prints. View the drawing before you publish it.

<!-- /schemd-section -->

<!-- schemd-section: id=codes; title=Diagnostic codes -->

Each diagnostic has `code`, `severity`, `message`, `line`, `column` and `endColumn`. Lines and columns count from 1.

| Code          | Meaning                                                                           |
| ------------- | --------------------------------------------------------------------------------- |
| `syntax`      | The TeX is incomplete or malformed, or a number has more than two decimals        |
| `unsupported` | Valid CircuiTikZ that is not converted, or, as a warning, a style that is ignored |
| `geometry`    | A diagonal or short part, overlapping wires, or parts too close together          |
| `reference`   | A named coordinate that is missing or defined twice                               |
| `limit`       | The input is larger than a limit below                                            |
| `internal`    | A fault in the converter                                                          |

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

The converter works in stages and stops after the one that found a problem. Line 2 is wrong as well, because its resistor is diagonal, but that `geometry` error appears only when line 3 has been corrected.

<!-- /schemd-section -->

<!-- schemd-section: id=source-map; title=From a line back to the TeX -->

`sourceMap` has one entry for every line of the source that is not blank. An editor can use it to mark the TeX that belongs to a part, or to move a compiler message to the original file.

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

<!-- schemd-section: id=limits; title=Limits -->

| Input                | Limit                                      |
| -------------------- | ------------------------------------------ |
| Characters           | 100,000, or the value of `maxSourceLength` |
| Statements           | 1,024                                      |
| Elements in one path | 4,096                                      |
| Parts, with grounds  | 512                                        |
| Junctions            | 512                                        |
| Depth of braces      | 32                                         |

The converter sends nothing over a network and does not read files, so it can run on text that must stay private.

<!-- /schemd-section -->
