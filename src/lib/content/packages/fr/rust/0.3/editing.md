<!-- schemd-doc: id=editing; label=Modification et récupération; title=Modifiez la source depuis un programme; summary=Appliquez des modifications qui gardent les commentaires, fixez les positions dans le texte, mettez un dessin en forme et relisez la source depuis un SVG.; category=Guides; order=80 -->

Un programme qui modifie un dessin ne devrait pas toucher aux lignes qui ne le concernent pas. `patch_source` travaille sur le texte lui-même, et les commentaires, l’espacement et l’ordre des lignes demeurent donc.

<!-- schemd-section: id=patch; title=Appliquer des modifications -->

```rust
use schemd_core::{Edit, Point, patch_source};

const SOURCE: &str = r#"// Bias network, see page 4
resistor:R1 "10 k" at (100, 100) #amber
resistor:R2 "10 k" at (260, 100) #amber

R1.out -> R2.in #amber"#;

fn main() -> Result<(), schemd_core::Error> {
    let edited = patch_source(
        SOURCE,
        &[
            Edit::SetLabel { id: "R1", label: "47 k" },
            Edit::SetOption { id: "R2", key: "type", value: Some("variable") },
            Edit::AddComponent {
                kind: "ground",
                id: "G1",
                label: "",
                at: Some(Point { x: 420.0, y: 180.0 }),
                color: "#slate",
                options: &[],
            },
            Edit::AddConnection { from: "R2.out", to: "G1.in", color: "#slate", options: &["ortho"] },
        ],
    )?;
    println!("{edited}");
    schemd_core::compile(&edited)?;
    Ok(())
}
```

<!-- schemd-output -->

```text
// Bias network, see page 4
resistor:R1 "47 k" at (100, 100) #amber
resistor:R2 "10 k" at (260, 100) #amber [type=variable]
ground:G1 at (420, 180) #slate

R1.out -> R2.in #amber
R2.out -> G1.in #slate [ortho]
```

Les autres modifications sont `Move`, `RemoveComponent` et `RemoveConnection`. Elles s’appliquent dans l’ordre, et si l’une échoue, une erreur est renvoyée sans aucun nouveau texte. Compilez le résultat avant de l’enregistrer, car une modification valide peut donner un dessin qui ne compile pas, par exemple lorsqu’elle place un composant sur un autre. `RemoveComponent` avec `remove_connections` supprime aussi les références de tension et de courant du composant, et `RemoveConnection` supprime les courants qui suivent la connexion.

<!-- /schemd-section -->

<!-- schemd-section: id=materialize; title=Écrire les positions dans le texte -->

Les composants sans coordonnées sont placés par le compilateur. `materialize_placements` inscrit ces positions dans la source, afin qu’elles ne changent plus quand un composant est ajouté. Avec `true` comme second argument, les positions relatives sont remplacées aussi.

```rust
const SOURCE: &str = r#"resistor:R1 "1 k" #amber
resistor:R2 "2 k" right-of R1 by 80 #amber
R1.out -> R2.in #amber"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    println!("{}\n", document.materialize_placements(SOURCE, false));
    println!("{}", document.materialize_placements(SOURCE, true));
    Ok(())
}
```

<!-- schemd-output -->

```text
resistor:R1 "1 k" at (126, 120) #amber
resistor:R2 "2 k" right-of R1 by 80 #amber
R1.out -> R2.in #amber

resistor:R1 "1 k" at (126, 120) #amber
resistor:R2 "2 k" at (298, 120) #amber
R1.out -> R2.in #amber
```

<!-- /schemd-section -->

<!-- schemd-section: id=format; title=Mettre un dessin en forme -->

`format` réécrit tout le dessin dans la forme standard, d’après ce que le compilateur a compris, et deux sources de même sens donnent le même texte. Les commentaires sont perdus. Les positions relatives deviennent des coordonnées, et les sous-circuits deviennent leurs composants. Utilisez-le pour la sortie d’un programme, et `patch_source` pour les fichiers que des personnes écrivent.

<!-- /schemd-section -->

<!-- schemd-section: id=recover; title=Relire la source depuis un SVG -->

Un SVG en mode full contient les données nécessaires pour reconstruire sa source. `parse_schematic_svg` les lit dans `components`, `connections` et `annotations`, et énumère dans `lost` ce que le SVG ne contient pas.

```rust
use schemd_core::{Mode, RenderOptions, parse_schematic_svg};

const SOURCE: &str = r#"// Input stage
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
IN.out -> R1.in #blue"#;

fn main() -> Result<(), schemd_core::Error> {
    let svg = schemd_core::compile(SOURCE)?.render(RenderOptions {
        mode: Mode::Full,
        ..RenderOptions::default()
    })?;
    let recovered = parse_schematic_svg(&svg)?;
    println!("{}", recovered.source);
    println!("{:?}", recovered.lost);
    Ok(())
}
```

<!-- schemd-output -->

```text
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber

IN.out -> R1.in #blue [line]
["component-variant", "net-name"]
```

Cela fonctionne aussi avec un SVG du paquet npm. Ce n’est pas le cas avec la sortie de `to_resvg_svg`, qui n’a pas ces données.

<!-- /schemd-section -->
