<!-- schemd-doc: id=diagnostics; label=Diagnosen; title=Melden Sie Fehler im Quelltext; summary=Lesen Sie die Felder von schemd_core::Error, geben Sie einen Bericht mit der fehlerhaften Zeile aus, sammeln Sie mehrere Fehler auf einmal und setzen Sie Grenzen.; category=Anleitungen; order=40 -->

Alle Funktionen, die fehlschlagen können, geben `schemd_core::Error` zurück. Der Typ implementiert `std::error::Error`, sodass `?` in Ihren eigenen Funktionen funktioniert. Wer die Zeichnung geschrieben hat, ist mit dem folgenden Bericht besser bedient, denn er zeigt die Zeile im Quelltext.

<!-- schemd-section: id=report; title=Bericht ausgeben -->

```rust
const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitr:C1 "1 uF" at (260, 100) #cyan
R1.out -> C1.in #amber"#;

fn main() {
    if let Err(error) = schemd_core::compile(SOURCE) {
        println!("{error}\n");
        print!("{}", error.render_report(SOURCE));
    }
}
```

<!-- schemd-output -->

```text
line 2:1 (reference/unknown-kind) unknown component kind 'capacitr'

error[reference/unknown-kind]: unknown component kind 'capacitr'
 --> line 2:1
  |
2 | capacitr:C1 "1 uF" at (260, 100) #cyan
  | ^^^^^^^^
 = hint: did you mean 'capacitor'?
```

<!-- /schemd-section -->

<!-- schemd-section: id=fields; title=Felder eines Fehlers -->

| Feld                   | Inhalt                                                             |
| ---------------------- | ------------------------------------------------------------------ |
| `code`                 | Eine von neun Gruppen, etwa `Code::Reference` oder `Code::Routing` |
| `subcode`              | Der genaue Fall, etwa `Subcode::InvalidPort`                       |
| `line`                 | Zeile im Quelltext ab 1, oder 0, wenn der Fehler keine Zeile hat   |
| `column`, `end_column` | Anfang und Ende in dieser Zeile, soweit bekannt                    |
| `message`              | Was falsch ist                                                     |
| `hint`                 | Was zu schreiben ist, soweit der Compiler es erkennen kann         |

Unterscheiden Sie in einem Programm nach `subcode`, da sich der Wortlaut der Meldungen ändern kann. Beide Enums können in einer späteren Version neue Werte erhalten, weshalb Rust für sie einen Zweig `_` verlangt. `as_str` gibt die Namen zurück, die das npm-Paket verwendet.

<!-- /schemd-section -->

<!-- schemd-section: id=several; title=Mehrere Fehler sammeln -->

`compile` hält beim ersten Fehler an. `diagnose` macht weiter und gibt alle Fehler zurück, die sich in einem Durchgang finden lassen, oder eine leere Liste, wenn die Zeichnung kompiliert.

```rust
use schemd_core::{Compiler, Options, render_diagnostics};

const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 at (260, 100) #cyan [type=polarised]
R1.out -> C2.in #amber"#;

fn main() {
    let mut compiler = Compiler::default();
    let errors = compiler.diagnose(SOURCE, Options::default());
    for error in &errors {
        println!("{} {}", error.line, error.subcode.as_str());
    }
    println!();
    print!("{}", render_diagnostics(SOURCE, &errors));
}
```

<!-- schemd-output -->

```text
2 malformed-option
3 unknown-component

error[option/malformed-option]: invalid value 'polarised' for capacitor option 'type'
 --> line 2:1
  |
2 | capacitor:C1 at (260, 100) #cyan [type=polarised]
  | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'polarized'? valid values: fixed, variable, polarized

error[reference/unknown-component]: unknown component 'C2'
 --> line 3:1
  |
3 | R1.out -> C2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
```

Enthält der Quelltext Teilschaltungen, gibt `diagnose` nur den ersten Fehler zurück. Korrigieren Sie ihn und rufen Sie die Funktion erneut auf.

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Verdeckte Beschriftungen -->

Eine Beschriftung auf einer Leitung ist kein Fehler, aber schwer zu lesen. `check_label_overlaps` listet diese Fälle auf und nennt eine freie Seite, wo es sie gibt.

```rust
const SOURCE: &str = r#"
port:IN "Input" at (80, 100) #blue
capacitor:C1 "100 nF" at (240, 200) #cyan [orientation=down]
ground:G1 at (240, 340) #slate
IN.out -> C1.in #blue [ortho]
C1.out -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let overlaps = document.check_label_overlaps();
    println!("{}", overlaps.len());
    for overlap in overlaps {
        let id = document.components()[overlap.component].id;
        println!("{id}: {:?}", overlap.suggested_label_pos);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
3
C1: Some("left")
C1: Some("left")
G1: Some("bottom")
```

Schreiben Sie den Vorschlag als `[label-pos=...]` in den Quelltext. `check_annotation_overlaps` führt die Bauteile, Beschriftungen und Leitungen auf, die unter einer Spannungs- oder Stromreferenz liegen. Verschieben Sie eine solche Referenz mit `[side=...]`.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Grenzen für fremde Texte -->

`Options::limits` begrenzt den Aufwand für eine Zeichnung. Die Standardwerte passen für Ihre eigenen Dateien, bis zu 100.000 Bauteile und 512 Spannungs- und Stromreferenzen. Setzen Sie in einem öffentlichen Dienst deutlich niedrigere Werte.

```rust
use schemd_core::{Compiler, Limits, Options};

fn main() {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 1,
            connections: 400,
            ..Limits::default()
        },
        ..Options::default()
    };
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (260, 100) #amber";
    let mut compiler = Compiler::default();
    if let Err(error) = compiler.compile_with(source, options) {
        println!("{error}");
    }
}
```

<!-- schemd-output -->

```text
line 2 (limit/other) component limit
```

Das Crate enthält keinen `unsafe`-Code, liest keine Dateien und öffnet keine Verbindungen.

<!-- /schemd-section -->
