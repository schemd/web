<!-- schemd-doc: id=nodes; label=Knotennamen; title=Finden Sie ein Netz in der Simulation; summary=Wie Netze ihre SPICE-Knotennamen erhalten, warum manche umbenannt werden und wie Sie die Knotentabelle lesen.; category=Anleitungen; order=30 -->

Um eine Spannung darzustellen, brauchen Sie den Namen ihres Knotens. Benennt die Zeichnung ein Netz, verwendet der Export diesen Namen. Er ändert ihn nur, wenn SPICE das Netz sonst mit einem anderen verwechseln würde.

<!-- schemd-section: id=names; title=Woher ein Name kommt -->

Diese Regeln werden für jedes Netz der Reihe nach angewendet:

1. Ein Netz mit einem angeschlossenen Symbol `ground` ist der Knoten `0`.
2. Ein Netz, das im Quelltext mit `net=OUT` benannt ist, trägt diesen Namen.
3. Ein Netz mit einem Bauteil `power` trägt dessen Beschriftung oder dessen Typ in Großbuchstaben.
4. Alle anderen Netze werden als `N001`, `N002` und so weiter nummeriert.

Die Nummern folgen der Reihenfolge der Netze, eine neue Leitung kann sie also ändern. Benennen Sie ein Netz, wenn ein Skript seine Spannung liest.

<!-- /schemd-section -->

<!-- schemd-section: id=renamed; title=Namen, die sich ändern -->

SPICE unterscheidet Groß- und Kleinbuchstaben nicht, schemd schon. Zwei Netze namens `MID` und `mid` würden daher zu einem Knoten. Das zweite wird deshalb als `mid_2` geschrieben. Bauteilnamen werden ebenso behandelt.

`GND` ist ein Sonderfall, weil SPICE es als Knoten 0 liest:

- Hat die Zeichnung ein Massesymbol an einem anderen Netz, so ist ein Netz namens `GND` nicht der Bezugspunkt. Es wird als `GND_2` geschrieben.
- Ohne jedes Massesymbol behält das Netz namens `GND` seinen Namen und ist der Bezugspunkt.

Ein SPICE-Name muss außerdem mit dem Buchstaben seiner Karte beginnen. Ein Widerstand, der in der Zeichnung `LOAD` heißt, erhält daher ein vorangestelltes `R`.

<!-- /schemd-section -->

<!-- schemd-section: id=map; title=Knotentabelle lesen -->

`node_map` gibt den Knoten jedes Netzes an. Der Schlüssel ist die Position des Netzes in `Document::nets()`. Kompilieren Sie den Quelltext daher mit `schemd-core` und verwenden Sie `export_document`.

Dieses Programm verwendet auch `schemd-core` direkt. Fügen Sie dieses Crate deshalb ebenfalls hinzu:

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

Die letzte Zeile ist die Karte des Bauteils `LOAD`. Bewahren Sie die Tabelle bei den Ergebnissen einer Simulation auf, wenn Sie Spannungen in der Zeichnung anzeigen möchten.

<!-- /schemd-section -->

<!-- schemd-section: id=floating; title=Pins ohne Leitung -->

Ein nicht angeschlossener Pin ergibt die Warnung `floating-pin`, im strengen Modus einen Fehler. Der Export gibt ihm trotzdem einen eigenen Knoten, doch viele Simulatoren lehnen einen Knoten mit nur einer Verbindung ab. Schließen Sie den Pin an, oder entfernen Sie das Bauteil.

<!-- /schemd-section -->
