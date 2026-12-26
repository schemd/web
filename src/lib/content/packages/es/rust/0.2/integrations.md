<!-- schemd-doc: id=integrations; label=Typst, mdBook y otros; title=Use el crate en otras herramientas; summary=Dibuje circuitos schemd en Typst y mdBook, en scripts de compilación y servidores web, como archivos PNG y en el navegador mediante WebAssembly.; category=Guías; order=60 -->

El repositorio del crate contiene adaptadores para Typst, mdBook y el navegador. No están publicados en crates.io, así que debe compilarlos a partir de una copia del repositorio. Los demás ejemplos de esta página usan el crate directamente.

```sh
git clone --branch v0.2.1 --depth 1 https://github.com/schemd/core-rs
```

<!-- schemd-section: id=typst; title=Typst -->

El plugin de Typst es un archivo WebAssembly con un pequeño módulo de Typst. Compílelo una vez:

```sh
cd core-rs/integrations/typst-plugin
rustup target add wasm32-unknown-unknown
cargo build --target wasm32-unknown-unknown --release
```

`lib.typ`, en la misma carpeta, carga el archivo desde el lugar donde lo escribe Cargo. Impórtelo por su ruta y entregue a `schemd` un bloque raw:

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

Typst coloca el dibujo como imagen vectorial, y su texto se mantiene nítido a cualquier tamaño.

<!-- /schemd-section -->

<!-- schemd-section: id=mdbook; title=mdBook -->

El preprocesador sustituye cada bloque `schemd` de un libro por su SVG mientras se genera el libro. Instálelo desde el repositorio:

```sh
cd core-rs/integrations/mdbook-schemd
cargo install --path . --locked
```

Añada después una tabla a `book.toml`:

```toml
[preprocessor.schemd]
```

Los lectores no necesitan ningún script, porque las páginas ya contienen los dibujos. Un error en un dibujo detiene la generación con un informe. El preprocesador solo actúa con la salida HTML.

<!-- /schemd-section -->

<!-- schemd-section: id=build-script; title=Un script de compilación de Cargo -->

Una biblioteca puede compilar sus dibujos cuando se construye e incluir el SVG. Añada el crate en `[build-dependencies]` y escriba este `build.rs`:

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

En la biblioteca, `include_str!(concat!(env!("OUT_DIR"), "/filter.svg"))` es el dibujo terminado, listo para un comentario de documentación o una página web.

<!-- /schemd-section -->

<!-- schemd-section: id=server; title=Un servidor web -->

Compilar un dibujo es un cálculo corriente y se puede llamar desde cualquier framework. La función siguiente es todo lo que necesita un controlador. Devuelve un código de estado y un cuerpo.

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

Envíe el SVG con el tipo `image/svg+xml`. En un framework asíncrono, llame a la función donde se permita trabajo bloqueante, como `spawn_blocking` en Tokio.

<!-- /schemd-section -->

<!-- schemd-section: id=png; title=Imágenes PNG -->

La salida de `to_resvg_svg` está pensada para `resvg`. Su programa convierte el archivo en un PNG:

```sh
cargo install resvg
schemd filter.schemd -o filter.svg
resvg --zoom 2 filter.svg filter.png
```

Las etiquetas usan las fuentes tipográficas del ordenador. Si un servidor no tiene ninguna, indique una a `resvg`; de lo contrario, faltará el texto en la imagen.

<!-- /schemd-section -->

<!-- schemd-section: id=browser; title=El navegador -->

Cada versión incluye una compilación WebAssembly, `schemd_browser.wasm`, y `browser.json` con su tamaño y su suma SHA-256. El módulo no importa nada. Intercambia textos precedidos de su longitud a través de su memoria, en un formato que describe el [README del adaptador](https://github.com/schemd/core-rs/tree/main/integrations/web).

El [playground](/playground) de este sitio puede ejecutar este módulo junto al compilador de npm. Para su propia página web es más sencillo el paquete de npm, salvo que deba tener el mismo motor en el navegador y en un servidor Rust.

<!-- /schemd-section -->
