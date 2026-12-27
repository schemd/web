<!-- schemd-doc: id=diagnostics; label=Diagnósticos; title=Comunique los errores del código fuente; summary=Lea los campos de schemd_core::Error, muestre un informe con la línea errónea, reúna varios errores a la vez y fije límites.; category=Guías; order=40 -->

Todas las funciones que pueden fallar devuelven `schemd_core::Error`. Implementa `std::error::Error`, de modo que `?` funciona en sus propias funciones, pero a quien escribió el dibujo le ayuda más el informe siguiente, que muestra la línea del código fuente.

<!-- schemd-section: id=report; title=Muestre un informe -->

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

<!-- schemd-section: id=fields; title=Campos de un error -->

| Campo                  | Contenido                                                       |
| ---------------------- | --------------------------------------------------------------- |
| `code`                 | Uno de nueve grupos, como `Code::Reference` o `Code::Routing`   |
| `subcode`              | El caso exacto, como `Subcode::InvalidPort`                     |
| `line`                 | Línea del código fuente desde 1, o 0 si el error no tiene línea |
| `column`, `end_column` | Inicio y fin en esa línea, cuando se conocen                    |
| `message`              | Qué es incorrecto                                               |
| `hint`                 | Qué escribir, cuando el compilador puede saberlo                |

En un programa, distinga los casos por `subcode`, ya que los mensajes pueden cambiar de redacción. Ambos enums pueden recibir valores nuevos en una versión posterior, y por eso Rust exige para ellos un caso `_`. `as_str` da los nombres que usa el paquete de npm.

<!-- /schemd-section -->

<!-- schemd-section: id=several; title=Reúna varios errores -->

`compile` se detiene en el primer error. `diagnose` continúa y devuelve todos los que puede encontrar en una pasada, o una lista vacía si el dibujo compila.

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

Si el código fuente tiene subcircuitos, `diagnose` devuelve solo el primer error. Corríjalo y llame de nuevo a la función.

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Etiquetas tapadas -->

Una etiqueta sobre un cable no es un error, pero cuesta leerla. `check_label_overlaps` enumera estos casos y, si existe un lado libre, lo indica.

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

Escriba la propuesta en el código fuente como `[label-pos=...]`. `check_annotation_overlaps` enumera los componentes, las etiquetas y los cables que quedan debajo de una referencia de tensión o corriente. Mueva esa referencia con `[side=...]`.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Límites para textos ajenos -->

`Options::limits` acota el trabajo de un dibujo. Los valores predeterminados sirven para sus propios archivos, hasta 100 000 componentes y 512 referencias de tensión y corriente. En un servicio público, fije valores mucho menores.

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

El crate no contiene código `unsafe`, no lee archivos y no abre conexiones.

<!-- /schemd-section -->
