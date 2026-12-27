<!-- schemd-doc: id=editing; label=Bearbeiten und Wiederherstellen; title=Ändern Sie Quelltext aus einem Programm; summary=Wenden Sie Änderungen an, die Kommentare erhalten, schreiben Sie Positionen im Text fest, formatieren Sie eine Zeichnung und lesen Sie den Quelltext aus einem SVG zurück.; category=Anleitungen; order=80 -->

Ein Programm, das eine Zeichnung ändert, sollte die übrigen Zeilen in Ruhe lassen. `patch_source` arbeitet am Text selbst, sodass Kommentare, Abstände und die Reihenfolge der Zeilen erhalten bleiben.

<!-- schemd-section: id=patch; title=Änderungen anwenden -->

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

Die weiteren Änderungen sind `Move`, `RemoveComponent` und `RemoveConnection`. Sie werden der Reihe nach angewendet, und schlägt eine fehl, kommt ein Fehler ohne neuen Text zurück. Kompilieren Sie das Ergebnis vor dem Speichern, denn auch eine gültige Änderung kann eine Zeichnung ergeben, die nicht kompiliert, etwa wenn sie ein Bauteil auf ein anderes verschiebt. `RemoveComponent` mit `remove_connections` entfernt auch die Spannungs- und Stromreferenzen des Bauteils, und `RemoveConnection` entfernt die Ströme, die der Verbindung folgen.

<!-- /schemd-section -->

<!-- schemd-section: id=materialize; title=Positionen in den Text schreiben -->

Bauteile ohne Koordinaten platziert der Compiler. `materialize_placements` schreibt diese Positionen in den Quelltext, damit sie sich nicht mehr ändern, wenn ein Bauteil hinzukommt. Mit `true` als zweitem Argument werden auch relative Positionen ersetzt.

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

<!-- schemd-section: id=format; title=Zeichnung formatieren -->

`format` schreibt die ganze Zeichnung neu in der Standardform, und zwar so, wie der Compiler sie verstanden hat. Zwei Quelltexte mit derselben Bedeutung ergeben denselben Text. Kommentare gehen verloren. Relative Positionen werden zu Koordinaten und Teilschaltungen zu ihren Bauteilen. Verwenden Sie es für die Ausgabe eines Programms, und `patch_source` für Dateien, die Menschen schreiben.

<!-- /schemd-section -->

<!-- schemd-section: id=recover; title=Quelltext aus einem SVG zurücklesen -->

Ein SVG im Modus full enthält die Angaben, die zum Wiederaufbau seines Quelltexts nötig sind. `parse_schematic_svg` liest sie in `components`, `connections` und `annotations` ein und nennt in `lost`, was das SVG nicht enthält.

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

Das funktioniert auch mit einem SVG aus dem npm-Paket. Mit der Ausgabe von `to_resvg_svg` geht es nicht, weil sie keine solchen Daten hat.

<!-- /schemd-section -->
