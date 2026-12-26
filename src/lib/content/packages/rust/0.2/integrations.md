<!-- schemd-doc: id=integrations; label=Typst, mdBook and others; title=Use the crate in other tools; summary=Draw schemd circuits in Typst and mdBook, in build scripts and web servers, as PNG files, and in the browser through WebAssembly.; category=Guides; order=60 -->

The repository of the crate has adapters for Typst, mdBook and the browser. They are not published on crates.io, so you build them from a copy of the repository. The other examples on this page use the crate directly.

```sh
git clone --branch v0.2.1 --depth 1 https://github.com/schemd/core-rs
```

<!-- schemd-section: id=typst; title=Typst -->

The Typst plugin is a WebAssembly file with a small Typst module. Build it once:

```sh
cd core-rs/integrations/typst-plugin
rustup target add wasm32-unknown-unknown
cargo build --target wasm32-unknown-unknown --release
```

`lib.typ` in the same folder loads the file from the place where Cargo writes it. Import it by its path and give `schemd` a raw block:

````text
#import "core-rs/integrations/typst-plugin/lib.typ": schemd

#schemd(
  fence: "schemd title=\"Pull-up\" standard=\"iec\"",
  palette: "light",
  ```schemd
  power:VCC "3.3 V" at (100, 80) #rose
  resistor:R1 "10 k" at (100, 200) #amber [orientation=down]
  VCC.in -> R1.in #rose
  ```,
)
````

Typst places the drawing as a vector image, and the text in it stays sharp at every size.

<!-- /schemd-section -->

<!-- schemd-section: id=mdbook; title=mdBook -->

The preprocessor replaces each `schemd` fence in a book with its SVG while the book is built. Install it from the repository:

```sh
cd core-rs/integrations/mdbook-schemd
cargo install --path . --locked
```

Then add one table to `book.toml`:

```toml
[preprocessor.schemd]
```

Readers need no script, because the pages already contain the drawings. A mistake in a drawing stops the build with an error report. The preprocessor runs for the HTML output only.

<!-- /schemd-section -->

<!-- schemd-section: id=build-script; title=A Cargo build script -->

A library can compile its drawings when it is built and include the SVG. Add the crate under `[build-dependencies]` and write this `build.rs`:

```rust
use schemd_core::{Compiler, Palette};
use std::{env, fs, path::Path};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Cargo sets OUT_DIR for a build script. The fallback lets you run the program by hand.
    let out = env::var("OUT_DIR").unwrap_or_else(|_| ".".to_owned());
    println!("cargo::rerun-if-changed=diagrams");

    let mut compiler = Compiler::default();
    if Path::new("diagrams").is_dir() {
        for entry in fs::read_dir("diagrams")? {
            let path = entry?.path();
            let source = fs::read_to_string(&path)?;
            let document = compiler
                .compile(&source)
                .map_err(|error| format!("{}\n{}", path.display(), error.render_report(&source)))?;
            let name = path.with_extension("svg");
            let target = Path::new(&out).join(name.file_name().unwrap());
            fs::write(target, document.to_resvg_svg(Palette::Light)?)?;
        }
    }
    Ok(())
}
```

In the library, `include_str!(concat!(env!("OUT_DIR"), "/filter.svg"))` is the finished drawing, ready for a documentation comment or a web page.

<!-- /schemd-section -->

<!-- schemd-section: id=server; title=A web server -->

Compiling a drawing is ordinary computation and can be called from any framework. The function below is all that a handler needs. It returns a status and a body.

```rust
use schemd_core::{Compiler, Limits, Options, Palette};

fn draw(source: &str) -> (u16, String) {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 200,
            connections: 400,
            svg_output_bytes: 1_000_000,
            work: 1_000_000,
            ..Limits::default()
        },
        ..Options::default()
    };
    let mut compiler = Compiler::default();
    let result = compiler
        .compile_with(source, options)
        .and_then(|document| document.to_resvg_svg(Palette::Light));
    match result {
        Ok(svg) => (200, svg),
        Err(error) => (422, error.to_string()),
    }
}

fn main() {
    let (status, body) = draw(r#"resistor:R1 "1 k" at (100, 100) #amber"#);
    println!("{status} {}", &body[..4]);
    let (status, body) = draw("resistor:R1");
    println!("{status} {body}");
}
```

<!-- schemd-output -->

```text
200 <svg
422 line 1 (option/missing-color) missing color
```

Send the SVG with the type `image/svg+xml`. In an async framework, call the function where blocking work is allowed, such as `spawn_blocking` in Tokio.

<!-- /schemd-section -->

<!-- schemd-section: id=png; title=PNG images -->

The output of `to_resvg_svg` is made for `resvg`. Its program turns the file into a PNG:

```sh
cargo install resvg
schemd filter.schemd -o filter.svg
resvg --zoom 2 filter.svg filter.png
```

Labels use the fonts of the computer. If a server has none, pass a font to `resvg`, or the text will be missing from the image.

<!-- /schemd-section -->

<!-- schemd-section: id=browser; title=The browser -->

Each release has a WebAssembly build, `schemd_browser.wasm`, and `browser.json` with its size and SHA-256 checksum. The module imports nothing. It exchanges length-prefixed text through its memory, in a format that the [adapter's README](https://github.com/schemd/core-rs/tree/main/integrations/web) describes.

The [playground](/playground) of this site can run this module beside the npm compiler. For a web page of your own, the npm package is easier, unless you must have the same engine in the browser and on a Rust server.

<!-- /schemd-section -->
