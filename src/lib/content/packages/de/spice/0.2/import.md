<!-- schemd-doc: id=import; label=Import; title=Importieren Sie eine SPICE-Netzliste; summary=Was import_spice behält, vereinfacht und weglässt, wie es jeden Verlust meldet und wie es die Verbindungen prüft.; category=Anleitungen; order=40 -->

Eine Netzliste für einen Simulator enthält mehr, als eine Zeichnung zeigen kann. `import_spice` behält die Bauteile, ihre Verbindungen und je eine Beschriftung. Angaben zur Schaltung, die nicht hineinpassen, werden mit ihrer Zeilennummer gemeldet.

<!-- schemd-section: id=read; title=Was gelesen wird -->

| Karte                       | Wird zu                                                                             |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `R`, `C`, `L`               | `resistor`, `capacitor`, `inductor`                                                 |
| Paare von `L` mit einem `K` | Ein `transformer` mit dem Windungsverhältnis als Beschriftung                       |
| `D`, `Q`, `M`, `J`          | `diode` oder `transistor`, der Typ stammt aus `.model`                              |
| `V`, `I`                    | `source`                                                                            |
| `E`, `G`                    | Eine gesteuerte `source`, wenn die Karte zwei Steuerknoten und eine Verstärkung hat |
| `X`                         | `ic`, mit Pinnamen aus `.subckt`, wenn es in der Datei steht                        |

Zeilen, die mit `+` beginnen, setzen die Karte darüber fort. Kommentare werden übergangen. Die erste Zeile ist der Titel, wie in SPICE selbst. Dateien, die direkt mit einem Bauteil beginnen, sind ein häufiger Fehler, den das Crate als `missing-title` oder `title-like-part` meldet.

<!-- /schemd-section -->

<!-- schemd-section: id=losses; title=Was geändert oder weggelassen wird -->

| In der Netzliste                                                          | Ergebnis                                   | Code                                |
| ------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------- |
| `.param RV=1k`, verwendet als `{RV}`                                      | Die Zahl wird in jeden Wert geschrieben    | `inlined-parameter`                 |
| `.param` mit einem Ausdruck                                               | Nicht aufgelöst, der Text bleibt           | `unresolved-parameter`              |
| Ein Wert, der keine Zahl ist                                              | Bleibt als Text                            | `unresolved-value`                  |
| `SIN(...)`                                                                | Nur die Amplitude                          | `lossy-waveform`                    |
| `IC=`, `TC=`, `W=`, `L=`, ein zweiter Quellenwert                         | Entfällt                                   | `dropped-parameter`                 |
| Induktivitäten und Kopplung eines Transformators                          | Auf das Windungsverhältnis verkürzt        | `lossy-transformer`                 |
| Der Bulk-Knoten eines MOSFET, der Substratknoten eines Bipolartransistors | Entfällt                                   | `ignored-bulk`, `ignored-substrate` |
| Andere Elemente sowie `E` oder `G` mit einem Ausdruck                     | Übersprungen                               | `unsupported-element`               |
| `.ic`, `.nodeset`, `.include`, `.lib`, `.global`                          | Entfällt. Keine andere Datei wird geöffnet | `ignored-directive`                 |

Analysebefehle wie `.tran` und `.ac`, Ausgabebefehle und ein Block `.control` sagen nichts über die Schaltung aus und entfallen daher ohne Meldung. Dasselbe gilt für die Parameter eines `.model` und den Inhalt eines `.subckt`. Ein übersprungenes Element fehlt in der Zeichnung. Lesen Sie deshalb die Warnungen, bevor Sie das Ergebnis verwenden.

<!-- /schemd-section -->

<!-- schemd-section: id=example; title=Warnungen ansehen -->

```rust
use schemd_spice::{ImportOptions, import_spice};

const DECK: &str = "\
* Common-emitter stage
.param RC=4.7k
VCC vcc 0 DC 12
VIN in 0 SIN(0 10m 1k)
C1 in b 10u IC=0
R1 vcc b 47k
RC vcc c {RC}
Q1 c b 0 QN
.model QN NPN(BF=200)
.tran 10u 5m
.end
";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let circuit = import_spice(DECK, &ImportOptions::default())?;
    for warning in &circuit.warnings {
        println!("{warning}");
    }
    println!("verified: {}\n", circuit.verified);
    print!("{}", circuit.dsl);
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[inlined-parameter] line 2: parameter 'RC=4.7k' is written into the values that use it; its name is not kept
warning[lossy-waveform] line 4: 'SIN(0 10m 1k)' of 'VIN' is imported as its amplitude '10 mV'; its offset, frequency and other settings are lost
warning[dropped-parameter] line 5: 'IC=0' of 'C1' is not imported; the initial condition is lost
verified: true

source:VCC "12 V" #blue [type=voltage-dc]
source:VIN "10 mV" #blue [type=voltage-ac]
capacitor:C1 "10 \mu F" #cyan
resistor:R1 "47 k\Omega" #amber
resistor:RC "4.7 k\Omega" #amber
transistor:Q1 "QN" #emerald [type=npn]
ground:GND #slate

GND.in -> VCC.negative #slate [ortho]
VCC.negative -> VIN.negative #slate [ortho]
VIN.negative -> Q1.emitter #slate [ortho]
C1.out -> R1.out #amber [ortho net=b]
R1.out -> Q1.base #amber [ortho net=b]
RC.out -> Q1.collector #amber [ortho net=c]
VIN.positive -> C1.in #amber [ortho net=in]
VCC.positive -> R1.in #amber [ortho net=vcc]
R1.in -> RC.in #amber [ortho net=vcc]
```

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Jeden Verlust ablehnen -->

Mit `strict: true` sind die oben genannten Verluste Fehler, und es wird kein Quelltext zurückgegeben. Nur zwei Meldungen bleiben Warnungen: ein Parameter, der in die Werte geschrieben wurde, und eine erste Zeile, die lediglich wie ein Bauteil aussieht.

Damit prüfen Sie, ob sich eine Netzliste ohne Verlust als Zeichnung aufbewahren lässt. Enthält sie Anfangsbedingungen oder eingebundene Dateien, importieren Sie sie ohne den strengen Modus und behalten Sie die Originaldatei für die Simulation.

<!-- /schemd-section -->

<!-- schemd-section: id=verify; title=Wie die Verbindungen geprüft werden -->

Der neue Quelltext wird mit `schemd-core` kompiliert, und seine Netze werden mit den Knoten der Netzliste verglichen. Ein Unterschied ist der Fehler `topology-mismatch`. Mit `verify_topology: false` überspringen Sie diesen Schritt. Das Ergebnis hat dann `verified: false`, und Sie sollten den Quelltext selbst kompilieren.

Die Prüfung umfasst nur Verbindungen. Werte vergleicht sie nicht. Haben sie sich geändert, stehen sie in den Warnungen.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Bauteilen Positionen geben -->

Der Quelltext hat keine Koordinaten. Der Compiler kann eine kurze Schaltung platzieren, eine größere ist nach [`@schemd/layout`](/docs/layout/latest/getting-started) leichter zu lesen, das in Node.js oder im Browser läuft. Die [SPICE-Seite](/packages/spice) dieser Website verwendet es, wenn Sie dort eine Datei importieren.

<!-- /schemd-section -->
