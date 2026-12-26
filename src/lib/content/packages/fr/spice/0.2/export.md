<!-- schemd-doc: id=export; label=Export; title=Exportez valeurs, sources et modèles; summary=Comment les étiquettes deviennent des valeurs SPICE, quelle carte produit chaque composant, les modèles par défaut, les deux dialectes et le mode strict.; category=Guides; order=20 -->

L’export lit le type d’un composant, son option `type` et son étiquette. Les couleurs et les positions n’ont aucun effet.

<!-- schemd-section: id=values; title=De l’étiquette à la valeur -->

Une valeur est un nombre suivi, si vous le souhaitez, d’un préfixe SI et d’une unité. Le préfixe peut aussi occuper la place de la virgule décimale.

| Étiquette    | Dans la netlist |
| ------------ | --------------- |
| `10 k\Omega` | `10k`           |
| `4k7`        | `4.7k`          |
| `4.7 \mu F`  | `4.7u`          |
| `1 M\Omega`  | `1Meg`          |
| `1 m\Omega`  | `1m`            |

Dans une étiquette, `M` majuscule signifie méga et `m` minuscule milli. SPICE ne distingue pas la casse et lit les deux comme milli, c’est pourquoi l’export écrit `Meg`.

Une unité qui ne convient pas au composant, par exemple `2.2 V` sur une résistance, donne l’avertissement `unit-mismatch`. Seul le nombre est exporté, puisque les cartes SPICE n’ont pas d’unités.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Ce que devient chaque composant -->

| Composant                                    | Carte                                                                | Sans valeur                                                           |
| -------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `resistor`, `capacitor`, `inductor`          | `R`, `C`, `L`                                                        | `1k`, `1u`, `1m`                                                      |
| `transformer`                                | Deux `L` et un `K`, avec le rapport de transformation de l’étiquette | Rapport 1:1                                                           |
| `diode`                                      | `D`                                                                  |                                                                       |
| `transistor`                                 | `Q`, `M` ou `J`                                                      |                                                                       |
| `source` de type continu, alternatif ou pile | `V` ou `I`                                                           | `5`, ou `1` en alternatif ; `1m` pour un courant                      |
| `source` avec `type=voltage-pulse`           | `V` avec `PULSE(...)`                                                | Une impulsion de 5 V                                                  |
| `source` de type commandé                    | `E`, `G`, `H` ou `F`                                                 | `1`, ou `1m` pour `G`                                                 |
| `power` avec une tension pour étiquette      | `V` de l’alimentation au nœud 0                                      | Aucune carte                                                          |
| `amplifier`                                  | `X` avec un modèle simple                                            |                                                                       |
| `switch`                                     | `R` de `1G` si ouvert, `1m` si fermé                                 |                                                                       |
| `protection`                                 | `R` de `1m`                                                          |                                                                       |
| `meter`                                      | `V` de 0 V pour un ampèremètre, `R` de `1G` pour un voltmètre        |                                                                       |
| `load`                                       | `R`                                                                  | `100`, ou `8` pour un haut-parleur et `32` pour un avertisseur sonore |

Les ports, les points de test et les connecteurs deviennent des commentaires qui nomment leur nœud. Les thyristors, triacs et IGBT sont ignorés avec l’avertissement `unsupported-variant`, et tout autre composant avec `unsupported-kind`. Un composant ignoré laisse un commentaire dans la netlist.

Écrivez une forme d’onde comme étiquette d’une source d’impulsions, par exemple `PULSE(0 3.3 0 1n 1n 5u 10u)` ou `SIN(0 1 1k)`. Elle est copiée telle quelle.

<!-- /schemd-section -->

<!-- schemd-section: id=models; title=Modèles par défaut -->

Les diodes, transistors et amplificateurs ont besoin d’un modèle. L’export en ajoute un petit pour chaque type présent dans le dessin, ce qui suffit pour voir si un circuit fonctionne en principe. Aucun ne décrit un composant réel, remplacez-les donc avant de vous fier à un chiffre.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
power:VCC "5 V" at (100, 80) #rose
resistor:R1 "330 \Omega" at (100, 200) #amber [orientation=down]
diode:D1 "LED" at (100, 340) #emerald [type=led orientation=down]
ground:G1 at (100, 460) #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho net=A]
D1.cathode -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let with = export_source(SOURCE, &ExportOptions::default())?;
    print!("{}", with.netlist);

    let options = ExportOptions {
        include_models: false,
        ..ExportOptions::default()
    };
    let without = export_source(SOURCE, &options)?;
    assert!(!without.netlist.contains(".model"));
    Ok(())
}
```

<!-- schemd-output -->

```spice
* Engineering schematic
* Generated by schemd-spice 0.2.0 (ngspice)

VCC 5_V 0 DC 5
R1 5_V A 330
D1 A 0 D_LED

* Default device models
.model D_LED D(IS=1e-20 N=2.0 RS=2)

.end
```

Avec `include_models: false`, les noms restent dans les cartes et votre propre bibliothèque doit les définir. Un amplificateur devient alors une source `E` dont le gain est `default_opamp_gain`, soit 100 000.

<!-- /schemd-section -->

<!-- schemd-section: id=dialects; title=ngspice et LTspice -->

`SpiceDialect::NgSpice` est la valeur par défaut. La version 0.2 écrit les mêmes cartes pour les deux programmes, et seule la deuxième ligne du fichier nomme le dialecte. Indiquez-le malgré tout, afin que vos fichiers soient corrects si une version ultérieure doit les écrire autrement.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Avertissements et mode strict -->

Sans le mode strict, l’export renvoie toujours une netlist, et `warnings` contient tout ce qu’il a dû supposer. Avec `strict: true`, chacune de ces suppositions est une erreur qui porte la ligne du composant.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
resistor:R1 at (100, 100) #amber
resistor:R2 "2.2 V" at (260, 100) #amber
R1.out -> R2.in #amber
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let exported = export_source(SOURCE, &ExportOptions::default())?;
    for warning in &exported.warnings {
        println!("{warning}");
    }
    let strict = ExportOptions {
        strict: true,
        ..ExportOptions::default()
    };
    assert!(export_source(SOURCE, &strict).is_err());
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[floating-pin] line 2: unconnected terminal R1.in; assigned floating node NC_R1_in (hint: wire this terminal to a net or ground)
warning[missing-value] line 2: resistor R1 has no value label; defaulting to 1k (hint: add an engineering value label such as "10 k\Omega" or "100 nF")
warning[floating-pin] line 3: unconnected terminal R2.out; assigned floating node NC_R2_out (hint: wire this terminal to a net or ground)
warning[unit-mismatch] line 3: resistor R2 label '2.2 V' is not a resistance in \Omega; only its number is exported (hint: use a unit that fits the part, or leave the unit out)
```

Utilisez le mode strict dans une compilation automatique, et le réglage par défaut tant que vous dessinez.

<!-- /schemd-section -->
