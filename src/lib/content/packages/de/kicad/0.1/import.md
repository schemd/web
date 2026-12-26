<!-- schemd-doc: id=import; label=Was gelesen wird; title=Was der KiCad-Import liest; summary=Die Dateien, Leitungen, Labels und Symbole, die import_kicad_sch versteht, das Bauteil zu jedem Symbol und was der strenge Modus ablehnt.; category=Anleitungen; order=20 -->

Eine `.kicad_sch`-Datei enthält die Zeichnung jedes Symbols, daher braucht der Import keine KiCad-Bibliothek. Er entnimmt ihr die Pins, wendet Drehung und Spiegelung des Symbols an und folgt dann den Leitungen von Pin zu Pin, um zu erfahren, welche Pins verbunden sind.

<!-- schemd-section: id=connections; title=Verbindungen -->

Zwei Pins gehören zum selben Netz, wenn sie verbunden sind durch:

- Eine Leitung, auch wenn sie in der Mitte einer anderen endet.
- Einen Verbindungspunkt, an dem sich Leitungen kreuzen. Leitungen, die sich ohne Punkt kreuzen, bleiben getrennt.
- Labels mit demselben Namen. Lokale, globale und hierarchische Labels werden gleich behandelt.
- Versorgungssymbole mit demselben Wert.

Massesymbole werden verbunden, auch wenn ihre Namen verschieden sind. `GND`, `GNDA`, `GNDD`, `GNDPWR`, `Earth` und `0V` werden alle zu einer Masse. Eine Platine, die analoge und digitale Masse trennt, verliert diese Unterscheidung in der Zeichnung. Eine Warnung gibt es dafür nicht.

Busse und ihre Eingänge werden nicht gelesen.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Welches Bauteil aus einem Symbol wird -->

Darüber entscheiden der Name des Bibliothekssymbols und die Anzahl seiner Pins.

| KiCad-Symbol                                                                      | schemd-Bauteil                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `Device:R`, `R_…`, `Thermistor…`, `Varistor…`                                     | `resistor`                                            |
| `Device:C`, `C_…`, `CP…`                                                          | `capacitor`, gepolt, wenn das Symbol es ist           |
| `Device:L`, `L_…`                                                                 | `inductor`                                            |
| Jeder `Transformer…` mit vier Pins                                                | `transformer`                                         |
| `Device:D`, `D_…`, `LED…` und die Bibliothek `Diode`                              | `diode`, mit Schottky-, Zener-, Leucht- und Fotodiode |
| `Device:Q_…`, `Transistor_BJT`, `Transistor_FET`, mit drei Pins                   | `transistor`                                          |
| `Device:Battery…` sowie `VDC`, `VSIN`, `VPULSE`, `IDC`, `ISIN` für die Simulation | `source`                                              |
| `Amplifier_Operational`, `Comparator`, mit drei oder fünf Pins                    | `amplifier`                                           |
| `Switch` mit zwei Pins                                                            | `switch`                                              |
| `Device:Fuse`, `Crystal`, `Resonator`, `Lamp`, `Speaker`, `Buzzer`, `Motor`       | `protection`, `resonator` oder `load`                 |
| `power:…`                                                                         | `ground` oder `power`                                 |
| Alles andere                                                                      | `ic`, mit den Pins auf den Seiten wie in KiCad        |

Ein Transistor, dessen Name den Typ nicht nennt, gilt als NPN, in der FET-Bibliothek als N-Kanal. Prüfen Sie das bei Bauteilen wie `BC557`, und ergänzen Sie `type=pnp` im Quelltext, wo es nötig ist.

<!-- /schemd-section -->

<!-- schemd-section: id=chips; title=Chips und Steckverbinder -->

Ein Mikrocontroller oder Steckverbinder wird zu einem `ic`. Seine Anschlüsse tragen die Namen der Pins, oder deren Nummern, wenn ein Pin keinen Namen hat. Zeichen, die schemd in einem Anschluss nicht erlaubt, werden ersetzt, und ein wiederholter Name wie ein zweites `GND` erhält eine Nummer.

Einen doppelten Operationsverstärker zeichnet KiCad als mehrere Einheiten, jede mit eigenem Symbol. Eine Einheit mit zwei Eingängen und einem Ausgang wird zu einem `amplifier`. Die Einheit, die nur die Versorgungspins enthält, wird zu einem `ic`.

<!-- /schemd-section -->

<!-- schemd-section: id=reports; title=Warnungen, Fehler und strenger Modus -->

| Code                | Wann                                                           | Mit `strict: true` |
| ------------------- | -------------------------------------------------------------- | ------------------ |
| `unsupported-sheet` | Der Schaltplan enthält ein Unterblatt, das nicht geöffnet wird | Fehler             |
| `pinless-symbol`    | Ein Symbol hat in der Datei keine Pins und wird übersprungen   | Fehler             |
| `unmapped-symbol`   | Ein Symbol würde zu einem `ic`. Standardmäßig nicht gemeldet   | Fehler             |
| `empty-schematic`   | Es gibt kein Bauteil zu importieren                            | Fehler, immer      |
| `invalid-root`      | Die Datei ist keine `.kicad_sch`-Datei                         | Fehler, immer      |
| `topology-mismatch` | Die Verbindungen des Ergebnisses weichen vom Schaltplan ab     | Fehler, immer      |

```rust
use schemd_kicad::{ImportOptions, import_kicad_sch};

const SHEET: &str = r#"(kicad_sch (version 20231120)
  (lib_symbols (symbol "Sensor:TMP36" (symbol "TMP36_1_1"
    (pin power_in line (at -7.62 0 0) (length 2.54) (name "VS") (number "1"))
    (pin output line (at 7.62 0 180) (length 2.54) (name "VOUT") (number "2")))))
  (symbol (lib_id "Sensor:TMP36") (at 100 60 0) (unit 1)
    (property "Reference" "U1") (property "Value" "TMP36")))"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sensor = import_kicad_sch(SHEET, &ImportOptions::default())?;
    print!("{}", sensor.dsl);

    let strict = ImportOptions {
        strict: true,
        ..ImportOptions::default()
    };
    if let Err(error) = import_kicad_sch(SHEET, &strict) {
        println!("{error}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
ic:U1 "TMP36" at (120, 120) #blue [left=VS right=VOUT]
error[unmapped-symbol] line 5: symbol U1 (Sensor:TMP36) has no native schemd primitive mapping (hint: disable strict mode to import unknown symbols as generic IC blocks)
```

<!-- /schemd-section -->

<!-- schemd-section: id=sheets; title=Projekte mit mehreren Blättern -->

Jedes Blatt ist eine eigene `.kicad_sch`-Datei. Importieren Sie sie einzeln, und setzen Sie die Zeichnungen untereinander. Netze, die auf einem anderen Blatt weitergehen, werden nicht verbunden, ihre Labels zeigen aber, wo sie sich fortsetzen.

<!-- /schemd-section -->
