<!-- schemd-doc: id=rendering; label=SVG and printing; title=Choose the SVG output; summary=Write a self-contained SVG for print and images, or a figure for web pages, with your own colours and accessible text.; category=Guides; order=30 -->

A document can be written as SVG in two ways. `to_resvg_svg` gives one image with fixed colours, for every program that reads SVG. `render` gives the figure that the npm package produces, whose colours can follow the theme of a web page.

<!-- schemd-section: id=standalone; title=An image with fixed colours -->

`to_resvg_svg` takes a palette. The output has no style sheet, no CSS variables and no scripts, and so it works with `resvg`, PDF tools and strict content security policies.

```rust
use schemd_core::Palette;

const SOURCE: &str = r#"resistor:R1 "10 k\Omega" at (120, 100) #amber"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let document = schemd_core::compile(SOURCE)?;
    std::fs::write("light.svg", document.to_resvg_svg(Palette::Light)?)?;
    std::fs::write("dark.svg", document.to_resvg_svg(Palette::Dark)?)?;

    let print = Palette::Custom(&[
        ("surface", "#ffffff"),
        ("ink", "#000000"),
        ("amber", "#000000"),
    ]);
    let svg = document.to_resvg_svg(print)?;
    assert!(!svg.contains("var(") && !svg.contains("<style"));
    println!("{} colours in the light palette", Palette::Light.entries().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
9 colours in the light palette
```

A palette has `surface` for the background, `ink` for text and one entry for each colour name. Leave out `surface` for a transparent image. A name that your palette does not have uses `ink`.

For a PNG, pass the SVG to the `resvg` crate or program. This crate does not draw pixels.

<!-- /schemd-section -->

<!-- schemd-section: id=figure; title=A figure for a web page -->

`render` takes `RenderOptions`, where `mode` decides what is included:

| Mode                | Contents                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------- |
| `Mode::Static`      | The smallest output. Colours come from CSS variables that the page defines               |
| `Mode::EmbeddedCss` | The same with a style element that defines the colours, for light and dark themes        |
| `Mode::Full`        | Also `data-` attributes on each part, port and wire. The source can be recovered from it |

```rust
use schemd_core::{Mode, RenderOptions};

const SOURCE: &str = r#"
port:A "In" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
A.out -> R1.in #blue
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let figure = document.render(RenderOptions {
        mode: Mode::Full,
        id_prefix: "bias",
        description: Some("An input port connected to a one kilohm resistor."),
        ..RenderOptions::default()
    })?;
    println!("{}", &figure[..figure.find('>').unwrap() + 1]);
    println!("{}", figure.matches("data-node-id=").count());
    println!("{}", figure.matches("data-wire-source=").count());
    Ok(())
}
```

<!-- schemd-output -->

```text
<figure class="schematic-frame" data-schematic>
2
1
```

The CSS variables and `data-` attributes are the same as those of the npm package. [Output modes](/docs/latest/output-modes) describes them.

<!-- /schemd-section -->

<!-- schemd-section: id=ids; title=IDs and descriptions -->

Two drawings on one page need different IDs for their titles and markers. By default, the prefix is made from the content of the drawing, so only two identical drawings share it. Set `id_prefix` in that case.

`description` is read by screen readers. Without it, the crate writes one from the nets. The title comes from `Options::title`, and it should name the circuit.

<!-- /schemd-section -->

<!-- schemd-section: id=size; title=Large output -->

`render_resvg_into` writes to a `String` you already have, which avoids a new allocation for each drawing. `Limits::svg_output_bytes` stops a drawing whose SVG would be too large. A server that compiles text from its users should lower it, together with the limits on parts and connections.

<!-- /schemd-section -->
