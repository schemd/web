<!-- schemd-doc: id=rendering; label=SVG e impresión; title=Elija la salida SVG; summary=Escriba un SVG autónomo para impresión e imágenes, o una figura para páginas web, con sus propios colores y texto accesible.; category=Guías; order=30 -->

Un documento se puede escribir como SVG de dos maneras. `to_resvg_svg` produce una imagen con colores fijos, para cualquier programa que lea SVG. `render` produce la figura del paquete de npm, cuyos colores pueden seguir el tema de una página web.

<!-- schemd-section: id=standalone; title=Una imagen con colores fijos -->

`to_resvg_svg` recibe una paleta. La salida no tiene hoja de estilos, variables CSS ni scripts, por lo que funciona con `resvg`, con herramientas de PDF y con políticas estrictas de seguridad de contenido.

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

Una paleta tiene `surface` para el fondo, `ink` para el texto y una entrada por cada nombre de color. Omita `surface` si desea una imagen transparente. Un nombre que falta en su paleta usa `ink`.

Para obtener un PNG, pase el SVG al crate o al programa `resvg`. Este crate no dibuja píxeles.

<!-- /schemd-section -->

<!-- schemd-section: id=figure; title=Una figura para una página web -->

`render` recibe `RenderOptions`, donde `mode` decide qué se incluye:

| Modo                | Contenido                                                                                                   |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| `Mode::Static`      | La salida más pequeña. Los colores proceden de variables CSS que define la página                           |
| `Mode::EmbeddedCss` | Lo mismo con un elemento style que define los colores, para temas claros y oscuros                          |
| `Mode::Full`        | Además, atributos `data-` en cada componente, terminal y cable. De ella se puede recuperar el código fuente |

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

Las variables CSS y los atributos `data-` son los mismos que los del paquete de npm. [Modos de salida](/docs/latest/output-modes) los describe.

<!-- /schemd-section -->

<!-- schemd-section: id=ids; title=ID y descripciones -->

Dos dibujos de una misma página necesitan ID distintos para sus títulos y marcadores. De forma predeterminada, el prefijo se genera a partir del contenido del dibujo, así que solo lo comparten dos dibujos idénticos. Defina `id_prefix` en ese caso.

Los lectores de pantalla leen `description`. Si falta, el crate escribe una a partir de las redes. El título procede de `Options::title` y debería dar nombre al circuito.

<!-- /schemd-section -->

<!-- schemd-section: id=size; title=Salidas grandes -->

`render_resvg_into` escribe en un `String` existente, lo que evita una nueva reserva de memoria por cada dibujo. `Limits::svg_output_bytes` detiene un dibujo cuyo SVG sería demasiado grande. Un servidor que compila textos de sus usuarios debería reducirlo, junto con los límites de componentes y conexiones.

<!-- /schemd-section -->
