<!-- schemd-doc: id=nodes; label=Nombres de los nodos; title=Encuentre una red en la simulación; summary=Cómo reciben las redes sus nombres de nodo SPICE, por qué algunas cambian de nombre y cómo leer el mapa de nodos.; category=Guías; order=30 -->

Para representar una tensión necesita el nombre de su nodo. Si el dibujo da nombre a una red, el exportador usa ese nombre y solo lo cambia cuando SPICE confundiría la red con otra.

<!-- schemd-section: id=names; title=De dónde procede un nombre -->

Estas reglas se aplican en orden a cada red:

1. Una red con un símbolo `ground` conectado es el nodo `0`.
2. Una red nombrada en el código fuente con `net=OUT` lleva ese nombre.
3. Una red con un componente `power` lleva la etiqueta de ese componente, o su tipo, en mayúsculas.
4. Todas las demás redes se numeran `N001`, `N002` y así sucesivamente.

Los números siguen el orden de las redes, por lo que un cable nuevo puede cambiarlos. Dé un nombre a la red si un script lee su tensión.

<!-- /schemd-section -->

<!-- schemd-section: id=renamed; title=Nombres que cambian -->

SPICE no distingue mayúsculas de minúsculas y schemd sí, de modo que dos redes llamadas `MID` y `mid` acabarían siendo un solo nodo. Por eso la segunda se escribe como `mid_2`. Los nombres de los componentes se tratan igual.

`GND` es un caso especial, porque SPICE lo lee como el nodo 0:

- Si el dibujo tiene un símbolo de tierra en otra red, una red llamada `GND` no es la referencia. Se escribe como `GND_2`.
- Si no hay ningún símbolo de tierra, la red llamada `GND` conserva su nombre y es la referencia.

Un nombre SPICE también debe empezar por la letra de su tarjeta. Por ello, una resistencia llamada `LOAD` en el dibujo recibe una `R` delante.

<!-- /schemd-section -->

<!-- schemd-section: id=map; title=Lea el mapa de nodos -->

`node_map` da el nodo de cada red. Su clave es la posición de la red en `Document::nets()`, así que compile el código fuente con `schemd-core` y use `export_document`.

Este programa también usa `schemd-core` directamente, así que añada también ese crate:

```sh
cargo add schemd-core@0.2.1
```

```rust
use schemd_core::Compiler;
use schemd_spice::{ExportOptions, export_document};

const SOURCE: &str = r#"
source:V1 "5 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "1 k\Omega" at (260, 100) #amber
resistor:R2 "1 k\Omega" at (440, 100) #amber
resistor:LOAD "10 k\Omega" at (560, 220) #amber [orientation=down]
ground:G1 at (560, 360) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #cyan [ortho net=MID]
R2.out -> LOAD.in #emerald [ortho net=mid]
LOAD.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut compiler = Compiler::default();
    let document = compiler.compile(SOURCE)?;
    let exported = export_document(&document, &ExportOptions::default())?;

    let components = document.components();
    for (index, net) in document.nets().iter().enumerate() {
        let pins: Vec<_> = net
            .terminals
            .iter()
            .map(|pin| format!("{}.{}", components[pin.component].id, pin.port))
            .collect();
        println!("{:<6} {}", exported.node_map[&index], pins.join(", "));
    }
    for line in exported.netlist.lines().filter(|line| line.contains("LOAD")) {
        println!("{line}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
N001   V1.positive, R1.in
MID    R1.out, R2.in
mid_2  R2.out, LOAD.in
0      LOAD.out, G1.in, V1.negative
R_LOAD mid_2 0 10k
```

La última línea es la tarjeta del componente `LOAD`. Conserve el mapa con los resultados de una simulación si desea mostrar tensiones en el dibujo.

<!-- /schemd-section -->

<!-- schemd-section: id=floating; title=Pines sin cable -->

Un pin sin conectar produce el aviso `floating-pin`, o un error en modo estricto. El exportador le asigna igualmente un nodo propio, pero muchos simuladores rechazan un nodo con una sola conexión. Conecte el pin o elimine el componente.

<!-- /schemd-section -->
