<!-- schemd-doc: id=nodes; label=Noms des nœuds; title=Retrouvez un réseau dans la simulation; summary=Comment les réseaux reçoivent leurs noms de nœud SPICE, pourquoi certains sont renommés et comment lire la table des nœuds.; category=Guides; order=30 -->

Pour tracer une tension, il vous faut le nom de son nœud. Lorsque le dessin nomme un réseau, l’export reprend ce nom, et il ne le modifie que si SPICE confondait ce réseau avec un autre.

<!-- schemd-section: id=names; title=D’où vient un nom -->

Ces règles sont essayées dans l’ordre pour chaque réseau :

1. Un réseau relié à un symbole `ground` est le nœud `0`.
2. Un réseau nommé dans la source par `net=OUT` porte ce nom.
3. Un réseau avec un composant `power` porte l’étiquette de ce composant, ou son type, en majuscules.
4. Tous les autres réseaux sont numérotés `N001`, `N002` et ainsi de suite.

Les numéros suivent l’ordre des réseaux, un nouveau fil peut donc les changer. Nommez un réseau si un script lit sa tension.

<!-- /schemd-section -->

<!-- schemd-section: id=renamed; title=Les noms qui changent -->

SPICE ne distingue pas les majuscules des minuscules, alors que schemd le fait, et deux réseaux appelés `MID` et `mid` deviendraient un seul nœud. Le second s’écrit donc `mid_2`. Les noms de composants sont traités de la même façon.

`GND` est un cas particulier, car SPICE le lit comme le nœud 0 :

- Si le dessin a un symbole de masse sur un autre réseau, un réseau nommé `GND` n’est pas la référence. Il s’écrit `GND_2`.
- Sans aucun symbole de masse, le réseau nommé `GND` garde son nom et sert de référence.

Un nom SPICE doit en outre commencer par la lettre de sa carte. Une résistance appelée `LOAD` dans le dessin reçoit donc un `R` devant son nom.

<!-- /schemd-section -->

<!-- schemd-section: id=map; title=Lire la table des nœuds -->

`node_map` donne le nœud de chaque réseau. Sa clé est la position du réseau dans `Document::nets()` ; compilez donc la source avec `schemd-core` et utilisez `export_document`.

Ce programme utilise également `schemd-core` directement. Ajoutez donc aussi ce crate :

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

La dernière ligne est la carte du composant `LOAD`. Conservez la table avec les résultats d’une simulation si vous voulez afficher les tensions sur le dessin.

<!-- /schemd-section -->

<!-- schemd-section: id=floating; title=Broches sans fil -->

Une broche non reliée donne l’avertissement `floating-pin`, ou une erreur en mode strict. L’export lui attribue tout de même un nœud propre, mais de nombreux simulateurs refusent un nœud à une seule connexion. Reliez la broche, ou retirez le composant.

<!-- /schemd-section -->
