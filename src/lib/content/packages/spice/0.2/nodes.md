<!-- schemd-doc: id=nodes; label=Node names; title=Find a net in the simulation; summary=How nets get their SPICE node names, why some are renamed, and how to read the node map.; category=Guides; order=30 -->

To plot a voltage you need the name of its node. Where the drawing names a net, the exporter uses that name, and it makes a change only when SPICE would confuse the net with another one.

<!-- schemd-section: id=names; title=Where a name comes from -->

These rules are tried in order for each net:

1. A net with a wired `ground` symbol is node `0`.
2. A net named in the source with `net=OUT` has that name.
3. A net with a `power` part has the label of that part, or its type, in capital letters.
4. All other nets are numbered `N001`, `N002` and so on.

The numbers follow the order of the nets, so a new wire can change them. Give a net a name if a script reads its voltage.

<!-- /schemd-section -->

<!-- schemd-section: id=renamed; title=Names that change -->

SPICE does not distinguish capital from small letters, while schemd does, and so two nets called `MID` and `mid` would become one node. The second is therefore written as `mid_2`. Part names are treated in the same way.

`GND` is a special case, because SPICE reads it as node 0:

- If the drawing has a ground symbol on another net, a net named `GND` is not the reference. It is written as `GND_2`.
- Without any ground symbol, the net named `GND` keeps its name and is the reference.

A SPICE name must also begin with the letter of its card. A resistor called `LOAD` in the drawing therefore receives an `R` in front.

<!-- /schemd-section -->

<!-- schemd-section: id=map; title=Read the node map -->

`node_map` gives the node of every net. Its key is the position of the net in `Document::nets()`, so compile the source with `schemd-core` and use `export_document`.

This program also uses `schemd-core` directly, so add that crate too:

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

The last line is the card of the part `LOAD`. Keep the map with the results of a simulation if you want to show voltages on the drawing.

<!-- /schemd-section -->

<!-- schemd-section: id=floating; title=Pins with no wire -->

A pin that is not connected gives the warning `floating-pin`, or an error in strict mode. The exporter still gives it a node of its own, but many simulators refuse a node with only one connection. Connect the pin, or remove the part.

<!-- /schemd-section -->
