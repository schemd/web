<!-- schemd-doc: id=builder; label=Constructor tipado; title=Construya un circuito en Rust; summary=Cree componentes, cables y subcircuitos con SchematicBuilder, deje que el compilador de Rust compruebe sus nombres y convierta el resultado en código fuente o SVG.; category=Guías; order=20 -->

`SchematicBuilder` describe un circuito con valores de Rust. Los tipos de componente, los colores y las opciones son tipos de Rust, de modo que `rustc` encuentra los que están mal escritos, aunque los ID de los componentes y los terminales siguen siendo texto y solo se comprueban al compilar el circuito.

<!-- schemd-section: id=build; title=Componentes y cables -->

Cada método recibe un ID y un closure que fija los detalles. Un cable recibe dos pares, cada uno con un componente y un terminal.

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

`to_dsl` escribe código fuente schemd. Guárdelo si otras personas van a editar el circuito más adelante.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Tensiones y corrientes -->

`voltage` y `current` marcan una dirección en el dibujo y no cambian las redes. Reciben dos extremos y una clausura, igual que `wire`. Una tensión es positiva en el primer extremo, y una corriente apunta hacia el segundo.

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

Los dos extremos de una corriente son terminales de un mismo componente, o de dos componentes con exactamente un cable entre ellos. Cualquier otro par da un error al compilar el circuito. [Tensiones y corrientes](/docs/latest/references) contiene todas las reglas.

<!-- /schemd-section -->

<!-- schemd-section: id=other-kinds; title=Tipos de componente sin método propio -->

Los componentes comunes como `resistor`, `transistor` e `ic` tienen un método. Para el resto de los 115 tipos, llame a `component` con un `ComponentKind`, y fije como texto con `option` cualquier opción que no tenga método propio.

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

`right_of`, `left_of`, `above` y `below` reciben el ID de un componente y una separación opcional. `aligned_x` y `aligned_y` reciben el ID y dos puertos opcionales, primero uno del otro componente y luego uno de este, y alinean los dos componentes. Si no hay ninguna posición, el compilador coloca el componente.

<!-- /schemd-section -->

<!-- schemd-section: id=loops; title=Circuitos a partir de datos -->

Cada método recibe el constructor y lo devuelve, así que en un bucle debe asignarlo de nuevo a la misma variable.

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

`compile_into` devuelve el mismo `Document` que el texto compilado, con sus redes y posiciones.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Subcircuitos -->

`subcircuit` define un bloque e `instance` coloca una copia. Un parámetro cuyo valor predeterminado es `None` debe indicarse en cada instancia.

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
