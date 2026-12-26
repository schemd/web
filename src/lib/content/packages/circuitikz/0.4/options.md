<!-- schemd-doc: id=options; label=Labels and options; title=Labels, polarity and options; summary=Control where labels go and which are shown, which end of a source is positive, and whether style warnings stop a conversion.; category=Guides; order=30 -->

Some choices belong in the TeX and others in the call to `convertCircuitikz`. What the drawing means, such as the side of a label or the direction of a battery, is written in the TeX, while the options of the call set how strict the conversion is and what the finished sheet shows.

<!-- schemd-section: id=options; title=Options of the call -->

| Option            | Default                        | Meaning                                                 |
| ----------------- | ------------------------------ | ------------------------------------------------------- |
| `title`           | `Converted CircuiTikZ circuit` | Accessible name of the drawing, up to 120 characters    |
| `labels`          | `both`                         | Show `both`, only the `value`, only the `id`, or `none` |
| `strict`          | `false`                        | Treat every warning as an error                         |
| `maxSourceLength` | `100000`                       | Longest input, up to `1000000` characters               |

An unknown option or a wrong value throws a `TypeError`. It is a mistake in the program and has nothing to do with the drawing, so you will not see it among the diagnostics.

CircuiTikZ shows only the label of a part, while schemd shows its ID too. Use `labels: 'value'` for a sheet that looks closer to the original:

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

<!-- schemd-section: id=label-sides; title=The side of a label -->

`R=text` and `l=text` leave the side to the compiler. The other keys fix it, seen in the direction the segment is drawn:

| Key                | Side of the path | Drawn to the right | Drawn downwards |
| ------------------ | ---------------- | ------------------ | --------------- |
| `l^=`, `a^=`       | Left             | Above              | Right           |
| `l_=`, `a=`, `a_=` | Right            | Below              | Left            |

The side is written to the source as `label-pos`. Neither `invert` nor the voltage direction changes it.

<!-- /schemd-section -->

<!-- schemd-section: id=polarity; title=Which end is positive -->

A battery or voltage source has its positive end where the segment starts, unless `voltage dir` on the environment reverses it, as in CircuiTikZ:

| `voltage dir` | Battery, positive at | `V` and `sV`, positive at |
| ------------- | -------------------- | ------------------------- |
| Not set       | Start                | Start                     |
| `old`         | Start                | End                       |
| `noold`       | Start                | Start                     |
| `RP`          | End                  | End                       |
| `EF`          | End                  | Start                     |

Current sources always run from the start to the end. To reverse a single part, add `invert`:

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

A source with `V=$E$` or `I=$J$` cannot be inverted, because CircuiTikZ keeps the arrow of that text pointing forward. Write `to[V, invert, l=$E$]`, which has a plain label.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=European and American symbols -->

`[european resistors]` on the environment draws `R` as a rectangle, and `[american resistors]` as a zigzag. The pair for inductors works in the same way. When both are present, the last one counts. The converted part carries `[standard=iec]`, so a mixed sheet keeps its mixture.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Warnings and strict mode -->

Colours, line widths, `dashed`, `mirror` and the dots of `*-*` have no equal in the converted sheet. They are ignored with a warning, and `ok` stays true. With `strict: true` each of them is an error and there is no source.

Strict mode suits a test that must show that nothing was lost. Otherwise, print the warnings and check the drawing.

<!-- /schemd-section -->
