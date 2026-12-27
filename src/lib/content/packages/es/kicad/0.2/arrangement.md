<!-- schemd-doc: id=arrangement; label=Disposición; title=Conserve o cambie la disposición; summary=Mantenga las posiciones de KiCad o deje que el compilador coloque los componentes, ajuste la escala y entienda la comprobación posterior.; category=Guías; order=30 -->

Quien dibuja un esquema suele ordenarlo con cuidado, así que el importador conserva las posiciones de forma predeterminada. Los cables son la excepción. El compilador los vuelve a trazar, y una esquina que hizo en KiCad no se repite.

<!-- schemd-section: id=modes; title=Dos modos -->

| `layout`               | Posiciones                                                                   |
| ---------------------- | ---------------------------------------------------------------------------- |
| `LayoutMode::Preserve` | Las de KiCad, multiplicadas por `scale`. Es el valor predeterminado          |
| `LayoutMode::Auto`     | Ninguna en el código fuente. El compilador coloca los componentes al dibujar |

Elija `Auto` para un circuito pequeño cuyos componentes están muy separados en la página de KiCad. El código fuente es además más corto y más fácil de editar a mano.

<!-- schemd-file: rc.kicad_sch -->

```kicad
(kicad_sch (version 20231120)
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:C" (symbol "C_1_1"
      (pin passive line (at 0 3.81 270) (length 2.54) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 2.54) (name "~") (number "2")))))
  (symbol (lib_id "Device:R") (at 60 50 90) (unit 1)
    (property "Reference" "R1") (property "Value" "1k"))
  (symbol (lib_id "Device:C") (at 75 60 0) (unit 1)
    (property "Reference" "C1") (property "Value" "100n"))
  (wire (pts (xy 63.81 50) (xy 75 50)))
  (wire (pts (xy 75 50) (xy 75 56.19)))
  (label "OUT" (at 70 50 0)))
```

```rust
use schemd_kicad::{ImportOptions, LayoutMode, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("rc.kicad_sch")?;
    for layout in [LayoutMode::Preserve, LayoutMode::Auto] {
        let options = ImportOptions {
            layout,
            ..ImportOptions::default()
        };
        println!("{layout:?}\n{}", import_kicad_sch(&sheet, &options)?.dsl);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
Preserve
resistor:R1 "1k" at (120, 120) #amber
capacitor:C1 "100n" at (270, 220) #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

Auto
resistor:R1 "1k" #amber
capacitor:C1 "100n" #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

```

<!-- /schemd-section -->

<!-- schemd-section: id=scale; title=La escala -->

KiCad mide en milímetros y schemd en unidades de dibujo. Con el `scale` predeterminado de 10, un milímetro son 10 unidades. En proporción, los símbolos de schemd son mayores que los de KiCad, por lo que los componentes cercanos podrían superponerse. El importador lo resuelve en dos pasos:

1. Si los dos componentes más próximos quedaran a menos de 120 unidades, la escala aumenta hasta evitarlo, como máximo a cuatro veces su valor.
2. Si el dibujo sigue sin caber, se intenta de nuevo con 1,5 veces la escala, hasta tres veces más.

Un `scale` mayor deja más sitio para las etiquetas. El segundo paso necesita la comprobación descrita más abajo y no está disponible si usted la desactiva.

Si la importación termina con un error de geometría, hay dos componentes demasiado juntos en KiCad o un cable no tiene paso. Mueva allí los componentes o use `LayoutMode::Auto`.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Símbolos y título -->

`standard: Standard::Iec` dibuja las resistencias y otros componentes con símbolos IEC, que muchos usuarios europeos de KiCad esperan. `title` sustituye el título del cajetín de la hoja. Ambos se escriben en el código fuente.

<!-- /schemd-section -->

<!-- schemd-section: id=verification; title=La comprobación de las conexiones -->

El código fuente compilado debe tener las mismas redes que el esquema. Así se detecta un error del importador o un componente colocado sobre un cable. `verify_topology: false` omite la comprobación y devuelve el código fuente con `verified: false`.

Omítala solo para examinar un esquema que falla. El código fuente puede contener entonces errores, y puede compilarlo para ver dónde están.

<!-- /schemd-section -->
