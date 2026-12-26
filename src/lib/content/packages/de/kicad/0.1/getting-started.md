<!-- schemd-doc: id=getting-started; label=Erster Import; title=Übernehmen Sie einen KiCad-Schaltplan in schemd; summary=Fügen Sie das Crate schemd-kicad hinzu, importieren Sie eine .kicad_sch-Datei, zeichnen Sie sie als SVG und schreiben Sie eine KiCad-Netzliste.; category=Anleitungen; order=10 -->

Das Crate `schemd-kicad` liest einen Schaltplan, den KiCad 6, 7, 8 oder 9 gespeichert hat, und gibt schemd-Quelltext dafür zurück. Das Ergebnis kann in einer README oder einem Handbuch stehen, wo sich sein Text wie jede andere Änderung prüfen lässt. KiCad selbst wird nicht gebraucht.

<!-- schemd-section: id=install; title=Crates hinzufügen -->

Erforderlich ist Rust 1.85 oder neuer. `schemd-core` kompiliert den Quelltext, den der Import zurückgibt.

```sh
cargo add schemd-kicad@0.1.0 schemd-core@0.2.1
```

<!-- /schemd-section -->

<!-- schemd-section: id=import; title=Schaltplan importieren und zeichnen -->

Dieses Programm liest einen kleinen Schaltplan mit einem Widerstand und einer LED. KiCad schreibt dasselbe Format, mit mehr Angaben zu jedem Symbol. In Ihrem eigenen Programm lesen Sie die Datei mit `std::fs::read_to_string("board.kicad_sch")`.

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

Referenzen wie `R1` sind die IDs der Bauteile, und die Werte sind ihre Beschriftungen. Aus den Versorgungs- und Massesymbolen von KiCad sind die Bauteile `power` und `ground` geworden. Eine ID darf kein Pluszeichen enthalten, `+5V` heißt dort deshalb `p5V` und behält seinen Namen in der Beschriftung.

<!-- /schemd-section -->

<!-- schemd-section: id=checked; title=Was geprüft wurde -->

Vor der Rückgabe kompiliert der Import den Quelltext und vergleicht dessen Netze mit denen des Schaltplans. Bei einem Unterschied erhalten Sie einen Fehler und keinen Quelltext. `verified` ist true, wenn dieser Vergleich stattgefunden hat.

Die Symbole sind die von schemd und sehen anders aus als die von KiCad. Texte, grafische Linien und der Blattrahmen werden nicht importiert.

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Nächste Schritte -->

- [Was gelesen wird](/docs/kicad/latest/import) nennt die bekannten Symbole und was mit anderen geschieht.
- [Anordnung](/docs/kicad/latest/arrangement) behandelt Positionen und Abstände.
- [Netzliste und Kommandozeile](/docs/kicad/latest/netlist-and-cli) beschreibt die `.net`-Datei und das Programm für Skripte.

Einen Export nach `.kicad_sch` gibt es nicht. Behalten Sie das KiCad-Projekt als Original, und importieren Sie es erneut, wenn es sich ändert.

<!-- /schemd-section -->
