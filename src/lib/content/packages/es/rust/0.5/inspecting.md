<!-- schemd-doc: id=inspecting; label=Redes y descripciones; title=Examine un circuito compilado; summary=Recorra componentes, terminales y redes, revise el cableado, describa un circuito con palabras y compare dos versiones con una instantánea.; category=Guías; order=70 -->

El compilador sabe qué está conectado antes de dibujar nada. Un `Document` le ofrece ese conocimiento como datos de Rust, y ninguna función de esta página produce SVG.

<!-- schemd-section: id=nets; title=Componentes y redes -->

`components`, `wires` y `nets` devuelven slices. Una red enumera sus terminales, y cada uno tiene el índice de un componente y el nombre de un terminal.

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

`Component::port` da la posición de un terminal en la hoja, `option` lee una opción y `center` es el centro del componente.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Tensiones y corrientes -->

`annotations` devuelve las referencias de tensión y corriente en el orden del código fuente. El campo `mark` contiene la posición de cada una en la hoja. Si una corriente va de un componente a otro, `wire` es el índice del cable que sigue.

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

Las referencias no forman parte de ninguna red, y `audit` no las lee.

<!-- /schemd-section -->

<!-- schemd-section: id=audit; title=Revise el cableado -->

`audit` busca cableado que compila pero probablemente es incorrecto. Es una llamada aparte, para que una compilación simple no cargue con su coste.

| `Finding`                | Significado                                                       |
| ------------------------ | ----------------------------------------------------------------- |
| `ShortedSupply`          | Dos alimentaciones, o una alimentación y tierra, en una misma red |
| `MultipleDrivers`        | Dos salidas alimentan una red digital                             |
| `DuplicateConnection`    | La misma conexión está escrita dos veces                          |
| `UnconnectedComponent`   | Un componente no tiene ningún cable                               |
| `DisconnectedSubcircuit` | La hoja tiene grupos que no comparten ningún cable                |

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

No es una simulación y no lee valores. Un circuito sin avisos puede seguir siendo un mal diseño.

<!-- /schemd-section -->

<!-- schemd-section: id=describe; title=Describa el circuito con palabras -->

`describe` escribe una descripción en inglés a partir de los componentes y las redes. Sirve como texto alternativo o para un índice de búsqueda.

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

<!-- schemd-section: id=snapshot; title=Compare dos versiones -->

`snapshot` escribe como texto todos los rectángulos, posiciones y recorridos. Guárdelo en una prueba, y un cambio en el dibujo aparecerá como una diferencia legible.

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

El paquete de npm escribe el mismo texto para el mismo dibujo, así que ambos pueden compartir una instantánea. `document_json` tiene más detalles, para programas en otros lenguajes.

<!-- /schemd-section -->
