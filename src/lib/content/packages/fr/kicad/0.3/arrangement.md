<!-- schemd-doc: id=arrangement; label=Disposition; title=Gardez ou changez la disposition; summary=Conservez les positions de KiCad ou laissez le compilateur placer les composants, réglez l’échelle et comprenez la vérification qui suit.; category=Guides; order=30 -->

Un schéma est souvent disposé avec soin, et l’import garde donc les positions par défaut. Les fils font exception. Le compilateur les trace à nouveau, et un angle fait dans KiCad n’est pas repris.

<!-- schemd-section: id=modes; title=Deux modes -->

| `layout`               | Positions                                                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| `LayoutMode::Preserve` | Celles de KiCad, multipliées par `scale`. C’est la valeur par défaut           |
| `LayoutMode::Auto`     | Aucune dans la source. Le compilateur place les composants au moment du dessin |

Choisissez `Auto` pour un petit circuit dont les composants sont très écartés sur la page KiCad. La source est alors plus courte, et plus facile à modifier à la main.

<!-- schemd-file: rc.kicad_sch -->

```kicad
(kicad_sch (version 20231120)
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:C" (symbol "C_1_1"
      (pin passive line (at 0 3.81 270) (length 2.54) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 2.54) (name "~") (number "2")))))
  (symbol (lib_id "Device:R") (at 60 50 90) (unit 1)
    (property "Reference" "R1") (property "Value" "1k"))
  (symbol (lib_id "Device:C") (at 75 60 0) (unit 1)
    (property "Reference" "C1") (property "Value" "100n"))
  (wire (pts (xy 63.81 50) (xy 75 50)))
  (wire (pts (xy 75 50) (xy 75 56.19)))
  (label "OUT" (at 70 50 0)))
```

```rust
use schemd_kicad::{ImportOptions, LayoutMode, import_kicad_sch};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sheet = std::fs::read_to_string("rc.kicad_sch")?;
    for layout in [LayoutMode::Preserve, LayoutMode::Auto] {
        let options = ImportOptions {
            layout,
            ..ImportOptions::default()
        };
        println!("{layout:?}\n{}", import_kicad_sch(&sheet, &options)?.dsl);
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
Preserve
resistor:R1 "1k" at (120, 120) #amber
capacitor:C1 "100n" at (270, 220) #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

Auto
resistor:R1 "1k" #amber
capacitor:C1 "100n" #cyan [orientation=down]

C1.in -> R1.out #amber [ortho net=OUT]

```

<!-- /schemd-section -->

<!-- schemd-section: id=scale; title=L’échelle -->

KiCad mesure en millimètres et schemd en unités de dessin. Avec le `scale` par défaut de 10, un millimètre fait 10 unités. En proportion, les symboles de schemd sont plus grands que ceux de KiCad, et des composants proches pourraient se recouvrir. L’import procède en deux étapes :

1. Si les deux composants les plus proches devaient être à moins de 120 unités l’un de l’autre, l’échelle augmente jusqu’à ce que ce ne soit plus le cas, au plus à quatre fois sa valeur.
2. Si le dessin ne convient toujours pas, il est essayé de nouveau à 1,5 fois l’échelle, trois fois de plus au maximum.

Un `scale` plus grand laisse davantage de place aux étiquettes. La seconde étape a besoin de la vérification décrite plus bas et n’a pas lieu si vous désactivez celle-ci.

Si l’import se termine par une erreur de géométrie, deux composants sont trop proches dans KiCad ou un fil n’a pas de passage. Déplacez les composants dans KiCad, ou utilisez `LayoutMode::Auto`.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Symboles et titre -->

`standard: Standard::Iec` dessine les résistances et d’autres composants avec les symboles IEC, auxquels beaucoup d’utilisateurs européens de KiCad s’attendent. Le `title` remplace celui du cartouche de la feuille. Les deux sont écrits dans la source.

<!-- /schemd-section -->

<!-- schemd-section: id=verification; title=La vérification des connexions -->

La source compilée doit avoir les mêmes réseaux que le schéma. On détecte ainsi une erreur de l’import ou un composant placé sur un fil. `verify_topology: false` saute la vérification et renvoie la source avec `verified: false`.

Ne la sautez que pour examiner un schéma qui échoue. La source peut alors contenir des erreurs, et vous pouvez la compiler pour voir où elles sont.

<!-- /schemd-section -->
