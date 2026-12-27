<!-- schemd-doc: id=editing; label=Editing and recovery; title=Change source from a program; summary=Apply edits that keep comments, fix positions in the text, format a drawing, and read the source back from an SVG.; category=Guides; order=80 -->

A program that changes a drawing should not disturb the lines it does not touch. `patch_source` works on the text itself, so comments, spacing and the order of the lines remain.

<!-- schemd-section: id=patch; title=Apply edits -->

```rust
use schemd_core::{Edit, Point, patch_source};

const SOURCE: &str = r#"// Bias network, see page 4
resistor:R1 "10 k" at (100, 100) #amber
resistor:R2 "10 k" at (260, 100) #amber

R1.out -> R2.in #amber"#;

fn main() -> Result<(), schemd_core::Error> {
    let edited = patch_source(
        SOURCE,
        &[
            Edit::SetLabel { id: "R1", label: "47 k" },
            Edit::SetOption { id: "R2", key: "type", value: Some("variable") },
            Edit::AddComponent {
                kind: "ground",
                id: "G1",
                label: "",
                at: Some(Point { x: 420.0, y: 180.0 }),
                color: "#slate",
                options: &[],
            },
            Edit::AddConnection { from: "R2.out", to: "G1.in", color: "#slate", options: &["ortho"] },
        ],
    )?;
    println!("{edited}");
    schemd_core::compile(&edited)?;
    Ok(())
}
```

<!-- schemd-output -->

```text
// Bias network, see page 4
resistor:R1 "47 k" at (100, 100) #amber
resistor:R2 "10 k" at (260, 100) #amber [type=variable]
ground:G1 at (420, 180) #slate

R1.out -> R2.in #amber
R2.out -> G1.in #slate [ortho]
```

The other edits are `Move`, `RemoveComponent` and `RemoveConnection`. They are applied in order, and one that fails returns an error without any new text. Compile the result before you save it, because a valid edit can still give a drawing that does not compile, for example when it moves one part onto another. `RemoveComponent` with `remove_connections` also removes the voltage and current references of the part, and `RemoveConnection` removes the currents that follow the connection.

<!-- /schemd-section -->

<!-- schemd-section: id=materialize; title=Write positions into the text -->

Parts without coordinates are placed by the compiler. `materialize_placements` writes those positions into the source, so that they no longer change when a part is added. With `true` as the second argument, it replaces relative positions too.

```rust
const SOURCE: &str = r#"resistor:R1 "1 k" #amber
resistor:R2 "2 k" right-of R1 by 80 #amber
R1.out -> R2.in #amber"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    println!("{}\n", document.materialize_placements(SOURCE, false));
    println!("{}", document.materialize_placements(SOURCE, true));
    Ok(())
}
```

<!-- schemd-output -->

```text
resistor:R1 "1 k" at (126, 120) #amber
resistor:R2 "2 k" right-of R1 by 80 #amber
R1.out -> R2.in #amber

resistor:R1 "1 k" at (126, 120) #amber
resistor:R2 "2 k" at (298, 120) #amber
R1.out -> R2.in #amber
```

<!-- /schemd-section -->

<!-- schemd-section: id=format; title=Format a drawing -->

`format` writes the whole drawing again in the standard form, from what the compiler understood, and two sources that mean the same give the same text. Comments are lost. Relative positions become coordinates, and subcircuits become their parts. Use it for output from a program, and `patch_source` for files that people write.

<!-- /schemd-section -->

<!-- schemd-section: id=recover; title=Read the source back from an SVG -->

An SVG in full mode carries the facts that are needed to rebuild its source. `parse_schematic_svg` reads them into `components`, `connections` and `annotations`, and lists in `lost` what the SVG does not contain.

```rust
use schemd_core::{Mode, RenderOptions, parse_schematic_svg};

const SOURCE: &str = r#"// Input stage
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
IN.out -> R1.in #blue"#;

fn main() -> Result<(), schemd_core::Error> {
    let svg = schemd_core::compile(SOURCE)?.render(RenderOptions {
        mode: Mode::Full,
        ..RenderOptions::default()
    })?;
    let recovered = parse_schematic_svg(&svg)?;
    println!("{}", recovered.source);
    println!("{:?}", recovered.lost);
    Ok(())
}
```

<!-- schemd-output -->

```text
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber

IN.out -> R1.in #blue [line]
["component-variant", "net-name"]
```

This works for an SVG from the npm package too. It does not work for the output of `to_resvg_svg`, which has no such data.

<!-- /schemd-section -->
