<!-- schemd-doc: id=netlist-and-cli; label=Netlist et ligne de commande; title=Écrivez une netlist KiCad et utilisez le programme; summary=Exportez un dessin en fichier .net de KiCad, et importez ou exportez des fichiers avec le programme schemd-kicad.; category=Guides; order=40 -->

Une netlist KiCad énumère les composants d’un circuit et les broches de chaque réseau. D’autres programmes peuvent la lire pour comparer un dessin à une carte. Le crate écrit ce fichier à partir de toute source schemd, qu’elle vienne ou non de KiCad.

<!-- schemd-section: id=netlist; title=Exporter une netlist -->

```rust
use schemd_kicad::export_kicad_netlist;

const SOURCE: &str = r#"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    print!("{}", export_kicad_netlist(SOURCE)?);
    Ok(())
}
```

<!-- schemd-output -->

```kicad
(export (version "E")
  (design
    (source "Engineering schematic")
    (tool "schemd-kicad 0.1.0")
  )
  (components
    (comp (ref "R1")
      (value "10 k")
      (libsource (lib "schemd") (part "resistor"))
    )
    (comp (ref "C1")
      (value "100 nF")
      (libsource (lib "schemd") (part "capacitor"))
    )
  )
  (nets
    (net (code "1") (name "OUT")
      (node (ref "R1") (pin "out") (pinfunction "out"))
      (node (ref "C1") (pin "in") (pinfunction "in"))
    )
  )
)
```

Si vous avez déjà compilé la source, passez le document à `export_kicad_netlist_document` et évitez une seconde compilation.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Ce que la netlist ne contient pas -->

Les broches portent les noms de bornes de schemd, comme `in` et `out`, là où une bibliothèque KiCad a des numéros. Il n’y a pas d’empreintes non plus. Le fichier sert donc à la comparaison et à vos propres outils. Une carte a besoin des deux, commencez-la donc dans KiCad.

<!-- /schemd-section -->

<!-- schemd-section: id=install; title=Installer le programme -->

```sh
cargo install schemd-kicad --version 0.1.0 --features cli --locked
```

Il a deux commandes, `import` et `export-netlist`.

<!-- /schemd-section -->

<!-- schemd-section: id=commands; title=Convertir des fichiers -->

<!-- schemd-file: rc.schemd -->

```schemd bounds="auto" title="RC pair"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
```

<!-- schemd-run: schemd-kicad -->

```sh
schemd-kicad export-netlist rc.schemd -o rc.net
grep -c "(node" rc.net
```

<!-- schemd-output -->

```text
2
```

Pour un schéma, écrivez la source dans un fichier et dessinez-le avec le programme `schemd` de [`schemd-core`](/docs/rust/latest/cli) :

```sh
schemd-kicad import board.kicad_sch --title "Main board" -o board.schemd
schemd board.schemd -o board.svg
```

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Options -->

| Option                        | Sens                                                              |
| ----------------------------- | ----------------------------------------------------------------- |
| `--strict`                    | Refuse les sous-feuilles et les symboles sans composant propre    |
| `--layout <preserve or auto>` | Garde les positions ou les omet                                   |
| `--scale <NUMBER>`            | Unités par millimètre, 10 par défaut                              |
| `--standard <ieee or iec>`    | Les symboles à utiliser                                           |
| `--title <TITLE>`             | Remplace le titre de la feuille                                   |
| `--no-verify`                 | Saute la comparaison des connexions                               |
| `-o`, `--output`              | Écrit dans un fichier. La sortie standard est utilisée par défaut |

Toutes sauf `-o` appartiennent à `import`. Le programme lit l’entrée standard lorsqu’aucun fichier n’est nommé.

<!-- /schemd-section -->

<!-- schemd-section: id=scripts; title=Garder un dessin à jour -->

Les avertissements vont sur l’erreur standard. Le code de sortie est 1 si la conversion a échoué. Dans une tâche d’intégration continue, importez à nouveau le schéma et comparez le résultat au fichier enregistré dans le dépôt :

```sh
schemd-kicad import board.kicad_sch -o /tmp/board.schemd
diff board.schemd /tmp/board.schemd
```

`diff` se termine par une erreur lorsque le schéma a changé et que son dessin ne l’a pas fait.

<!-- /schemd-section -->
