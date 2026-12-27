<!-- schemd-doc: id=arrangement; label=Arrangement; title=Keep or change the arrangement; summary=Preserve the positions from KiCad or let the compiler place the parts, adjust the scale, and understand the check that follows.; category=Guides; order=30 -->

People often arrange a schematic with care, so the importer keeps the positions by default. The wires are the exception. The compiler routes them again, and a bend you made in KiCad is not repeated.

<!-- schemd-section: id=modes; title=Two modes -->

| `layout`               | Positions                                                       |
| ---------------------- | --------------------------------------------------------------- |
| `LayoutMode::Preserve` | Those of KiCad, multiplied by `scale`. This is the default      |
| `LayoutMode::Auto`     | None in the source. The compiler places the parts when it draws |

Choose `Auto` for a small circuit that sits far apart on its KiCad page. The source is also shorter, and easier to edit by hand.

<!-- schemd-file: rc.kicad_sch -->

```kicad
(kicad_sch (version 20231120)
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:C" (symbol "C_1_1"
      (pin passive line (at 0 3.81 270) (length 2.54) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 2.54) (name "~") (number "2")))))
  (symbol (lib_id "Device:R") (at 60 50 90) (unit 1)
    (property "Reference" "R1") (property "Value" "1k"))
  (symbol (lib_id "Device:C") (at 75 60 0) (unit 1)
    (property "Reference" "C1") (property "Value" "100n"))
  (wire (pts (xy 63.81 50) (xy 75 50)))
  (wire (pts (xy 75 50) (xy 75 56.19)))
  (label "OUT" (at 70 50 0)))
```

```rust
use schemd_kicad::{ImportOptions, LayoutMode, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("rc.kicad_sch")?;
    for layout in [LayoutMode::Preserve, LayoutMode::Auto] {
        let options = ImportOptions {
            layout,
            ..ImportOptions::default()
        };
        println!("{layout:?}\n{}", import_kicad_sch(&sheet, &options)?.dsl);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
Preserve
resistor:R1 "1k" at (120, 120) #amber
capacitor:C1 "100n" at (270, 220) #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

Auto
resistor:R1 "1k" #amber
capacitor:C1 "100n" #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

```

<!-- /schemd-section -->

<!-- schemd-section: id=scale; title=The scale -->

KiCad measures in millimetres and schemd in units of the drawing. At the default `scale` of 10, one millimetre is 10 units. schemd symbols are larger than those of KiCad in comparison, so parts that are close together could overlap. The importer deals with this in two steps:

1. If the two nearest parts would be less than 120 units apart, the scale is raised until they are not, up to four times its value.
2. The drawing is tried again at 1.5 times the scale when it still does not fit, for up to three more attempts.

A larger `scale` gives more room for labels. The second step needs the check below, and is not available when you turn that off.

If the import ends with a geometry error, two parts lie too close in KiCad or a wire has no way through. Move the parts there, or use `LayoutMode::Auto`.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Symbols and title -->

`standard: Standard::Iec` draws resistors and other parts with IEC symbols, which many European KiCad users expect. The `title` replaces the one in the title block of the sheet. Both are written to the source.

<!-- /schemd-section -->

<!-- schemd-section: id=verification; title=The check on the connections -->

The compiled source must have the same nets as the schematic. This finds a mistake in the importer or a part that was placed on a wire. `verify_topology: false` skips it and returns the source with `verified: false`.

Skip it only to examine a schematic that fails. The source may then have errors, and you can compile it to see where they are.

<!-- /schemd-section -->
