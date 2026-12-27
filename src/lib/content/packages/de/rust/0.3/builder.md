<!-- schemd-doc: id=builder; label=Typisierter Builder; title=Bauen Sie eine Schaltung in Rust; summary=Erzeugen Sie Bauteile, Leitungen und Teilschaltungen mit SchematicBuilder, lassen Sie den Rust-Compiler ihre Namen prüfen und wandeln Sie das Ergebnis in Quelltext oder SVG um.; category=Anleitungen; order=20 -->

`SchematicBuilder` beschreibt eine Schaltung mit Rust-Werten. Bauteiltypen, Farben und Optionen sind Rust-Typen, sodass `rustc` falsch geschriebene findet. Die IDs von Bauteilen und Anschlüssen sind dagegen weiterhin Text und werden erst beim Kompilieren der Schaltung geprüft.

<!-- schemd-section: id=build; title=Bauteile und Leitungen -->

Jede Methode nimmt eine ID und eine Closure entgegen, die die Einzelheiten festlegt. Eine Leitung nimmt zwei Paare an, jeweils mit einem Bauteil und einem Anschluss.

```rust
use schemd_core::{
    DiodeType, Orientation, Palette, SchematicBuilder, SemanticColor, SourceType,
};

fn main() -> Result<(), schemd_core::Error> {
    let circuit = SchematicBuilder::new()
        .title("LED indicator")
        .source("V1", |c| {
            c.label("5 V")
                .at(100.0, 200.0)
                .color(SemanticColor::Blue)
                .source_type(SourceType::VoltageDc)
                .orientation(Orientation::Up)
                .option("label-pos", "left")
        })
        .resistor("R1", |c| {
            c.label(r"330 \Omega").at(260.0, 100.0).color(SemanticColor::Amber)
        })
        .diode("D1", |c| {
            c.at(400.0, 200.0)
                .color(SemanticColor::Emerald)
                .diode_type(DiodeType::Led)
                .orientation(Orientation::Down)
        })
        .ground("G1", |c| c.at(400.0, 340.0).color(SemanticColor::Slate))
        .wire(("V1", "positive"), ("R1", "in"), |w| w.ortho().color(SemanticColor::Blue))
        .wire(("R1", "out"), ("D1", "anode"), |w| {
            w.ortho().color(SemanticColor::Amber).net("A")
        })
        .wire(("D1", "cathode"), ("G1", "in"), |w| w.ortho().color(SemanticColor::Slate))
        .wire(("V1", "negative"), ("G1", "in"), |w| w.ortho().color(SemanticColor::Slate));

    let svg = circuit.to_resvg_svg(Palette::Light)?;
    assert!(svg.starts_with("<svg"));
    print!("{}", circuit.to_dsl());
    Ok(())
}
```

<!-- schemd-output -->

```text
source:V1 "5 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "330 \Omega" at (260, 100) #amber
diode:D1 at (400, 200) #emerald [type=led orientation=down]
ground:G1 at (400, 340) #slate

V1.positive -> R1.in #blue [ortho]
R1.out -> D1.anode #amber [ortho net=A]
D1.cathode -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
```

`to_dsl` schreibt schemd-Quelltext. Speichern Sie ihn, wenn die Schaltung später von Hand bearbeitet werden soll.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Spannungen und Ströme -->

`voltage` und `current` kennzeichnen eine Richtung in der Zeichnung und lassen die Netze unverändert. Sie erhalten wie `wire` zwei Enden und eine Closure. Eine Spannung ist am ersten Ende positiv, und ein Strom zeigt zum zweiten.

```rust
use schemd_core::{AnnotationStyle, SchematicBuilder, SemanticColor, SourceType};

fn main() -> Result<(), schemd_core::Error> {
    let circuit = SchematicBuilder::new()
        .source("V1", |c| {
            c.label("5 V")
                .at(120.0, 180.0)
                .color(SemanticColor::Blue)
                .source_type(SourceType::Battery)
        })
        .resistor("R1", |c| c.label("1 k").at(320.0, 180.0).color(SemanticColor::Amber))
        .wire(("V1", "out"), ("R1", "in"), |w| w.ortho().color(SemanticColor::Blue))
        .voltage(("R1", "in"), ("R1", "out"), |v| {
            v.label("V_R").color(SemanticColor::Rose).style(AnnotationStyle::Signs)
        })
        .current(("V1", "out"), ("R1", "in"), |i| i.label("I"));
    print!("{}", circuit.to_dsl());
    circuit.to_svg()?;
    Ok(())
}
```

<!-- schemd-output -->

```text
source:V1 "5 V" at (120, 180) #blue [type=battery]
resistor:R1 "1 k" at (320, 180) #amber

V1.out -> R1.in #blue [ortho]

voltage "V_R" across R1.in -> R1.out #rose [style=signs]
current "I" along V1.out -> R1.in
```

Die beiden Enden eines Stroms sind Anschlüsse eines Bauteils oder zweier Bauteile, zwischen denen genau eine Leitung liegt. Jedes andere Paar ergibt beim Kompilieren der Schaltung einen Fehler. [Spannungen und Ströme](/docs/latest/references) enthält alle Regeln.

