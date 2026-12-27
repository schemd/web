<!-- schemd-doc: id=cli; label=Command line; title=Use the schemd program; summary=Install the native schemd program, draw a file, check it in continuous integration, and write snapshots or JSON.; category=Guides; order=50 -->

The crate includes a program called `schemd`. It is one file, starts at once and needs no Node.js. The npm package has a program of the same name with other options, so check which one your terminal runs with `schemd --version`.

<!-- schemd-section: id=install; title=Install the program -->

```sh
cargo install schemd-core --version 0.3.1 --features cli --locked
```

If you use `cargo-binstall`, `cargo binstall schemd-core` downloads the finished program. The same files for Linux, macOS and Windows are attached to each [release](https://github.com/schemd/core-rs/releases), with a list of checksums.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Draw a file -->

Save this drawing as `filter.schemd`:

<!-- schemd-file: filter.schemd -->

```schemd bounds="auto" title="Low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
capacitor:C1 "100 nF" at (380, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (380, 340) #slate [label-pos=bottom]
IN.out -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho net=OUT]
C1.out -> G1.in #slate [ortho]
```

<!-- schemd-run: schemd-core -->

```sh
schemd filter.schemd -o filter.svg
schemd --palette dark filter.schemd -o filter-dark.svg
schemd --fence 'schemd title="Low-pass filter" standard="iec"' filter.schemd -o filter-iec.svg
ls *.svg
```

<!-- schemd-output -->

```text
filter-dark.svg
filter-iec.svg
filter.svg
```

The file contains only the drawing. Its title, size and standard are given with `--fence`, in the form they have on the first line of a Markdown fence.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Check a file -->

`--check` writes no drawing. It prints every error with its line and ends with status 1 if there is one. Add `--warn-overlaps` to hear about covered labels too, and about voltage and current references that cover something. These warnings do not change the status.

<!-- schemd-run: schemd-core -->

```sh
printf 'resistor:R1 "10 k" at (100, 100) #amber\nR1.out -> R2.in #amber\n' > broken.schemd
schemd --check --warn-overlaps filter.schemd && echo "filter.schemd is correct"
schemd --check broken.schemd || echo "exit status $?"
```

<!-- schemd-output -->

```text
filter.schemd is correct
error[reference/unknown-component]: unknown component 'R2'
 --> line 2:1
  |
2 | R1.out -> R2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'R1'?
exit status 1
```

In continuous integration, run it on each file. This loop checks them all and fails at the end:

```sh
status=0
for file in diagrams/*.schemd; do
  schemd --check "$file" || status=1
done
exit $status
```

<!-- /schemd-section -->

<!-- schemd-section: id=emit; title=Write something other than SVG -->

| `--emit`      | Output                                   |
| ------------- | ---------------------------------------- |
| `svg`         | The drawing. This is the default         |
| `json`        | Parts, wires, nets and positions as JSON |
| `snapshot`    | Positions and routes as text, for tests  |
| `description` | An English description of the circuit    |
| `format`      | The source in its standard form          |
| `ast`         | The syntax tree, for debugging           |

<!-- schemd-run: schemd-core -->

```sh
schemd --emit description filter.schemd
schemd --emit snapshot filter.schemd | head -n 3
```

<!-- schemd-output -->

```text
Four components joined by three nets, carrying electrical signals. It contains one port IN (Input), one resistor R1 (1 kΩ), one capacitor C1 (100 nF), and one ground G1. An unnamed net ties IN.out and R1.in. Net OUT ties R1.out and C1.in. An unnamed net ties C1.out and G1.in.
schemd-snapshot 1
bounds 416x394 at 10,36
component IN port rect=(34.000,60.000,92.000,82.000) at=(80.000,100.000) color=token:blue
```

`format` removes comments and writes relative positions as coordinates. Do not overwrite a file with it if you want to keep either of them.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Other options -->

| Option                | Meaning                                                                    |
| --------------------- | -------------------------------------------------------------------------- |
| `--mode <MODE>`       | `resvg` (the default), `static`, `embedded-css` or `full`                  |
| `--palette <PALETTE>` | `light` or `dark`                                                          |
| `--standalone`        | A plain `<svg>` without the `<figure>` around it, in the modes for the web |
| `-o`, `--output`      | Write to a file. The default is standard output                            |

The modes are explained in [SVG and printing](/docs/rust/latest/rendering). Without a file name the program reads standard input.

<!-- /schemd-section -->
