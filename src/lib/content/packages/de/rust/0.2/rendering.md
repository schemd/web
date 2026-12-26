<!-- schemd-doc: id=rendering; label=SVG und Druck; title=Wählen Sie die SVG-Ausgabe; summary=Schreiben Sie ein eigenständiges SVG für Druck und Bilder oder eine Abbildung für Webseiten, mit eigenen Farben und zugänglichem Text.; category=Anleitungen; order=30 -->

Ein Dokument lässt sich auf zwei Arten als SVG schreiben. `to_resvg_svg` ergibt ein Bild mit festen Farben für jedes Programm, das SVG liest. `render` ergibt die Abbildung des npm-Pakets, deren Farben dem Theme einer Webseite folgen können.

<!-- schemd-section: id=standalone; title=Ein Bild mit festen Farben -->

`to_resvg_svg` nimmt eine Palette entgegen. Die Ausgabe enthält weder Stylesheet noch CSS-Variablen oder Skripte und funktioniert daher mit `resvg`, PDF-Werkzeugen und strengen Content Security Policies.

```rust
use schemd_core::Palette;

const SOURCE: &str = r#"resistor:R1 "10 k\Omega" at (120, 100) #amber"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let document = schemd_core::compile(SOURCE)?;
    std::fs::write("light.svg", document.to_resvg_svg(Palette::Light)?)?;
    std::fs::write("dark.svg", document.to_resvg_svg(Palette::Dark)?)?;

    let print = Palette::Custom(&[
        ("surface", "#ffffff"),
        ("ink", "#000000"),
        ("amber", "#000000"),
    ]);
    let svg = document.to_resvg_svg(print)?;
    assert!(!svg.contains("var(") && !svg.contains("<style"));
    println!("{} colours in the light palette", Palette::Light.entries().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
9 colours in the light palette
```

Eine Palette hat `surface` für den Hintergrund, `ink` für Text und einen Eintrag für jeden Farbnamen. Lassen Sie `surface` weg, wenn das Bild durchsichtig sein soll. Ein Name, der in Ihrer Palette fehlt, verwendet `ink`.

Für ein PNG übergeben Sie das SVG an das Crate oder das Programm `resvg`. Dieses Crate zeichnet keine Pixel.

<!-- /schemd-section -->

<!-- schemd-section: id=figure; title=Eine Abbildung für eine Webseite -->

`render` nimmt `RenderOptions` entgegen, deren `mode` festlegt, was enthalten ist:

| Modus               | Inhalt                                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `Mode::Static`      | Die kleinste Ausgabe. Die Farben kommen aus CSS-Variablen, die die Seite definiert                                           |
| `Mode::EmbeddedCss` | Dasselbe mit einem style-Element, das die Farben für helle und dunkle Themes definiert                                       |
| `Mode::Full`        | Zusätzlich `data-`-Attribute an jedem Bauteil, Anschluss und jeder Leitung. Der Quelltext lässt sich daraus wiederherstellen |

```rust
use schemd_core::{Mode, RenderOptions};

const SOURCE: &str = r#"
port:A "In" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
A.out -> R1.in #blue
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let figure = document.render(RenderOptions {
        mode: Mode::Full,
        id_prefix: "bias",
        description: Some("An input port connected to a one kilohm resistor."),
        ..RenderOptions::default()
    })?;
    println!("{}", &figure[..figure.find('>').unwrap() + 1]);
    println!("{}", figure.matches("data-node-id=").count());
    println!("{}", figure.matches("data-wire-source=").count());
    Ok(())
}
```

<!-- schemd-output -->

```text
<figure class="schematic-frame" data-schematic>
2
1
```

Die CSS-Variablen und `data-`-Attribute sind dieselben wie im npm-Paket. [Ausgabemodi](/docs/latest/output-modes) beschreibt sie.

<!-- /schemd-section -->

<!-- schemd-section: id=ids; title=IDs und Beschreibungen -->

Zwei Zeichnungen auf einer Seite brauchen verschiedene IDs für ihre Titel und Marker. Standardmäßig entsteht das Präfix aus dem Inhalt der Zeichnung, sodass nur zwei gleiche Zeichnungen es teilen. Setzen Sie in diesem Fall `id_prefix`.

`description` wird von Screenreadern vorgelesen. Fehlt der Text, schreibt das Crate einen aus den Netzen. Der Titel stammt aus `Options::title` und sollte die Schaltung benennen.

<!-- /schemd-section -->

<!-- schemd-section: id=size; title=Große Ausgaben -->

`render_resvg_into` schreibt in einen vorhandenen `String` und vermeidet so eine neue Speicherbelegung für jede Zeichnung. `Limits::svg_output_bytes` hält eine Zeichnung an, deren SVG zu groß würde. Ein Server, der Texte seiner Nutzer kompiliert, sollte den Wert herabsetzen, ebenso die Grenzen für Bauteile und Verbindungen.

<!-- /schemd-section -->
