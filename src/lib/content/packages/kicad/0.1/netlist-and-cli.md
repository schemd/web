<!-- schemd-doc: id=netlist-and-cli; label=Netlist and command line; title=Write a KiCad netlist and use the program; summary=Export a drawing as a KiCad .net file, and import or export files with the schemd-kicad program.; category=Guides; order=40 -->

A KiCad netlist lists the parts of a circuit and the pins on each net. Other programs can read it to compare a drawing with a board. The crate writes this file from any schemd source, whether or not it came from KiCad.

<!-- schemd-section: id=netlist; title=Export a netlist -->

```rust
use schemd_kicad::export_kicad_netlist;

const SOURCE: &str = r#"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    print!("{}", export_kicad_netlist(SOURCE)?);
    Ok(())
}
```

<!-- schemd-output -->

```kicad
(export (version "E")
  (design
    (source "Engineering schematic")
    (tool "schemd-kicad 0.1.0")
  )
  (components
    (comp (ref "R1")
      (value "10 k")
      (libsource (lib "schemd") (part "resistor"))
    )
    (comp (ref "C1")
      (value "100 nF")
      (libsource (lib "schemd") (part "capacitor"))
    )
  )
  (nets
    (net (code "1") (name "OUT")
      (node (ref "R1") (pin "out") (pinfunction "out"))
      (node (ref "C1") (pin "in") (pinfunction "in"))
    )
  )
)
```

If you have already compiled the source, pass the document to `export_kicad_netlist_document` and avoid a second compilation.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=What the netlist does not contain -->

The pins have the port names of schemd, such as `in` and `out`, where a KiCad library has numbers. There are no footprints either. The file is therefore meant for comparison and for your own tools. A board needs both, so begin a board in KiCad.

<!-- /schemd-section -->

<!-- schemd-section: id=install; title=Install the program -->

```sh
cargo install schemd-kicad --version 0.1.0 --features cli --locked
```

It has two commands, `import` and `export-netlist`.

<!-- /schemd-section -->

<!-- schemd-section: id=commands; title=Convert files -->

<!-- schemd-file: rc.schemd -->

```schemd bounds="auto" title="RC pair"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
```

<!-- schemd-run: schemd-kicad -->

```sh
schemd-kicad export-netlist rc.schemd -o rc.net
grep -c "(node" rc.net
```

<!-- schemd-output -->

```text
2
```

For a schematic, write the source to a file and draw it with the `schemd` program from [`schemd-core`](/docs/rust/latest/cli):

```sh
schemd-kicad import board.kicad_sch --title "Main board" -o board.schemd
schemd board.schemd -o board.svg
```

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Options -->

| Option                        | Meaning                                                   |
| ----------------------------- | --------------------------------------------------------- |
| `--strict`                    | Refuse sub-sheets and symbols without a part of their own |
| `--layout <preserve or auto>` | Keep the positions, or leave them out                     |
| `--scale <NUMBER>`            | Units for each millimetre, 10 by default                  |
| `--standard <ieee or iec>`    | The symbols to use                                        |
| `--title <TITLE>`             | Replace the title of the sheet                            |
| `--no-verify`                 | Skip the comparison of the connections                    |
| `-o`, `--output`              | Write to a file. The default is standard output           |

All of them except `-o` belong to `import`. The program reads standard input when no file is named.

<!-- /schemd-section -->

<!-- schemd-section: id=scripts; title=Keep a drawing up to date -->

Warnings go to standard error. The exit status is 1 if the conversion failed. In a continuous integration job, import the schematic again and compare the result with the committed file:

```sh
schemd-kicad import board.kicad_sch -o /tmp/board.schemd
diff board.schemd /tmp/board.schemd
```

`diff` ends with an error when the schematic has changed and its drawing has not.

<!-- /schemd-section -->
