<!-- schemd-doc: id=diagnostics; label=Diagnostics; title=Report errors in the source; summary=Read the fields of schemd_core::Error, print a report with the faulty line, collect several errors at once, and set limits.; category=Guides; order=40 -->

All functions that can fail return `schemd_core::Error`. It implements `std::error::Error`, so `?` works in your own functions, but the person who wrote the drawing is helped more by the report below, which shows the source line.

<!-- schemd-section: id=report; title=Print a report -->

```rust
const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitr:C1 "1 uF" at (260, 100) #cyan
R1.out -> C1.in #amber"#;

fn main() {
    if let Err(error) = schemd_core::compile(SOURCE) {
        println!("{error}\n");
        print!("{}", error.render_report(SOURCE));
    }
}
```

<!-- schemd-output -->

```text
line 2:1 (reference/unknown-kind) unknown component kind 'capacitr'

error[reference/unknown-kind]: unknown component kind 'capacitr'
 --> line 2:1
  |
2 | capacitr:C1 "1 uF" at (260, 100) #cyan
  | ^^^^^^^^
 = hint: did you mean 'capacitor'?
```

<!-- /schemd-section -->

<!-- schemd-section: id=fields; title=Fields of an error -->

| Field                  | Contents                                                         |
| ---------------------- | ---------------------------------------------------------------- |
| `code`                 | One of nine groups, such as `Code::Reference` or `Code::Routing` |
| `subcode`              | The exact case, such as `Subcode::InvalidPort`                   |
| `line`                 | Line in the source from 1, or 0 when the error has no line       |
| `column`, `end_column` | Start and end in that line, where they are known                 |
| `message`              | What is wrong                                                    |
| `hint`                 | What to write, where the compiler can tell                       |

Match on `subcode` in a program, since the messages may be reworded. Both enums can gain new values in a later version, which is why Rust requires a `_` arm for them. `as_str` gives the names that the npm package uses.

<!-- /schemd-section -->

<!-- schemd-section: id=several; title=Collect several errors -->

`compile` stops at the first error. `diagnose` continues and returns all that it can find in one pass, or an empty list if the drawing compiles.

```rust
use schemd_core::{Compiler, Options, render_diagnostics};

const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 at (260, 100) #cyan [type=polarised]
R1.out -> C2.in #amber"#;

fn main() {
    let mut compiler = Compiler::default();
    let errors = compiler.diagnose(SOURCE, Options::default());
    for error in &errors {
        println!("{} {}", error.line, error.subcode.as_str());
    }
    println!();
    print!("{}", render_diagnostics(SOURCE, &errors));
}
```

<!-- schemd-output -->

```text
2 malformed-option
3 unknown-component

error[option/malformed-option]: invalid value 'polarised' for capacitor option 'type'
 --> line 2:1
  |
2 | capacitor:C1 at (260, 100) #cyan [type=polarised]
  | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'polarized'? valid values: fixed, variable, polarized

error[reference/unknown-component]: unknown component 'C2'
 --> line 3:1
  |
3 | R1.out -> C2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
```

If the source has subcircuits, `diagnose` returns only the first error. Correct it and call the function again.

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Labels that are covered -->

A label on top of a wire is not an error, but it is hard to read. `check_label_overlaps` lists these cases and, where there is a free side, names it.

```rust
const SOURCE: &str = r#"
port:IN "Input" at (80, 100) #blue
capacitor:C1 "100 nF" at (240, 200) #cyan [orientation=down]
ground:G1 at (240, 340) #slate
IN.out -> C1.in #blue [ortho]
C1.out -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let overlaps = document.check_label_overlaps();
    println!("{}", overlaps.len());
    for overlap in overlaps {
        let id = document.components()[overlap.component].id;
        println!("{id}: {:?}", overlap.suggested_label_pos);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
3
C1: Some("left")
C1: Some("left")
G1: Some("bottom")
```

Write the suggestion into the source as `[label-pos=...]`. `check_annotation_overlaps` lists the parts, labels and wires under a voltage or current reference. Move such a reference with `[side=...]`.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limits for text from other people -->

`Options::limits` bounds the work for one drawing. The defaults suit your own files, up to 100,000 parts and 512 voltage and current references. Set much lower values in a public service.

```rust
use schemd_core::{Compiler, Limits, Options};

fn main() {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 1,
            connections: 400,
            ..Limits::default()
        },
        ..Options::default()
    };
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (260, 100) #amber";
    let mut compiler = Compiler::default();
    if let Err(error) = compiler.compile_with(source, options) {
        println!("{error}");
    }
}
```

<!-- schemd-output -->

```text
line 2 (limit/other) component limit
```

The crate contains no `unsafe` code, reads no files and opens no connections.

<!-- /schemd-section -->
