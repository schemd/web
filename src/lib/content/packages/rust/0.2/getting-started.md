<!-- schemd-doc: id=getting-started; label=First diagram; title=Draw a circuit from Rust; summary=Add the schemd-core crate, compile a circuit at run time or keep it in a file, and write an SVG that needs no style sheet.; category=Guides; order=10 -->

`schemd-core` is the schemd compiler written in Rust. It reads the same language as the npm package and draws the same diagrams, without Node.js and without any other crate. Use it in a command-line tool, a documentation generator or a server written in Rust.

<!-- schemd-section: id=install; title=Add the crate -->

Rust 1.85 or later is required.

```sh
cargo add schemd-core@0.2.1
```

SVG output is a default feature. If you need only the nets and positions, turn it off with `--no-default-features` and get a smaller library.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Compile and save a drawing -->

Keep the drawing in a file of its own, `diagram.schemd`:

<!-- schemd-file: diagram.schemd -->

```schemd bounds="auto" title="Voltage divider"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k\Omega" at (260, 100) #amber
resistor:R2 "4.7 k\Omega" at (400, 200) #amber [orientation=down label-pos=left]
ground:G1 at (400, 340) #slate [label-pos=bottom]

V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #emerald [ortho net=OUT]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
```

```rust
use schemd_core::{Compiler, Options, Palette};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = std::fs::read_to_string("diagram.schemd")?;
    let options = Options {
        title: "Voltage divider",
        ..Options::default()
    };

    let mut compiler = Compiler::default();
    let document = compiler.compile_with(&source, options)?;
    std::fs::write("diagram.svg", document.to_resvg_svg(Palette::Light)?)?;

    let sheet = document.sheet();
    println!("{} parts, {} nets", document.components().len(), document.nets().len());
    println!("{} by {}", sheet.width, sheet.height);
    Ok(())
}
```

<!-- schemd-output -->

```text
4 parts, 3 nets
435 by 394
```

`diagram.svg` has its colours written in, so it looks the same in a browser, a PDF tool or an image viewer.

<!-- /schemd-section -->

<!-- schemd-section: id=borrow; title=What the document borrows -->

A `Document` refers to the text it was compiled from and to the `Compiler`. Names and labels are slices of that text, and nothing is copied. Therefore the source must live as long as the document, and one compiler holds one document at a time.

Reuse the compiler for many drawings, as it keeps its memory between them. In a program with several threads, give each thread its own.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Options from a Markdown fence -->

If the drawings come from Markdown, `parse_fence` reads the settings from the first line of the fence.

```rust
use schemd_core::{Compiler, parse_fence};

fn main() -> Result<(), schemd_core::Error> {
    let options = parse_fence(r#"schemd title="Bias resistor" standard="iec" bounds="400x240""#)?;
    let mut compiler = Compiler::default();
    let document =
        compiler.compile_with(r#"resistor:R1 "10 k" at (200, 120) #amber"#, options)?;

    println!("{}", document.title());
    println!("{:?}", document.components()[0].option("standard"));
    Ok(())
}
```

<!-- schemd-output -->

```text
Bias resistor
Some("iec")
```

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Where to go next -->

- [Typed builder](/docs/rust/latest/builder) creates a circuit without schemd text.
- [SVG and printing](/docs/rust/latest/rendering) explains the kinds of output.
- [Diagnostics](/docs/rust/latest/diagnostics) shows how to report errors in the source.

The language is described in the [documentation of the npm package](/docs/latest/overview). It applies to both compilers, apart from the points in [Differences](/docs/rust/latest/differences).

<!-- /schemd-section -->
