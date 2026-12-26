<!-- schemd-doc: id=netlist-and-cli; label=Netzliste und Kommandozeile; title=Schreiben Sie eine KiCad-Netzliste und nutzen Sie das Programm; summary=Exportieren Sie eine Zeichnung als .net-Datei für KiCad, und importieren oder exportieren Sie Dateien mit dem Programm schemd-kicad.; category=Anleitungen; order=40 -->

Eine KiCad-Netzliste nennt die Bauteile einer Schaltung und die Pins an jedem Netz. Andere Programme können sie lesen, um eine Zeichnung mit einer Platine zu vergleichen. Das Crate schreibt diese Datei aus jedem schemd-Quelltext, ob er aus KiCad stammt oder nicht.

<!-- schemd-section: id=netlist; title=Netzliste exportieren -->

```rust
use schemd_kicad::export_kicad_netlist;

const SOURCE: &str = r#"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    print!("{}", export_kicad_netlist(SOURCE)?);
    Ok(())
}
```

<!-- schemd-output -->

```kicad
(export (version "E")
  (design
    (source "Engineering schematic")
    (tool "schemd-kicad 0.1.0")
  )
  (components
    (comp (ref "R1")
      (value "10 k")
      (libsource (lib "schemd") (part "resistor"))
    )
    (comp (ref "C1")
      (value "100 nF")
      (libsource (lib "schemd") (part "capacitor"))
    )
  )
  (nets
    (net (code "1") (name "OUT")
      (node (ref "R1") (pin "out") (pinfunction "out"))
      (node (ref "C1") (pin "in") (pinfunction "in"))
    )
  )
)
```

Haben Sie den Quelltext bereits kompiliert, übergeben Sie das Dokument an `export_kicad_netlist_document` und vermeiden so eine zweite Kompilierung.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Was die Netzliste nicht enthält -->

Die Pins tragen die Anschlussnamen von schemd, etwa `in` und `out`, wo eine KiCad-Bibliothek Nummern hat. Auch Footprints fehlen. Die Datei ist deshalb für Vergleiche und für Ihre eigenen Werkzeuge gedacht. Eine Platine braucht beides, beginnen Sie sie also in KiCad.

<!-- /schemd-section -->

<!-- schemd-section: id=install; title=Programm installieren -->

```sh
cargo install schemd-kicad --version 0.1.0 --features cli --locked
```

Es hat zwei Befehle, `import` und `export-netlist`.

<!-- /schemd-section -->

<!-- schemd-section: id=commands; title=Dateien umwandeln -->

<!-- schemd-file: rc.schemd -->

```schemd bounds="auto" title="RC pair"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
```

<!-- schemd-run: schemd-kicad -->

```sh
schemd-kicad export-netlist rc.schemd -o rc.net
grep -c "(node" rc.net
```

<!-- schemd-output -->

```text
2
```

Bei einem Schaltplan schreiben Sie den Quelltext in eine Datei und zeichnen ihn mit dem Programm `schemd` aus [`schemd-core`](/docs/rust/latest/cli):

```sh
schemd-kicad import board.kicad_sch --title "Main board" -o board.schemd
schemd board.schemd -o board.svg
```

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Optionen -->

| Option                        | Bedeutung                                                |
| ----------------------------- | -------------------------------------------------------- |
| `--strict`                    | Lehnt Unterblätter und Symbole ohne eigenes Bauteil ab   |
| `--layout <preserve or auto>` | Behält die Positionen oder lässt sie weg                 |
| `--scale <NUMBER>`            | Einheiten je Millimeter, standardmäßig 10                |
| `--standard <ieee or iec>`    | Die verwendeten Symbole                                  |
| `--title <TITLE>`             | Ersetzt den Titel des Blatts                             |
| `--no-verify`                 | Überspringt den Vergleich der Verbindungen               |
| `-o`, `--output`              | Schreibt in eine Datei. Standard ist die Standardausgabe |

Alle außer `-o` gehören zu `import`. Das Programm liest die Standardeingabe, wenn keine Datei angegeben ist.

<!-- /schemd-section -->

<!-- schemd-section: id=scripts; title=Zeichnung aktuell halten -->

Warnungen gehen in die Standardfehlerausgabe. Der Exit-Status ist 1, wenn die Umwandlung fehlgeschlagen ist. Importieren Sie den Schaltplan in einem CI-Job erneut, und vergleichen Sie das Ergebnis mit der eingecheckten Datei:

```sh
schemd-kicad import board.kicad_sch -o /tmp/board.schemd
diff board.schemd /tmp/board.schemd
```

`diff` endet mit einem Fehler, wenn sich der Schaltplan geändert hat und seine Zeichnung nicht.

<!-- /schemd-section -->
