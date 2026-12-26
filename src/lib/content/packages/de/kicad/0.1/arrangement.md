<!-- schemd-doc: id=arrangement; label=Anordnung; title=Anordnung behalten oder ändern; summary=Behalten Sie die Positionen aus KiCad, oder lassen Sie den Compiler die Bauteile platzieren, passen Sie den Maßstab an und verstehen Sie die anschließende Prüfung.; category=Anleitungen; order=30 -->

Schaltpläne werden oft mit Sorgfalt angeordnet, daher behält der Import die Positionen standardmäßig bei. Die Leitungen sind die Ausnahme. Der Compiler verlegt sie neu, und eine Ecke, die Sie in KiCad gezeichnet haben, wird nicht übernommen.

<!-- schemd-section: id=modes; title=Zwei Modi -->

| `layout`               | Positionen                                                            |
| ---------------------- | --------------------------------------------------------------------- |
| `LayoutMode::Preserve` | Die aus KiCad, multipliziert mit `scale`. Das ist der Standard        |
| `LayoutMode::Auto`     | Keine im Quelltext. Der Compiler platziert die Bauteile beim Zeichnen |

Wählen Sie `Auto` für eine kleine Schaltung, deren Bauteile auf der KiCad-Seite weit auseinanderliegen. Der Quelltext ist dann auch kürzer und leichter von Hand zu bearbeiten.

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

<!-- schemd-section: id=scale; title=Der Maßstab -->

KiCad misst in Millimetern, schemd in Zeichnungseinheiten. Beim Standardwert 10 für `scale` entspricht ein Millimeter 10 Einheiten. Die Symbole von schemd sind im Verhältnis größer als die von KiCad, sodass sich eng stehende Bauteile überlappen könnten. Der Import geht in zwei Schritten damit um:

1. Lägen die beiden nächsten Bauteile weniger als 120 Einheiten auseinander, wird der Maßstab erhöht, bis das nicht mehr der Fall ist, höchstens auf das Vierfache.
2. Passt die Zeichnung noch immer nicht, wird sie mit dem 1,5-fachen Maßstab erneut versucht, bis zu drei weitere Male.

Ein größerer `scale` lässt mehr Platz für Beschriftungen. Der zweite Schritt braucht die unten beschriebene Prüfung und entfällt, wenn Sie diese abschalten.

Endet der Import mit einem Geometriefehler, liegen zwei Bauteile in KiCad zu dicht beieinander, oder eine Leitung findet keinen Weg. Verschieben Sie die Bauteile dort, oder verwenden Sie `LayoutMode::Auto`.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Symbole und Titel -->

`standard: Standard::Iec` zeichnet Widerstände und andere Bauteile mit IEC-Symbolen, die viele europäische KiCad-Nutzer erwarten. Der `title` ersetzt den Titel im Schriftfeld des Blatts. Beide werden in den Quelltext geschrieben.

<!-- /schemd-section -->

<!-- schemd-section: id=verification; title=Prüfung der Verbindungen -->

Der kompilierte Quelltext muss dieselben Netze haben wie der Schaltplan. So werden ein Fehler im Import oder ein Bauteil auf einer Leitung erkannt. `verify_topology: false` überspringt die Prüfung und gibt den Quelltext mit `verified: false` zurück.

Überspringen Sie sie nur, um einen fehlschlagenden Schaltplan zu untersuchen. Der Quelltext kann dann Fehler enthalten, und Sie können ihn kompilieren, um zu sehen, wo sie sind.

<!-- /schemd-section -->
