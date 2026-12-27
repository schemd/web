<!-- schemd-doc: id=builder; label=Constructeur typé; title=Construisez un circuit en Rust; summary=Créez des composants, des fils et des sous-circuits avec SchematicBuilder, laissez le compilateur Rust vérifier leurs noms et transformez le résultat en source ou en SVG.; category=Guides; order=20 -->

`SchematicBuilder` décrit un circuit avec des valeurs Rust. Les types de composants, les couleurs et les options sont des types Rust, et `rustc` trouve donc ceux qui sont mal orthographiés. Les ID des composants et des bornes restent cependant du texte et ne sont vérifiés qu’à la compilation du circuit.

<!-- schemd-section: id=build; title=Composants et fils -->

Chaque méthode reçoit un ID et une closure qui fixe les détails. Un fil reçoit deux paires, chacune avec un composant et une borne.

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

`to_dsl` écrit la source schemd. Enregistrez-la si des personnes doivent modifier le circuit plus tard.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Tensions et courants -->

`voltage` et `current` indiquent un sens sur le dessin et ne changent pas les réseaux. Ces méthodes reçoivent deux extrémités et une fermeture, comme `wire`. Une tension est positive à la première extrémité, et un courant pointe vers la seconde.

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

Les deux extrémités d’un courant sont des bornes d’un même composant, ou de deux composants reliés par exactement un fil. Toute autre paire donne une erreur à la compilation du circuit. [Tensions et courants](/docs/latest/references) contient toutes les règles.

<!-- /schemd-section -->

<!-- schemd-section: id=other-kinds; title=Types de composants sans méthode propre -->

Les composants courants comme `resistor`, `transistor` et `ic` ont une méthode. Pour les autres, parmi les 115 types, appelez `component` avec un `ComponentKind`, et fixez avec `option`, sous forme de texte, toute option sans méthode propre.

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

`right_of`, `left_of`, `above` et `below` reçoivent l’ID d’un composant et un espacement facultatif. `aligned_x` et `aligned_y` reçoivent l’ID et deux ports facultatifs, d’abord un port de l’autre composant, puis un port de celui-ci, et alignent les deux composants. Sans aucune position, le compilateur place le composant.

<!-- /schemd-section -->

<!-- schemd-section: id=loops; title=Circuits à partir de données -->

Chaque méthode prend le constructeur et le renvoie. Dans une boucle, réaffectez-le donc à la même variable.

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

`compile_into` renvoie le même `Document` que du texte compilé, avec ses réseaux et ses positions.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Sous-circuits -->

`subcircuit` définit un bloc et `instance` en place une copie. Un paramètre dont la valeur par défaut est `None` doit être fixé dans chaque instance.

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
