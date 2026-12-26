<!-- schemd-doc: id=getting-started; label=Primera importación; title=Convierta un esquema de KiCad en schemd; summary=Añada el crate schemd-kicad, importe un archivo .kicad_sch, dibújelo como SVG y escriba una netlist de KiCad.; category=Guías; order=10 -->

El crate `schemd-kicad` lee un esquema guardado con KiCad 6, 7, 8 o 9 y devuelve su código fuente schemd. El resultado puede figurar en un README o un manual, donde su texto se revisa como cualquier otro cambio. No se necesita KiCad.

<!-- schemd-section: id=install; title=Añada los crates -->

Se requiere Rust 1.85 o posterior. `schemd-core` compila el código fuente que devuelve el importador.

```sh
cargo add schemd-kicad@0.1.0 schemd-core@0.2.1
```

<!-- /schemd-section -->

<!-- schemd-section: id=import; title=Importe y dibuje un esquema -->

Este programa lee un esquema pequeño con una resistencia y un LED. KiCad escribe el mismo formato, con más detalles de cada símbolo. En su propio programa, lea el archivo con `std::fs::read_to_string("board.kicad_sch")`.

<!-- schemd-file: led.kicad_sch -->

```kicad
(kicad_sch (version 20231120) (generator "eeschema")
  (title_block (title "LED indicator"))
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:LED" (symbol "LED_1_1"
      (pin passive line (at -3.81 0 0) (length 2.54) (name "K") (number "1"))
      (pin passive line (at 3.81 0 180) (length 2.54) (name "A") (number "2"))))
    (symbol "power:+5V" (power) (symbol "+5V_1_1"
      (pin power_in line (at 0 0 90) (length 0) (name "+5V") (number "1"))))
    (symbol "power:GND" (power) (symbol "GND_1_1"
      (pin power_in line (at 0 0 270) (length 0) (name "GND") (number "1")))))
  (symbol (lib_id "power:+5V") (at 100 40 0) (unit 1)
    (property "Reference" "#PWR01") (property "Value" "+5V"))
  (symbol (lib_id "Device:R") (at 100 55 0) (unit 1)
    (property "Reference" "R1") (property "Value" "330"))
  (symbol (lib_id "Device:LED") (at 100 75 90) (unit 1)
    (property "Reference" "D1") (property "Value" "Green"))
  (symbol (lib_id "power:GND") (at 100 90 0) (unit 1)
    (property "Reference" "#PWR02") (property "Value" "GND"))
  (wire (pts (xy 100 40) (xy 100 51.19)))
  (wire (pts (xy 100 58.81) (xy 100 71.19)))
  (wire (pts (xy 100 78.81) (xy 100 90))))
```

```rust
use schemd_core::{Compiler, Palette};
use schemd_kicad::{ImportOptions, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("led.kicad_sch")?;
    let board = import_kicad_sch(&sheet, &ImportOptions::default())?;
    for warning in &board.warnings {
        eprintln!("{warning}");
    }

    let mut compiler = Compiler::default();
    let document = compiler.compile(&board.dsl)?;
    std::fs::write("led.svg", document.to_resvg_svg(Palette::Light)?)?;
    print!("{}", board.dsl);
    Ok(())
}
```

<!-- schemd-output -->

```text
resistor:R1 "330" at (120, 120) #amber [orientation=down]
diode:D1 "Green" at (120, 320) #blue [orientation=down type=led]
power:p5V "+5V" at (120, 30) #blue [type=positive]
ground:GND at (120, 480) #slate

p5V.in -> R1.in #blue [ortho net=p5V]
D1.anode -> R1.out #amber [ortho]
GND.in -> D1.cathode #slate [ortho]
```

Las referencias como `R1` son los ID de los componentes, y los valores son sus etiquetas. Los símbolos de alimentación y tierra de KiCad se han convertido en componentes `power` y `ground`. Un ID no puede contener el signo más, de modo que `+5V` se escribe allí como `p5V` y conserva su nombre en la etiqueta.

<!-- /schemd-section -->

<!-- schemd-section: id=checked; title=Lo que se ha comprobado -->

Antes de devolver el resultado, el importador compila el código fuente y compara sus redes con las del esquema. Si difieren, usted recibe un error y ningún código fuente. `verified` es true cuando se hizo esta comparación.

Los símbolos son los de schemd y tienen un aspecto distinto de los de KiCad. No se importan los textos, las líneas gráficas ni el marco de la página.

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Siguientes pasos -->

- [Lo que se lee](/docs/kicad/latest/import) enumera los símbolos conocidos y lo que ocurre con los demás.
- [Disposición](/docs/kicad/latest/arrangement) trata las posiciones y las separaciones.
- [Netlist y línea de órdenes](/docs/kicad/latest/netlist-and-cli) explica el archivo `.net` y el programa para scripts.

No existe exportación a `.kicad_sch`. Conserve el proyecto de KiCad como original e impórtelo de nuevo cuando cambie.

<!-- /schemd-section -->
