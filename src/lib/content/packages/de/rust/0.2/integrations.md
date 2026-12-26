<!-- schemd-doc: id=integrations; label=Typst, mdBook und andere; title=Verwenden Sie das Crate in anderen Werkzeugen; summary=Zeichnen Sie schemd-Schaltungen in Typst und mdBook, in Build-Skripten und Webservern, als PNG-Dateien und über WebAssembly im Browser.; category=Anleitungen; order=60 -->

Das Repository des Crates enthält Adapter für Typst, mdBook und den Browser. Sie sind nicht auf crates.io veröffentlicht, deshalb bauen Sie sie aus einer Kopie des Repositorys. Die übrigen Beispiele auf dieser Seite verwenden das Crate direkt.

```sh
git clone --branch v0.2.1 --depth 1 https://github.com/schemd/core-rs
```

<!-- schemd-section: id=typst; title=Typst -->

Das Typst-Plugin ist eine WebAssembly-Datei mit einem kleinen Typst-Modul. Bauen Sie es einmal:

```sh
cd core-rs/integrations/typst-plugin
rustup target add wasm32-unknown-unknown
cargo build --target wasm32-unknown-unknown --release
```

`lib.typ` im selben Ordner lädt die Datei von dem Ort, an den Cargo sie schreibt. Importieren Sie es über seinen Pfad, und übergeben Sie `schemd` einen Raw-Block:

````text
#import "core-rs/integrations/typst-plugin/lib.typ": schemd

#schemd(
  fence: "schemd title=\"Pull-up\" standard=\"iec\"",
  palette: "light",
  ```schemd
  power:VCC "3.3 V" at (100, 80) #rose
  resistor:R1 "10 k" at (100, 200) #amber [orientation=down]
  VCC.in -> R1.in #rose
  ```,
)
````

Typst setzt die Zeichnung als Vektorbild ein, und ihr Text bleibt in jeder Größe scharf.

<!-- /schemd-section -->

<!-- schemd-section: id=mdbook; title=mdBook -->

Der Präprozessor ersetzt jeden `schemd`-Codeblock in einem Buch durch sein SVG, während das Buch gebaut wird. Installieren Sie ihn aus dem Repository:

```sh
cd core-rs/integrations/mdbook-schemd
cargo install --path . --locked
```

Ergänzen Sie dann eine Tabelle in `book.toml`:

```toml
[preprocessor.schemd]
```

Leser brauchen kein Skript, weil die Seiten die Zeichnungen bereits enthalten. Ein Fehler in einer Zeichnung hält den Build mit einem Fehlerbericht an. Der Präprozessor läuft nur für die HTML-Ausgabe.

<!-- /schemd-section -->

<!-- schemd-section: id=build-script; title=Ein Cargo-Build-Skript -->

Eine Bibliothek kann ihre Zeichnungen beim Bauen kompilieren und das SVG einbinden. Tragen Sie das Crate unter `[build-dependencies]` ein und schreiben Sie dieses `build.rs`:

```rust
use schemd_core::{Compiler, Palette};
use std::{env, fs, path::Path};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Cargo sets OUT_DIR for a build script. The fallback lets you run the program by hand.
    let out = env::var("OUT_DIR").unwrap_or_else(|_| ".".to_owned());
    println!("cargo::rerun-if-changed=diagrams");

    let mut compiler = Compiler::default();
    if Path::new("diagrams").is_dir() {
        for entry in fs::read_dir("diagrams")? {
            let path = entry?.path();
            let source = fs::read_to_string(&path)?;
            let document = compiler
                .compile(&source)
                .map_err(|error| format!("{}\n{}", path.display(), error.render_report(&source)))?;
            let name = path.with_extension("svg");
            let target = Path::new(&out).join(name.file_name().unwrap());
            fs::write(target, document.to_resvg_svg(Palette::Light)?)?;
        }
    }
    Ok(())
}
```

In der Bibliothek ist `include_str!(concat!(env!("OUT_DIR"), "/filter.svg"))` die fertige Zeichnung, bereit für einen Dokumentationskommentar oder eine Webseite.

<!-- /schemd-section -->

<!-- schemd-section: id=server; title=Ein Webserver -->

Eine Zeichnung zu kompilieren ist eine gewöhnliche Berechnung, die sich aus jedem Framework aufrufen lässt. Die folgende Funktion ist alles, was ein Handler braucht. Sie gibt einen Status und einen Body zurück.

```rust
use schemd_core::{Compiler, Limits, Options, Palette};

fn draw(source: &str) -> (u16, String) {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 200,
            connections: 400,
            svg_output_bytes: 1_000_000,
            work: 1_000_000,
            ..Limits::default()
        },
        ..Options::default()
    };
    let mut compiler = Compiler::default();
    let result = compiler
        .compile_with(source, options)
        .and_then(|document| document.to_resvg_svg(Palette::Light));
    match result {
        Ok(svg) => (200, svg),
        Err(error) => (422, error.to_string()),
    }
}

fn main() {
    let (status, body) = draw(r#"resistor:R1 "1 k" at (100, 100) #amber"#);
    println!("{status} {}", &body[..4]);
    let (status, body) = draw("resistor:R1");
    println!("{status} {body}");
}
```

<!-- schemd-output -->

```text
200 <svg
422 line 1 (option/missing-color) missing color
```

Senden Sie das SVG mit dem Typ `image/svg+xml`. In einem asynchronen Framework rufen Sie die Funktion dort auf, wo blockierende Arbeit erlaubt ist, etwa mit `spawn_blocking` in Tokio.

<!-- /schemd-section -->

<!-- schemd-section: id=png; title=PNG-Bilder -->

Die Ausgabe von `to_resvg_svg` ist für `resvg` gemacht. Dessen Programm wandelt die Datei in ein PNG um:

```sh
cargo install resvg
schemd filter.schemd -o filter.svg
resvg --zoom 2 filter.svg filter.png
```

Beschriftungen verwenden die Schriften des Rechners. Hat ein Server keine, geben Sie `resvg` eine Schrift an, sonst fehlt der Text im Bild.

<!-- /schemd-section -->

<!-- schemd-section: id=browser; title=Der Browser -->

Zu jedem Release gehört ein WebAssembly-Build, `schemd_browser.wasm`, und `browser.json` mit dessen Größe und SHA-256-Prüfsumme. Das Modul importiert nichts. Es tauscht Texte mit vorangestellter Länge über seinen Speicher aus, in einem Format, das die [README des Adapters](https://github.com/schemd/core-rs/tree/main/integrations/web) beschreibt.

Der [Playground](/playground) dieser Website kann das Modul neben dem npm-Compiler ausführen. Für eine eigene Webseite ist das npm-Paket einfacher, sofern Sie nicht im Browser und auf einem Rust-Server dieselbe Engine brauchen.

<!-- /schemd-section -->
