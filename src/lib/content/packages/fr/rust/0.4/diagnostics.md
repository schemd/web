<!-- schemd-doc: id=diagnostics; label=Diagnostics; title=Signalez les erreurs de la source; summary=Lisez les champs de schemd_core::Error, affichez un rapport avec la ligne fautive, réunissez plusieurs erreurs à la fois et fixez des limites.; category=Guides; order=40 -->

Toutes les fonctions qui peuvent échouer renvoient `schemd_core::Error`. Ce type implémente `std::error::Error`, et `?` fonctionne donc dans vos propres fonctions. La personne qui a écrit le dessin sera toutefois mieux aidée par le rapport ci-dessous, qui montre la ligne de la source.

<!-- schemd-section: id=report; title=Afficher un rapport -->

```rust
const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitr:C1 "1 uF" at (260, 100) #cyan
R1.out -> C1.in #amber"#;

fn main() {
    if let Err(error) = schemd_core::compile(SOURCE) {
        println!("{error}\n");
        print!("{}", error.render_report(SOURCE));
    }
}
```

<!-- schemd-output -->

```text
line 2:1 (reference/unknown-kind) unknown component kind 'capacitr'

error[reference/unknown-kind]: unknown component kind 'capacitr'
 --> line 2:1
  |
2 | capacitr:C1 "1 uF" at (260, 100) #cyan
  | ^^^^^^^^
 = hint: did you mean 'capacitor'?
```

<!-- /schemd-section -->

<!-- schemd-section: id=fields; title=Champs d’une erreur -->

| Champ                  | Contenu                                                             |
| ---------------------- | ------------------------------------------------------------------- |
| `code`                 | L’un de neuf groupes, comme `Code::Reference` ou `Code::Routing`    |
| `subcode`              | Le cas exact, comme `Subcode::InvalidPort`                          |
| `line`                 | Ligne de la source à partir de 1, ou 0 si l’erreur n’a pas de ligne |
| `column`, `end_column` | Début et fin dans cette ligne, lorsqu’ils sont connus               |
| `message`              | Ce qui est erroné                                                   |
| `hint`                 | Ce qu’il faut écrire, lorsque le compilateur peut le dire           |

Dans un programme, distinguez les cas par `subcode`, car la formulation des messages peut changer. Les deux enums peuvent recevoir de nouvelles valeurs dans une version ultérieure, c’est pourquoi Rust exige pour eux un cas `_`. `as_str` donne les noms qu’utilise le paquet npm.

<!-- /schemd-section -->

<!-- schemd-section: id=several; title=Réunir plusieurs erreurs -->

`compile` s’arrête à la première erreur. `diagnose` continue et renvoie tout ce qui peut être trouvé en une passe, ou une liste vide si le dessin compile.

```rust
use schemd_core::{Compiler, Options, render_diagnostics};

const SOURCE: &str = r#"resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 at (260, 100) #cyan [type=polarised]
R1.out -> C2.in #amber"#;

fn main() {
    let mut compiler = Compiler::default();
    let errors = compiler.diagnose(SOURCE, Options::default());
    for error in &errors {
        println!("{} {}", error.line, error.subcode.as_str());
    }
    println!();
    print!("{}", render_diagnostics(SOURCE, &errors));
}
```

<!-- schemd-output -->

```text
2 malformed-option
3 unknown-component

error[option/malformed-option]: invalid value 'polarised' for capacitor option 'type'
 --> line 2:1
  |
2 | capacitor:C1 at (260, 100) #cyan [type=polarised]
  | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'polarized'? valid values: fixed, variable, polarized

error[reference/unknown-component]: unknown component 'C2'
 --> line 3:1
  |
3 | R1.out -> C2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
```

Si la source a des sous-circuits, `diagnose` ne renvoie que la première erreur. Corrigez-la et appelez de nouveau la fonction.

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Étiquettes recouvertes -->

Une étiquette posée sur un fil n’est pas une erreur, mais elle se lit mal. `check_label_overlaps` énumère ces cas et nomme un côté libre lorsqu’il y en a un.

```rust
const SOURCE: &str = r#"
port:IN "Input" at (80, 100) #blue
capacitor:C1 "100 nF" at (240, 200) #cyan [orientation=down]
ground:G1 at (240, 340) #slate
IN.out -> C1.in #blue [ortho]
C1.out -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let overlaps = document.check_label_overlaps();
    println!("{}", overlaps.len());
    for overlap in overlaps {
        let id = document.components()[overlap.component].id;
        println!("{id}: {:?}", overlap.suggested_label_pos);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
3
C1: Some("left")
C1: Some("left")
G1: Some("bottom")
```

Écrivez la proposition dans la source sous la forme `[label-pos=...]`. `check_annotation_overlaps` énumère les composants, les étiquettes et les fils qui se trouvent sous une référence de tension ou de courant. Déplacez une telle référence avec `[side=...]`.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limites pour les textes d’autrui -->

`Options::limits` borne le travail pour un dessin. Les valeurs par défaut conviennent à vos propres fichiers, jusqu’à 100 000 composants et 512 références de tension et de courant. Fixez des valeurs beaucoup plus basses dans un service public.

```rust
use schemd_core::{Compiler, Limits, Options};

fn main() {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 1,
            connections: 400,
            ..Limits::default()
        },
        ..Options::default()
    };
    let source = "resistor:R1 at (100, 100) #amber\nresistor:R2 at (260, 100) #amber";
    let mut compiler = Compiler::default();
    if let Err(error) = compiler.compile_with(source, options) {
        println!("{error}");
    }
}
```

<!-- schemd-output -->

```text
line 2 (limit/other) component limit
```

Le crate ne contient pas de code `unsafe`, ne lit aucun fichier et n’ouvre aucune connexion.

<!-- /schemd-section -->
