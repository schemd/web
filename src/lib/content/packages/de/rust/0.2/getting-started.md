<!-- schemd-doc: id=getting-started; label=Erstes Diagramm; title=Zeichnen Sie eine Schaltung aus Rust; summary=Fügen Sie das Crate schemd-core hinzu, kompilieren Sie eine Schaltung zur Laufzeit oder aus einer Datei und schreiben Sie ein SVG, das kein Stylesheet braucht.; category=Anleitungen; order=10 -->

`schemd-core` ist der in Rust geschriebene schemd-Compiler. Er liest dieselbe Sprache wie das npm-Paket und zeichnet dieselben Diagramme, ohne Node.js und ohne ein weiteres Crate. Verwenden Sie ihn in einem Kommandozeilenwerkzeug, einem Dokumentationsgenerator oder einem Server in Rust.

<!-- schemd-section: id=install; title=Crate hinzufügen -->

Erforderlich ist Rust 1.85 oder neuer.

```sh
cargo add schemd-core@0.2.1
```

Die SVG-Ausgabe ist ein Standard-Feature. Brauchen Sie nur die Netze und Positionen, schalten Sie es mit `--no-default-features` ab und erhalten eine kleinere Bibliothek.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Zeichnung kompilieren und speichern -->

Legen Sie die Zeichnung in einer eigenen Datei ab, `diagram.schemd`:

<!-- schemd-file: diagram.schemd -->

```schemd bounds="auto" title="Voltage divider"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k\Omega" at (260, 100) #amber
resistor:R2 "4.7 k\Omega" at (400, 200) #amber [orientation=down label-pos=left]
ground:G1 at (400, 340) #slate [label-pos=bottom]

V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #emerald [ortho net=OUT]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
```

```rust
use schemd_core::{Compiler, Options, Palette};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = std::fs::read_to_string("diagram.schemd")?;
    let options = Options {
        title: "Voltage divider",
        ..Options::default()
    };

    let mut compiler = Compiler::default();
    let document = compiler.compile_with(&source, options)?;
    std::fs::write("diagram.svg", document.to_resvg_svg(Palette::Light)?)?;

    let sheet = document.sheet();
    println!("{} parts, {} nets", document.components().len(), document.nets().len());
    println!("{} by {}", sheet.width, sheet.height);
    Ok(())
}
```

<!-- schemd-output -->

```text
4 parts, 3 nets
435 by 394
```

In `diagram.svg` stehen die Farben fest. Die Datei sieht deshalb in einem Browser, einem PDF-Werkzeug und einem Bildbetrachter gleich aus.

<!-- /schemd-section -->

<!-- schemd-section: id=borrow; title=Was das Dokument ausleiht -->

Ein `Document` verweist auf den Text, aus dem es kompiliert wurde, und auf den `Compiler`. Namen und Beschriftungen sind Ausschnitte dieses Texts, kopiert wird nichts. Der Quelltext muss daher so lange bestehen wie das Dokument, und ein Compiler hält jeweils ein Dokument.

Verwenden Sie den Compiler für viele Zeichnungen wieder, da er seinen Speicher dazwischen behält. In einem Programm mit mehreren Threads geben Sie jedem Thread einen eigenen.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Optionen aus einem Markdown-Codeblock -->

Kommen die Zeichnungen aus Markdown, liest `parse_fence` die Einstellungen aus der ersten Zeile des Codeblocks.

```rust
use schemd_core::{Compiler, parse_fence};

fn main() -> Result<(), schemd_core::Error> {
    let options = parse_fence(r#"schemd title="Bias resistor" standard="iec" bounds="400x240""#)?;
    let mut compiler = Compiler::default();
    let document =
        compiler.compile_with(r#"resistor:R1 "10 k" at (200, 120) #amber"#, options)?;

    println!("{}", document.title());
    println!("{:?}", document.components()[0].option("standard"));
    Ok(())
}
```

<!-- schemd-output -->

```text
Bias resistor
Some("iec")
```

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Wie es weitergeht -->

- [Typisierter Builder](/docs/rust/latest/builder) erzeugt eine Schaltung ohne schemd-Text.
- [SVG und Druck](/docs/rust/latest/rendering) erklärt die Arten der Ausgabe.
- [Diagnosen](/docs/rust/latest/diagnostics) zeigt, wie Sie Fehler im Quelltext melden.

Die Sprache ist in der [Dokumentation des npm-Pakets](/docs/latest/overview) beschrieben. Sie gilt für beide Compiler, mit Ausnahme der Punkte unter [Unterschiede](/docs/rust/latest/differences).

<!-- /schemd-section -->