<!-- /schemd-section -->

<!-- schemd-section: id=other-kinds; title=Bauteiltypen ohne eigene Methode -->

Häufige Bauteile wie `resistor`, `transistor` und `ic` haben eine Methode. Für die übrigen der 115 Typen rufen Sie `component` mit einem `ComponentKind` auf. Eine Option ohne eigene Methode setzen Sie mit `option` als Text.

```rust
use schemd_core::{ComponentKind, SchematicBuilder, SemanticColor};

fn main() -> Result<(), schemd_core::Error> {
    let circuit = SchematicBuilder::new()
        .component(ComponentKind::Power, "VCC", |c| {
            c.label("3.3 V")
                .at(120.0, 80.0)
                .color(SemanticColor::Rose)
                .option("type", "vdd")
        })
        .ic("U1", |c| {
            c.label("Sensor")
                .below("VCC", Some(80.0))
                .color(SemanticColor::Blue)
                .ic_pins("left", &["VDD", "GND"])
                .ic_pins("right", &["SDA", "SCL"])
        });
    print!("{}", circuit.to_dsl());
    circuit.to_svg()?;
    Ok(())
}
```

<!-- schemd-output -->

```text
power:VCC "3.3 V" at (120, 80) #rose [type=vdd]
ic:U1 "Sensor" below VCC by 80 #blue [left=VDD,GND right=SDA,SCL]
```

`right_of`, `left_of`, `above` und `below` nehmen die ID eines Bauteils und einen optionalen Abstand entgegen. `aligned_x` und `aligned_y` nehmen die ID und zwei optionale Ports entgegen, zuerst einen des anderen Bauteils und dann einen dieses Bauteils, und richten die beiden Bauteile aneinander aus. Fehlt jede Position, platziert der Compiler das Bauteil.

<!-- /schemd-section -->

<!-- schemd-section: id=loops; title=Schaltungen aus Daten -->

Jede Methode nimmt den Builder entgegen und gibt ihn zurück. In einer Schleife weisen Sie ihn deshalb wieder derselben Variablen zu.

```rust
use schemd_core::{Compiler, SchematicBuilder, SemanticColor};

fn main() -> Result<(), schemd_core::Error> {
    let values = ["1 k", "2.2 k", "4.7 k"];
    let mut circuit = SchematicBuilder::new().title("Resistor chain");
    for (index, value) in values.iter().enumerate() {
        let x = 100.0 + 160.0 * index as f64;
        circuit = circuit.resistor(&format!("R{}", index + 1), |c| {
            c.label(*value).at(x, 100.0).color(SemanticColor::Amber)
        });
    }
    for index in 1..values.len() {
        let (from, to) = (format!("R{index}"), format!("R{}", index + 1));
        circuit = circuit.wire((from.as_str(), "out"), (to.as_str(), "in"), |w| {
            w.color(SemanticColor::Amber)
        });
    }

    let mut compiler = Compiler::default();
    let document = circuit.compile_into(&mut compiler)?;
    println!("{} parts, {} wires", document.components().len(), document.wires().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
3 parts, 2 wires
```

`compile_into` gibt dasselbe `Document` zurück wie kompilierter Text, mit Netzen und Positionen.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Teilschaltungen -->

`subcircuit` definiert einen Block, und `instance` platziert eine Kopie davon. Ein Parameter mit dem Standardwert `None` muss in jeder Instanz gesetzt werden.

```rust
use schemd_core::{Orientation, SchematicBuilder, SemanticColor};

fn main() -> Result<(), schemd_core::Error> {
    let circuit = SchematicBuilder::new()
        .subcircuit("divider", |s| {
            s.param("top", None)
                .param("bottom", Some("10 k"))
                .component(schemd_core::ComponentKind::Resistor, "RT", |c| {
                    c.label("{{top}}")
                        .at(0.0, 0.0)
                        .color(SemanticColor::Amber)
                        .orientation(Orientation::Down)
                })
                .component(schemd_core::ComponentKind::Resistor, "RB", |c| {
                    c.label("{{bottom}}")
                        .at(0.0, 140.0)
                        .color(SemanticColor::Amber)
                        .orientation(Orientation::Down)
                })
                .wire(("RT", "out"), ("RB", "in"), |w| w.color(SemanticColor::Emerald))
                .expose("mid", ("RT", "out"))
        })
        .instance("divider", "A", |i| i.at(120.0, 100.0).param("top", "22 k"))
        .instance("divider", "B", |i| i.at(320.0, 100.0).param("top", "47 k"));
    print!("{}", circuit.to_dsl());
    circuit.to_svg()?;
    Ok(())
}
```

<!-- schemd-output -->

```text
subcircuit divider [top bottom="10 k"] {
  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down]
  resistor:RB "{{bottom}}" at (0, 140) #amber [orientation=down]
  RT.out -> RB.in #emerald
  expose mid = RT.out
}

divider:A at (120, 100) [top="22 k"]
divider:B at (320, 100) [top="47 k"]
```

<!-- /schemd-section -->
