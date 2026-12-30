<!-- schemd-doc: id=inspecting; label=Netze und Beschreibungen; title=Untersuchen Sie eine kompilierte Schaltung; summary=Gehen Sie Bauteile, Anschlüsse und Netze durch, prüfen Sie die Verdrahtung, beschreiben Sie eine Schaltung in Worten und vergleichen Sie zwei Versionen mit einem Snapshot.; category=Anleitungen; order=70 -->

Der Compiler weiß, was verbunden ist, bevor er etwas zeichnet. Ein `Document` gibt Ihnen dieses Wissen als Rust-Daten, und keine Funktion auf dieser Seite erzeugt SVG.

<!-- schemd-section: id=nets; title=Bauteile und Netze -->

`components`, `wires` und `nets` geben Slices zurück. Ein Netz listet seine Anschlüsse auf, und jeder davon hat den Index eines Bauteils und den Namen eines Anschlusses.

```rust
const SOURCE: &str = r#"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k" at (260, 100) #amber
resistor:R2 "4.7 k" at (400, 200) #amber [orientation=down]
ground:G1 at (400, 340) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #emerald [ortho net=OUT]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for part in document.components() {
        println!("{} {} {:?} line {}", part.kind, part.id, part.label, part.line);
    }
    for net in document.nets() {
        let pins: Vec<_> = net
            .terminals
            .iter()
            .map(|pin| format!("{}.{}", document.components()[pin.component].id, pin.port))
            .collect();
        println!("{}: {}", net.name.unwrap_or("(no name)"), pins.join(", "));
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
source V1 "9 V" line 2
resistor R1 "10 k" line 3
resistor R2 "4.7 k" line 4
ground G1 "" line 5
(no name): V1.positive, R1.in
OUT: R1.out, R2.in
(no name): R2.out, G1.in, V1.negative
```

`Component::port` gibt die Position eines Anschlusses auf dem Blatt zurück, `option` liest eine Option, und `center` ist die Mitte des Bauteils.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Spannungen und Ströme -->

`annotations` liefert die Spannungs- und Stromreferenzen in der Reihenfolge des Quelltextes. Das Feld `mark` enthält ihre Position auf dem Blatt. Führt ein Strom von einem Bauteil zu einem anderen, ist `wire` der Index der Leitung, der er folgt.

```rust
const SOURCE: &str = r#"
source:V1 "5 V" at (120, 180) #blue [type=battery]
resistor:R1 "1 k" at (320, 180) #amber
V1.positive -> R1.in #blue [ortho]
voltage "V_R" across R1.in -> R1.out
current "I" along V1.positive -> R1.in
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for mark in document.annotations() {
        let (from, to) = (document.endpoint(mark.from), document.endpoint(mark.to));
        println!("{} {}: {from} to {to}, wire {:?}", mark.quantity.as_str(), mark.label, mark.wire);
    }
    println!("{} net", document.nets().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
voltage V_R: R1.in to R1.out, wire None
current I: V1.positive to R1.in, wire Some(0)
1 net
```

Die Referenzen gehören zu keinem Netz, und `audit` liest sie nicht.

<!-- /schemd-section -->

<!-- schemd-section: id=audit; title=Verdrahtung prüfen -->

`audit` sucht nach Verdrahtungen, die kompilieren, aber wahrscheinlich falsch sind. Es ist ein eigener Aufruf, damit eine einfache Kompilierung diesen Aufwand nicht trägt.

| `Finding`                | Bedeutung                                                      |
| ------------------------ | -------------------------------------------------------------- |
| `ShortedSupply`          | Zwei Versorgungen oder eine Versorgung und Masse an einem Netz |
| `MultipleDrivers`        | Zwei Ausgänge treiben ein digitales Netz                       |
| `DuplicateConnection`    | Dieselbe Verbindung steht zweimal im Quelltext                 |
| `UnconnectedComponent`   | Ein Bauteil hat keine Leitung                                  |
| `DisconnectedSubcircuit` | Das Blatt hat Gruppen ohne gemeinsame Leitung                  |

```rust
use schemd_core::Finding;

const SOURCE: &str = r#"
power:VCC "5 V" at (100, 80) #rose
ground:G1 at (100, 260) #slate
resistor:R1 "1 k" at (300, 100) #amber
VCC.in -> G1.in #rose [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for finding in document.audit() {
        match finding {
            Finding::ShortedSupply { net } => {
                println!("supply shorted on line {}", document.nets()[net].line);
            }
            Finding::UnconnectedComponent { component } => {
                println!("{} has no wire", document.components()[component].id);
            }
            other => println!("{other:?}"),
        }
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
supply shorted on line 5
R1 has no wire
DisconnectedSubcircuit { groups: 2 }
```

Eine Simulation ist das nicht, und Werte werden nicht gelesen. Auch eine Schaltung ohne Befund kann schlecht entworfen sein.

<!-- /schemd-section -->

<!-- schemd-section: id=describe; title=Schaltung in Worten beschreiben -->

`describe` schreibt aus den Bauteilen und Netzen eine englische Beschreibung. Sie eignet sich als Alternativtext oder für einen Suchindex.

```rust
const SOURCE: &str = r#"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
port:OUT "Output" at (420, 100) #emerald
IN.out -> R1.in #blue
R1.out -> OUT.in #emerald [net=VOUT]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let description = schemd_core::compile(SOURCE)?.describe();
    println!("{}", description.headline);
    println!("{}", description.inventory);
    for connection in &description.connections {
        println!("{connection}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
Three components joined by two nets, carrying electrical signals.
It contains two ports (IN (Input), OUT (Output)) and one resistor R1 (1 k).
An unnamed net ties IN.out and R1.in.
Net VOUT ties R1.out and OUT.in.
```

<!-- /schemd-section -->

<!-- schemd-section: id=snapshot; title=Zwei Versionen vergleichen -->

`snapshot` schreibt jedes Rechteck, jede Position und jeden Leitungsweg als Text. Legen Sie ihn in einem Test ab, und eine Änderung an der Zeichnung erscheint als lesbarer Unterschied.

```rust
fn main() -> Result<(), schemd_core::Error> {
    let before = schemd_core::compile(r#"resistor:R1 "1 k" at (100, 100) #amber"#)?.snapshot();
    let after = schemd_core::compile(r#"resistor:R1 "1 k" at (140, 100) #amber"#)?.snapshot();
    for (old, new) in before.lines().zip(after.lines()).filter(|(a, b)| a != b) {
        println!("- {old}\n+ {new}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
- bounds 140x130 at 30,36
+ bounds 140x130 at 70,36
- component R1 resistor rect=(54.000,60.000,92.000,82.000) at=(100.000,100.000) color=token:amber
+ component R1 resistor rect=(94.000,60.000,92.000,82.000) at=(140.000,100.000) color=token:amber
```

Das npm-Paket schreibt für dieselbe Zeichnung denselben Text, sodass sich beide einen Snapshot teilen können. `document_json` enthält mehr Einzelheiten, für Programme in anderen Sprachen.

<!-- /schemd-section -->
