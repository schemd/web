<!-- schemd-doc: id=supported-syntax; label=Supported syntax; title=CircuiTikZ syntax that converts; summary=The parts, coordinates, path operations and labels that version 0.4 converts, with what is refused and what to write in its place.; category=Guides; order=20 -->

The converter knows a fixed part of CircuiTikZ and refuses the rest. This page lists that part. For every name in CircuiTikZ 1.8.7, with its status, see the [support matrix](https://github.com/schemd/circuitikz#support-matrix) in the repository.

<!-- schemd-section: id=statements; title=Statements -->

Two statements are read inside the environment:

- `\draw[options] path;`
- `\coordinate (name) at (x,y);`

A `\node` statement is refused, and so are loops and other TikZ commands. Every statement ends with a semicolon.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Parts -->

Parts are written in `to[...]`. The terminals are given from the start of the segment to its end.

| CircuiTikZ                                                      | schemd                        | Start → end             |
| --------------------------------------------------------------- | ----------------------------- | ----------------------- |
| `R`, `resistor`, `american resistor`                            | `resistor`                    | `in` → `out`            |
| `european resistor`                                             | `resistor [standard=iec]`     | `in` → `out`            |
| `C`, `capacitor`                                                | `capacitor`                   | `in` → `out`            |
| `L`, `inductor`, `american inductor`, `cute inductor`           | `inductor`                    | `in` → `out`            |
| `european inductor`                                             | `inductor [standard=iec]`     | `in` → `out`            |
| `battery`, `battery1`, `battery2`                               | `source [type=battery]`       | `positive` → `negative` |
| `V`, `vsource`, `voltage source`, `european voltage source`     | `source [type=voltage-dc]`    | `positive` → `negative` |
| `sV`, `vsourcesin`, `sinusoidal voltage source`                 | `source [type=voltage-ac]`    | `positive` → `negative` |
| `I`, `isource`, `current source`, `european current source`     | `source [type=current-dc]`    | `positive` → `negative` |
| `sI`, `isourcesin`, `sinusoidal current source`                 | `source [type=current-ac]`    | `positive` → `negative` |
| `D`, `diode`, `empty diode`, `full diode`                       | `diode`                       | `anode` → `cathode`     |
| `zD`                                                            | `diode [type=zener]`          | `anode` → `cathode`     |
| `leD`                                                           | `diode [type=led]`            | `anode` → `cathode`     |
| `nos`, `normal open switch`, `ospst`, `cspst`, `switch`, `spst` | `switch [type=spst]`          | `in` → `out`            |
| `ncs`, `normal closed switch`                                   | `switch [type=spst-closed]`   | `in` → `out`            |
| `push button`, `nopb`, `normally open push button`              | `switch [type=pushbutton]`    | `in` → `out`            |
| `ncpb`, `normally closed push button`                           | `switch [type=pushbutton-nc]` | `in` → `out`            |
| `lamp`, `bulb`                                                  | `load [type=lamp]`            | `in` → `out`            |
| `fuse`                                                          | `protection [type=fuse]`      | `in` → `out`            |
| `ammeter`, or `rmeter` with `t=A`                               | `meter [type=ammeter]`        | `in` → `out`            |
| `voltmeter`, or `rmeter` with `t=V`                             | `meter [type=voltmeter]`      | `in` → `out`            |

`short` is a plain wire. `open` draws nothing and leaves the two sides unconnected. Grounds are nodes, written directly after a point: `node[ground] {}`, `node[sground] {}` or `node[cground] {}`.

Some symbols look different from those of CircuiTikZ although the connections are the same. The European voltage source, for example, is drawn as a circle with plus and minus signs.

<!-- /schemd-section -->

<!-- schemd-section: id=paths; title=Coordinates and paths -->

| Written as              | Meaning                                                   |
| ----------------------- | --------------------------------------------------------- |
| `(3,2)`, `(3cm,2cm)`    | A point, with at most two decimal places                  |
| `+(1,0)`, `++(1,0)`     | Relative to the last point, without and with moving it    |
| `(a)`, `coordinate (a)` | A named point, and its definition within a path           |
| `cycle`                 | Back to the start of the path, after a wire               |
| `--`                    | A straight wire                                           |
| `\|-`, `-\|`            | A wire with one corner, vertical or horizontal part first |

A part must lie on a horizontal or vertical segment at least 0.84 units long, because the symbol has a fixed size. Wires that overlap are refused. So is a wire that ends in the middle of another one, as TikZ draws the two touching without joining them. Divide the longer wire at that point:

```tex
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) -- (4,0) -- (6,0) to[R=$R_2$] (9,0);
  \draw (4,0) to[C=$C_1$] (4,-3) node[ground] {};
\end{circuitikz}
```

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Text in labels -->

Outside math mode, a label can have letters and digits of any language, spaces, and the marks `. , - + / ( ) : '`. Symbols such as `°`, `±` and `≤` are accepted as well.

Math is written between dollar signs or in `\ensuremath{...}`. Subscripts and superscripts work, together with the Greek letters and the other commands that the compiler knows. `\mathrm` is removed, since schemd draws upright letters. A subscript outside math, as in `R=R_1`, is refused just as LaTeX refuses it.

<!-- /schemd-section -->

<!-- schemd-section: id=not-supported; title=What is refused -->

These are the common cases, with a change that lets the drawing convert:

| Construct                                        | What to do                                       |
| ------------------------------------------------ | ------------------------------------------------ |
| Transistors, operational amplifiers, logic gates | Add them by hand to the schemd source            |
| Controlled, American and noise sources           | Use `V` or `I` where the meaning allows it       |
| `v=` and `i=` arrows beside a part               | Remove them, or put the text in the label        |
| `[european]` on the environment                  | Write `[european resistors, european inductors]` |
| `n=` or `name=` on a part                        | Remove it                                        |
| More than two decimal places                     | Round the coordinate                             |
| A wire with a free end                           | End it at a part, or remove it                   |

The refusal itself names the construct and its position. If a name you need is missing, open an issue in the [repository](https://github.com/schemd/circuitikz/issues).

<!-- /schemd-section -->
