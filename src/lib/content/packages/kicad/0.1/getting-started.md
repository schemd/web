<!-- schemd-doc: id=getting-started; label=First import; title=Turn a KiCad schematic into schemd; summary=Add the schemd-kicad crate, import a .kicad_sch file, draw it as SVG and write a KiCad netlist.; category=Guides; order=10 -->

The `schemd-kicad` crate reads a schematic saved by KiCad 6, 7, 8 or 9 and returns schemd source for it. The result can stand in a README or a manual, where its text can be reviewed like any other change. KiCad itself is not needed.

<!-- schemd-section: id=install; title=Add the crates -->

Rust 1.85 or later is required. `schemd-core` compiles the source that the importer returns.

```sh
cargo add schemd-kicad@0.1.0 schemd-core@0.2.1
```

<!-- /schemd-section -->

<!-- schemd-section: id=import; title=Import and draw a schematic -->

This program reads a small schematic with a resistor and an LED. KiCad writes the same format, with more detail for each symbol. In your own program, read the file with `std::fs::read_to_string("board.kicad_sch")`.

<!-- schemd-file: led.kicad_sch -->

```kicad
(kicad_sch (version 20231120) (generator "eeschema")
  (title_block (title "LED indicator"))
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:LED" (symbol "LED_1_1"
      (pin passive line (at -3.81 0 0) (length 2.54) (name "K") (number "1"))
      (pin passive line (at 3.81 0 180) (length 2.54) (name "A") (number "2"))))
    (symbol "power:+5V" (power) (symbol "+5V_1_1"
      (pin power_in line (at 0 0 90) (length 0) (name "+5V") (number "1"))))
    (symbol "power:GND" (power) (symbol "GND_1_1"
      (pin power_in line (at 0 0 270) (length 0) (name "GND") (number "1")))))
  (symbol (lib_id "power:+5V") (at 100 40 0) (unit 1)
    (property "Reference" "#PWR01") (property "Value" "+5V"))
  (symbol (lib_id "Device:R") (at 100 55 0) (unit 1)
    (property "Reference" "R1") (property "Value" "330"))
  (symbol (lib_id "Device:LED") (at 100 75 90) (unit 1)
    (property "Reference" "D1") (property "Value" "Green"))
  (symbol (lib_id "power:GND") (at 100 90 0) (unit 1)
    (property "Reference" "#PWR02") (property "Value" "GND"))
  (wire (pts (xy 100 40) (xy 100 51.19)))
  (wire (pts (xy 100 58.81) (xy 100 71.19)))
  (wire (pts (xy 100 78.81) (xy 100 90))))
```

```rust
use schemd_core::{Compiler, Palette};
use schemd_kicad::{ImportOptions, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("led.kicad_sch")?;
    let board = import_kicad_sch(&sheet, &ImportOptions::default())?;
    for warning in &board.warnings {
        eprintln!("{warning}");
    }

    let mut compiler = Compiler::default();
    let document = compiler.compile(&board.dsl)?;
    std::fs::write("led.svg", document.to_resvg_svg(Palette::Light)?)?;
    print!("{}", board.dsl);
    Ok(())
}
```

<!-- schemd-output -->

```text
resistor:R1 "330" at (120, 120) #amber [orientation=down]
diode:D1 "Green" at (120, 320) #blue [orientation=down type=led]
power:p5V "+5V" at (120, 30) #blue [type=positive]
ground:GND at (120, 480) #slate

p5V.in -> R1.in #blue [ortho net=p5V]
D1.anode -> R1.out #amber [ortho]
GND.in -> D1.cathode #slate [ortho]
```

References such as `R1` are the IDs of the parts, and values are their labels. The supply and ground symbols of KiCad have become `power` and `ground` parts. An ID cannot contain a plus sign, so `+5V` is written as `p5V` there and keeps its name in the label.

<!-- /schemd-section -->

<!-- schemd-section: id=checked; title=What has been checked -->

Before it returns, the importer compiles the source and compares its nets with those of the schematic. If they differ, you get an error and no source. `verified` is true when this comparison was made.

The symbols are schemd's own and look different from KiCad's. Text, graphic lines and the page frame are not imported.

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Next steps -->

- [What is read](/docs/kicad/latest/import) lists the symbols that are known and what happens to others.
- [Arrangement](/docs/kicad/latest/arrangement) is about positions and spacing.
- [Netlist and command line](/docs/kicad/latest/netlist-and-cli) covers the `.net` file and the program for scripts.

There is no export to `.kicad_sch`. Keep the KiCad project as the original, and import it again when it changes.

<!-- /schemd-section -->
