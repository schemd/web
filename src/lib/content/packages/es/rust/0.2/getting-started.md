<!-- schemd-doc: id=getting-started; label=Primer diagrama; title=Dibuje un circuito desde Rust; summary=Añada el crate schemd-core, compile un circuito en tiempo de ejecución o guárdelo en un archivo y escriba un SVG que no necesita hoja de estilos.; category=Guías; order=10 -->

`schemd-core` es el compilador schemd escrito en Rust. Lee el mismo lenguaje que el paquete de npm y dibuja los mismos diagramas, sin Node.js y sin ningún otro crate. Úselo en una herramienta de línea de órdenes, un generador de documentación o un servidor escrito en Rust.

<!-- schemd-section: id=install; title=Añada el crate -->

Se requiere Rust 1.85 o posterior.

```sh
cargo add schemd-core@0.2.1
```

La salida SVG es una feature predeterminada. Si solo necesita las redes y las posiciones, desactívela con `--no-default-features` y obtendrá una biblioteca más pequeña.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Compile y guarde un dibujo -->

Guarde el dibujo en un archivo propio, `diagram.schemd`:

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

`diagram.svg` lleva los colores escritos, así que tiene el mismo aspecto en un navegador, en una herramienta de PDF o en un visor de imágenes.

<!-- /schemd-section -->

<!-- schemd-section: id=borrow; title=Lo que el documento toma prestado -->

Un `Document` hace referencia al texto del que se compiló y al `Compiler`. Los nombres y las etiquetas son fragmentos de ese texto, y nada se copia. Por tanto, el código fuente debe existir mientras exista el documento, y un compilador contiene un solo documento a la vez.

Reutilice el compilador para muchos dibujos, ya que conserva su memoria entre ellos. En un programa con varios hilos, dé a cada hilo el suyo.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Opciones desde un bloque de Markdown -->

Si los dibujos proceden de Markdown, `parse_fence` lee los ajustes de la primera línea del bloque.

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

<!-- schemd-section: id=next; title=Cómo continuar -->

- [Constructor tipado](/docs/rust/latest/builder) crea un circuito sin texto schemd.
- [SVG e impresión](/docs/rust/latest/rendering) explica las clases de salida.
- [Diagnósticos](/docs/rust/latest/diagnostics) muestra cómo comunicar errores del código fuente.

El lenguaje se describe en la [documentación del paquete de npm](/docs/latest/overview). Es válida para ambos compiladores, salvo los puntos que recoge [Diferencias](/docs/rust/latest/differences).

<!-- /schemd-section -->
