<!-- schemd-doc: id=import; label=Ce qui est lu; title=Ce que lit l’import KiCad; summary=Les fichiers, fils, étiquettes et symboles que comprend import_kicad_sch, le composant que devient chaque symbole et ce que refuse le mode strict.; category=Guides; order=20 -->

Un fichier `.kicad_sch` contient le dessin de chaque symbole, l’import n’a donc besoin d’aucune bibliothèque KiCad. Il y prend les broches, applique la rotation et le miroir du symbole, puis suit les fils de broche en broche pour savoir lesquelles sont reliées.

<!-- schemd-section: id=connections; title=Connexions -->

Deux broches sont sur le même réseau lorsqu’elles sont réunies par :

- Un fil, même s’il se termine au milieu d’un autre.
- Un point de jonction à un croisement de fils. Des fils qui se croisent sans point restent séparés.
- Des étiquettes de même nom. Les étiquettes locales, globales et hiérarchiques sont traitées de la même façon.
- Des symboles d’alimentation de même valeur.

Les symboles de masse sont réunis même si leurs noms diffèrent. `GND`, `GNDA`, `GNDD`, `GNDPWR`, `Earth` et `0V` deviennent tous une seule masse. Une carte qui sépare ses masses analogique et numérique perd donc cette distinction dans le dessin. Aucun avertissement n’est donné.

Les bus et leurs entrées ne sont pas lus.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Quel composant devient un symbole -->

Le nom du symbole de bibliothèque en décide, avec son nombre de broches.

| Symbole KiCad                                                                          | Composant schemd                                           |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `Device:R`, `R_…`, `Thermistor…`, `Varistor…`                                          | `resistor`                                                 |
| `Device:C`, `C_…`, `CP…`                                                               | `capacitor`, polarisé si le symbole l’est                  |
| `Device:L`, `L_…`                                                                      | `inductor`                                                 |
| Tout `Transformer…` à quatre broches                                                   | `transformer`                                              |
| `Device:D`, `D_…`, `LED…`, et la bibliothèque `Diode`                                  | `diode`, avec les types Schottky, Zener, LED et photodiode |
| `Device:Q_…`, `Transistor_BJT`, `Transistor_FET`, à trois broches                      | `transistor`                                               |
| `Device:Battery…`, ainsi que `VDC`, `VSIN`, `VPULSE`, `IDC`, `ISIN` pour la simulation | `source`                                                   |
| `Amplifier_Operational`, `Comparator`, à trois ou cinq broches                         | `amplifier`                                                |
| `Switch` à deux broches                                                                | `switch`                                                   |
| `Device:Fuse`, `Crystal`, `Resonator`, `Lamp`, `Speaker`, `Buzzer`, `Motor`            | `protection`, `resonator` ou `load`                        |
| `power:…`                                                                              | `ground` ou `power`                                        |
| Tout le reste                                                                          | `ic`, avec les broches du même côté que dans KiCad         |

Un transistor dont le nom n’indique pas le type est considéré comme NPN, ou comme canal N dans la bibliothèque FET. Vérifiez-le pour des composants tels que `BC557`, et ajoutez `type=pnp` à la source là où il le faut.

<!-- /schemd-section -->

<!-- schemd-section: id=chips; title=Puces et connecteurs -->

Un microcontrôleur ou un connecteur devient un `ic`. Ses bornes portent les noms des broches, ou leurs numéros lorsqu’une broche n’a pas de nom. Les caractères que schemd n’admet pas dans une borne sont remplacés, et un nom répété, comme un second `GND`, reçoit un numéro.

KiCad dessine un amplificateur opérationnel double en plusieurs unités, chacune avec son propre symbole. Une unité à deux entrées et une sortie devient un `amplifier`. Celle qui ne contient que les broches d’alimentation devient un `ic`.

<!-- /schemd-section -->

<!-- schemd-section: id=reports; title=Avertissements, erreurs et mode strict -->

| Code                | Quand                                                       | Avec `strict: true` |
| ------------------- | ----------------------------------------------------------- | ------------------- |
| `unsupported-sheet` | Le schéma contient une sous-feuille, qui n’est pas ouverte  | Erreur              |
| `pinless-symbol`    | Un symbole n’a pas de broches dans le fichier et est ignoré | Erreur              |
| `unmapped-symbol`   | Un symbole deviendrait un `ic`. Non signalé par défaut      | Erreur              |
| `empty-schematic`   | Il n’y a aucun composant à importer                         | Erreur, toujours    |
| `invalid-root`      | Le fichier n’est pas un fichier `.kicad_sch`                | Erreur, toujours    |
| `topology-mismatch` | Les connexions du résultat diffèrent du schéma              | Erreur, toujours    |

```rust
use schemd_kicad::{ImportOptions, import_kicad_sch};

const SHEET: &str = r#"(kicad_sch (version 20231120)
  (lib_symbols (symbol "Sensor:TMP36" (symbol "TMP36_1_1"
    (pin power_in line (at -7.62 0 0) (length 2.54) (name "VS") (number "1"))
    (pin output line (at 7.62 0 180) (length 2.54) (name "VOUT") (number "2")))))
  (symbol (lib_id "Sensor:TMP36") (at 100 60 0) (unit 1)
    (property "Reference" "U1") (property "Value" "TMP36")))"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sensor = import_kicad_sch(SHEET, &ImportOptions::default())?;
    print!("{}", sensor.dsl);

    let strict = ImportOptions {
        strict: true,
        ..ImportOptions::default()
    };
    if let Err(error) = import_kicad_sch(SHEET, &strict) {
        println!("{error}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
ic:U1 "TMP36" at (120, 120) #blue [left=VS right=VOUT]
error[unmapped-symbol] line 5: symbol U1 (Sensor:TMP36) has no native schemd primitive mapping (hint: disable strict mode to import unknown symbols as generic IC blocks)
```

<!-- /schemd-section -->

<!-- schemd-section: id=sheets; title=Projets à plusieurs feuilles -->

Chaque feuille est un fichier `.kicad_sch` distinct. Importez-les une par une et placez les dessins l’un sous l’autre. Les réseaux qui continuent sur une autre feuille ne sont pas réunis, mais leurs étiquettes montrent où ils se poursuivent.

<!-- /schemd-section -->
