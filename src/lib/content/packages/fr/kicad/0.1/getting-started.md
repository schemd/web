<!-- schemd-doc: id=getting-started; label=Premier import; title=Convertissez un schéma KiCad en schemd; summary=Ajoutez le crate schemd-kicad, importez un fichier .kicad_sch, dessinez-le en SVG et écrivez une netlist KiCad.; category=Guides; order=10 -->

Le crate `schemd-kicad` lit un schéma enregistré par KiCad 6, 7, 8 ou 9 et en renvoie la source schemd. Le résultat peut figurer dans un README ou un manuel, où son texte se relit comme toute autre modification. KiCad lui-même n’est pas nécessaire.

<!-- schemd-section: id=install; title=Ajouter les crates -->

Rust 1.85 ou une version ultérieure est requis. `schemd-core` compile la source que renvoie l’import.

```sh
cargo add schemd-kicad@0.1.0 schemd-core@0.2.1
```

<!-- /schemd-section -->

<!-- schemd-section: id=import; title=Importer et dessiner un schéma -->

Ce programme lit un petit schéma avec une résistance et une LED. KiCad écrit le même format, avec plus de détails pour chaque symbole. Dans votre propre programme, lisez le fichier avec `std::fs::read_to_string("board.kicad_sch")`.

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

Les références comme `R1` sont les ID des composants, et les valeurs sont leurs étiquettes. Les symboles d’alimentation et de masse de KiCad sont devenus des composants `power` et `ground`. Un ID ne peut pas contenir de signe plus, `+5V` s’y écrit donc `p5V` et garde son nom dans l’étiquette.

<!-- /schemd-section -->

<!-- schemd-section: id=checked; title=Ce qui a été vérifié -->

Avant de répondre, l’import compile la source et compare ses réseaux à ceux du schéma. S’ils diffèrent, vous recevez une erreur et aucune source. `verified` vaut true lorsque cette comparaison a eu lieu.

Les symboles sont ceux de schemd et diffèrent de ceux de KiCad. Les textes, les lignes graphiques et le cadre de la page ne sont pas importés.

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Étapes suivantes -->

- [Ce qui est lu](/docs/kicad/latest/import) énumère les symboles connus et le sort des autres.
- [Disposition](/docs/kicad/latest/arrangement) traite des positions et des espacements.
- [Netlist et ligne de commande](/docs/kicad/latest/netlist-and-cli) présente le fichier `.net` et le programme pour les scripts.

Il n’y a pas d’export vers `.kicad_sch`. Gardez le projet KiCad comme original, et importez-le de nouveau lorsqu’il change.

<!-- /schemd-section -->
