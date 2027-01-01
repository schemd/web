<!-- schemd-doc: id=editing; label=Edición y recuperación; title=Modifique el código fuente desde un programa; summary=Aplique ediciones que conservan los comentarios, fije las posiciones en el texto, dé formato a un dibujo y recupere el código fuente de un SVG.; category=Guías; order=80 -->

Un programa que modifica un dibujo no debería alterar las líneas que no le conciernen. `patch_source` trabaja sobre el propio texto, así que permanecen los comentarios, los espacios y el orden de las líneas.

<!-- schemd-section: id=patch; title=Aplique ediciones -->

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

Las demás ediciones son `Move`, `RemoveComponent` y `RemoveConnection`. Se aplican en orden, y si una falla se devuelve un error sin ningún texto nuevo. Compile el resultado antes de guardarlo, porque una edición válida puede dar un dibujo que no compila, por ejemplo cuando mueve un componente encima de otro. `RemoveComponent` con `remove_connections` elimina también las referencias de tensión y corriente del componente, y `RemoveConnection` elimina las corrientes que siguen la conexión.

<!-- /schemd-section -->

<!-- schemd-section: id=materialize; title=Escriba las posiciones en el texto -->

El compilador coloca los componentes sin coordenadas. `materialize_placements` escribe esas posiciones en el código fuente, para que no cambien al añadir otro componente. Con `true` como segundo argumento, sustituye también las posiciones relativas.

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

<!-- schemd-section: id=format; title=Dé formato a un dibujo -->

`format` escribe de nuevo todo el dibujo en la forma estándar, a partir de lo que entendió el compilador, y dos códigos fuente con el mismo significado dan el mismo texto. Los comentarios se pierden. Las posiciones relativas se convierten en coordenadas, y los subcircuitos en sus componentes. Úselo para la salida de un programa, y `patch_source` para los archivos que escriben personas.

<!-- /schemd-section -->

<!-- schemd-section: id=recover; title=Recupere el código fuente de un SVG -->

Un SVG en modo full contiene los datos necesarios para reconstruir su código fuente. `parse_schematic_svg` los lee en `components`, `connections` y `annotations`, y enumera en `lost` lo que el SVG no contiene.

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

Esto funciona también con un SVG del paquete de npm. No funciona con la salida de `to_resvg_svg`, que no contiene esos datos.

<!-- /schemd-section -->
