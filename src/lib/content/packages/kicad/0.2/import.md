<!-- schemd-doc: id=import; label=What is read; title=What the KiCad importer reads; summary=The files, wires, labels and symbols that import_kicad_sch understands, the part each symbol becomes, and what strict mode refuses.; category=Guides; order=20 -->

A `.kicad_sch` file contains the drawing of each symbol, so the importer needs no KiCad library. It takes the pins from there, applies the rotation and mirroring of the symbol, and then follows the wires from pin to pin in order to learn which pins are connected.

<!-- schemd-section: id=connections; title=Connections -->

Two pins are on the same net when they are joined by:

- A wire, even when it ends in the middle of another.
- A junction dot where wires cross. Wires that cross with no dot stay separate.
- Labels with the same name. Local, global and hierarchical labels are treated alike.
- Power symbols with the same value.

Ground symbols are joined even if their names differ. `GND`, `GNDA`, `GNDD`, `GNDPWR`, `Earth` and `0V` all become one ground, so a board that keeps its analogue and digital grounds apart loses that distinction in the drawing. No warning is given.

Buses and their entries are not read.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Which part a symbol becomes -->

The name of the library symbol decides, together with its number of pins.

| KiCad symbol                                                                 | schemd part                                           |
| ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| `Device:R`, `R_…`, `Thermistor…`, `Varistor…`                                | `resistor`                                            |
| `Device:C`, `C_…`, `CP…`                                                     | `capacitor`, polarized where the symbol is            |
| `Device:L`, `L_…`                                                            | `inductor`                                            |
| Any `Transformer…` with four pins                                            | `transformer`                                         |
| `Device:D`, `D_…`, `LED…`, and the `Diode` library                           | `diode`, with Schottky, Zener, LED and photodiode     |
| `Device:Q_…`, `Transistor_BJT`, `Transistor_FET`, with three pins            | `transistor`                                          |
| `Device:Battery…`, and `VDC`, `VSIN`, `VPULSE`, `IDC`, `ISIN` for simulation | `source`                                              |
| `Amplifier_Operational`, `Comparator`, with three or five pins               | `amplifier`                                           |
| `Switch` with two pins                                                       | `switch`                                              |
| `Device:Fuse`, `Crystal`, `Resonator`, `Lamp`, `Speaker`, `Buzzer`, `Motor`  | `protection`, `resonator` or `load`                   |
| `power:…`                                                                    | `ground` or `power`                                   |
| Everything else                                                              | `ic`, with the pins on the sides where KiCad has them |

A transistor whose name does not give its type is taken as NPN, or as N-channel in the FET library. Check this for parts such as `BC557`, and add `type=pnp` to the source where it is needed.

<!-- /schemd-section -->

<!-- schemd-section: id=chips; title=Chips and connectors -->

A microcontroller or connector becomes an `ic`. Its ports have the names of the pins, or their numbers where a pin has no name. Characters that schemd does not allow in a port are replaced, and a repeated name such as a second `GND` receives a number.

A dual operational amplifier is drawn in KiCad as several units, each a symbol of its own. A unit with two inputs and an output becomes an `amplifier`. The unit that holds only the supply pins becomes an `ic`.

<!-- /schemd-section -->

<!-- schemd-section: id=reports; title=Warnings, errors and strict mode -->

| Code                | When                                                    | With `strict: true` |
| ------------------- | ------------------------------------------------------- | ------------------- |
| `unsupported-sheet` | The schematic contains a sub-sheet, which is not opened | Error               |
| `pinless-symbol`    | A symbol has no pins in the file and is skipped         | Error               |
| `unmapped-symbol`   | A symbol would become an `ic`. Not reported by default  | Error               |
| `empty-schematic`   | There is no part to import                              | Error, always       |
| `invalid-root`      | The file is not a `.kicad_sch` file                     | Error, always       |
| `topology-mismatch` | The connections of the result differ from the schematic | Error, always       |

```rust
use schemd_kicad::{ImportOptions, import_kicad_sch};

const SHEET: &str = r#"(kicad_sch (version 20231120)
  (lib_symbols (symbol "Sensor:TMP36" (symbol "TMP36_1_1"
    (pin power_in line (at -7.62 0 0) (length 2.54) (name "VS") (number "1"))
    (pin output line (at 7.62 0 180) (length 2.54) (name "VOUT") (number "2")))))
  (symbol (lib_id "Sensor:TMP36") (at 100 60 0) (unit 1)
    (property "Reference" "U1") (property "Value" "TMP36")))"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sensor = import_kicad_sch(SHEET, &ImportOptions::default())?;
    print!("{}", sensor.dsl);

    let strict = ImportOptions {
        strict: true,
        ..ImportOptions::default()
    };
    if let Err(error) = import_kicad_sch(SHEET, &strict) {
        println!("{error}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
ic:U1 "TMP36" at (120, 120) #blue [left=VS right=VOUT]
error[unmapped-symbol] line 5: symbol U1 (Sensor:TMP36) has no native schemd primitive mapping (hint: disable strict mode to import unknown symbols as generic IC blocks)
```

<!-- /schemd-section -->

<!-- schemd-section: id=sheets; title=Projects with several sheets -->

Each sheet is a separate `.kicad_sch` file. Import them one at a time and place the drawings below each other. Nets that continue on another sheet are not joined, although their labels show where they go on.

<!-- /schemd-section -->
