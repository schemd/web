<!-- schemd-doc: id=builder; label=Typed builder; title=Build a circuit in Rust; summary=Create parts, wires and subcircuits with SchematicBuilder, let the Rust compiler check their names, and turn the result into source or SVG.; category=Guides; order=20 -->

`SchematicBuilder` describes a circuit with Rust values. Kinds, colours and options are types, so `rustc` finds a misspelt one, although the IDs of parts and ports are still text and are checked only when the circuit is compiled.

<!-- schemd-section: id=build; title=Parts and wires -->

Each method takes an ID and a closure that sets the details. A wire takes two pairs, each with a part and a port.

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

`to_dsl` writes schemd source. Save it if people should edit the circuit later.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Voltages and currents -->

`voltage` and `current` mark a direction on the drawing and leave the nets unchanged. They take two ends and a closure, as `wire` does. A voltage is positive at the first end, and a current points to the second.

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

The two ends of a current are ports of one part, or of two parts with exactly one wire between them. Any other pair is an error when the circuit is compiled. [Voltages and currents](/docs/latest/references) has all the rules.

<!-- /schemd-section -->

<!-- schemd-section: id=other-kinds; title=Kinds without a method of their own -->

Common parts such as `resistor`, `transistor` and `ic` have a method. For the rest of the 115 kinds, call `component` with a `ComponentKind`, and set any option that has no method of its own as text with `option`.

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

`right_of`, `left_of`, `above` and `below` take the ID of a part and an optional gap. `aligned_x` and `aligned_y` take the ID and two optional ports, first one of the other part and then one of this part, and line the two parts up. Without any position, the compiler places the part.

<!-- /schemd-section -->

<!-- schemd-section: id=loops; title=Circuits from data -->

Every method takes the builder and returns it, so in a loop you assign it back to the same variable.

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

`compile_into` returns the same `Document` as compiled text, with its nets and positions.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Subcircuits -->

`subcircuit` defines a block and `instance` places a copy of it. A parameter with `None` as its default must be set in every instance.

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
