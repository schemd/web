<!-- schemd-doc: id=export; label=Export; title=Exportieren Sie Werte, Quellen und Modelle; summary=Wie aus Beschriftungen SPICE-Werte werden, welche Karte jedes Bauteil ergibt, dazu die Standardmodelle, die beiden Dialekte und der strenge Modus.; category=Anleitungen; order=20 -->

Der Export liest den Typ eines Bauteils, seine Option `type` und seine Beschriftung. Farben und Positionen haben keinen Einfluss.

<!-- schemd-section: id=values; title=Wie aus einer Beschriftung ein Wert wird -->

Ein Wert ist eine Zahl mit optionalem SI-Vorsatz und optionaler Einheit. Der Vorsatz darf auch an der Stelle des Dezimaltrennzeichens stehen.

| Beschriftung | In der Netzliste |
| ------------ | ---------------- |
| `10 k\Omega` | `10k`            |
| `4k7`        | `4.7k`           |
| `4.7 \mu F`  | `4.7u`           |
| `1 M\Omega`  | `1Meg`           |
| `1 m\Omega`  | `1m`             |

Ein großes `M` bedeutet in einer Beschriftung Mega, ein kleines `m` Milli. SPICE unterscheidet Groß- und Kleinschreibung nicht und liest beides als Milli, weshalb der Export `Meg` schreibt.

Eine Einheit, die nicht zum Bauteil passt, etwa `2.2 V` an einem Widerstand, ergibt die Warnung `unit-mismatch`. Exportiert wird nur die Zahl, da SPICE-Karten keine Einheiten haben.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Was aus jedem Bauteil wird -->

| Bauteil                                         | Karte                                                                 | Ohne Wert                                                |
| ----------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------- |
| `resistor`, `capacitor`, `inductor`             | `R`, `C`, `L`                                                         | `1k`, `1u`, `1m`                                         |
| `transformer`                                   | Zwei `L` und ein `K`, mit dem Windungsverhältnis aus der Beschriftung | Verhältnis 1:1                                           |
| `diode`                                         | `D`                                                                   |                                                          |
| `transistor`                                    | `Q`, `M` oder `J`                                                     |                                                          |
| `source` mit Gleich-, Wechsel- oder Batterietyp | `V` oder `I`                                                          | `5`, bei Wechselspannung `1`, bei Strom `1m`             |
| `source` mit `type=voltage-pulse`               | `V` mit `PULSE(...)`                                                  | Ein Puls von 5 V                                         |
| `source` mit gesteuertem Typ                    | `E`, `G`, `H` oder `F`                                                | `1`, bei `G` `1m`                                        |
| `power` mit einer Spannung als Beschriftung     | `V` von der Versorgung zum Knoten 0                                   | Keine Karte                                              |
| `amplifier`                                     | `X` mit einem einfachen Modell                                        |                                                          |
| `switch`                                        | `R` mit `1G`, wenn offen, `1m`, wenn geschlossen                      |                                                          |
| `protection`                                    | `R` mit `1m`                                                          |                                                          |
| `meter`                                         | `V` mit 0 V bei einem Amperemeter, `R` mit `1G` bei einem Voltmeter   |                                                          |
| `load`                                          | `R`                                                                   | `100`, bei einem Lautsprecher `8`, bei einem Summer `32` |

Ports, Testpunkte und Steckverbinder werden zu Kommentaren, die ihren Knoten nennen. Thyristoren, Triacs und IGBTs werden mit der Warnung `unsupported-variant` übersprungen, alle anderen Bauteile mit `unsupported-kind`. Ein übersprungenes Bauteil hinterlässt einen Kommentar in der Netzliste.

Schreiben Sie eine Signalform als Beschriftung einer Pulsquelle, etwa `PULSE(0 3.3 0 1n 1n 5u 10u)` oder `SIN(0 1 1k)`. Sie wird unverändert übernommen.

<!-- /schemd-section -->

<!-- schemd-section: id=models; title=Standardmodelle -->

Dioden, Transistoren und Verstärker brauchen ein Modell. Der Export ergänzt ein kleines für jeden Typ, den die Zeichnung verwendet. Das genügt, um zu sehen, ob eine Schaltung im Prinzip funktioniert. Keines beschreibt ein echtes Bauteil, ersetzen Sie sie also, bevor Sie einer Zahl vertrauen.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
power:VCC "5 V" at (100, 80) #rose
resistor:R1 "330 \Omega" at (100, 200) #amber [orientation=down]
diode:D1 "LED" at (100, 340) #emerald [type=led orientation=down]
ground:G1 at (100, 460) #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho net=A]
D1.cathode -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let with = export_source(SOURCE, &ExportOptions::default())?;
    print!("{}", with.netlist);

    let options = ExportOptions {
        include_models: false,
        ..ExportOptions::default()
    };
    let without = export_source(SOURCE, &options)?;
    assert!(!without.netlist.contains(".model"));
    Ok(())
}
```

<!-- schemd-output -->

```spice
* Engineering schematic
* Generated by schemd-spice 0.2.0 (ngspice)

VCC 5_V 0 DC 5
R1 5_V A 330
D1 A 0 D_LED

* Default device models
.model D_LED D(IS=1e-20 N=2.0 RS=2)

.end
```

Mit `include_models: false` bleiben die Namen in den Karten, und Ihre eigene Bibliothek muss sie definieren. Ein Verstärker wird dann zu einer `E`-Quelle mit der Verstärkung aus `default_opamp_gain`, die 100.000 beträgt.

<!-- /schemd-section -->

<!-- schemd-section: id=dialects; title=ngspice und LTspice -->

`SpiceDialect::NgSpice` ist der Standard. Version 0.2 schreibt für beide Programme dieselben Karten, und nur die zweite Zeile der Datei nennt den Dialekt. Setzen Sie ihn trotzdem, damit Ihre Dateien stimmen, wenn eine spätere Version sie unterschiedlich schreiben muss.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Warnungen und strenger Modus -->

Ohne den strengen Modus gibt der Export immer eine Netzliste zurück, und `warnings` enthält alles, was er annehmen musste. Mit `strict: true` ist jede dieser Annahmen ein Fehler mit der Zeile des Bauteils.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
resistor:R1 at (100, 100) #amber
resistor:R2 "2.2 V" at (260, 100) #amber
R1.out -> R2.in #amber
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let exported = export_source(SOURCE, &ExportOptions::default())?;
    for warning in &exported.warnings {
        println!("{warning}");
    }
    let strict = ExportOptions {
        strict: true,
        ..ExportOptions::default()
    };
    assert!(export_source(SOURCE, &strict).is_err());
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[floating-pin] line 2: unconnected terminal R1.in; assigned floating node NC_R1_in (hint: wire this terminal to a net or ground)
warning[missing-value] line 2: resistor R1 has no value label; defaulting to 1k (hint: add an engineering value label such as "10 k\Omega" or "100 nF")
warning[floating-pin] line 3: unconnected terminal R2.out; assigned floating node NC_R2_out (hint: wire this terminal to a net or ground)
warning[unit-mismatch] line 3: resistor R2 label '2.2 V' is not a resistance in \Omega; only its number is exported (hint: use a unit that fits the part, or leave the unit out)
```

Verwenden Sie den strengen Modus in einem Build und den Standard, solange Sie noch zeichnen.

<!-- /schemd-section -->
