<!-- schemd-doc: id=import; label=Import; title=Importez une netlist SPICE; summary=Ce qu’import_spice conserve, simplifie et abandonne, comment il signale chaque perte et comment il vérifie les connexions.; category=Guides; order=40 -->

Une netlist destinée à un simulateur contient plus qu’un dessin ne peut montrer. `import_spice` garde les composants, leurs connexions et une étiquette pour chacun. Les informations sur le circuit qui n’y trouvent pas place sont signalées avec leur numéro de ligne.

<!-- schemd-section: id=read; title=Ce qui est lu -->

| Carte                     | Devient                                                                 |
| ------------------------- | ----------------------------------------------------------------------- |
| `R`, `C`, `L`             | `resistor`, `capacitor`, `inductor`                                     |
| Paires de `L` avec un `K` | Un `transformer`, avec le rapport de transformation pour étiquette      |
| `D`, `Q`, `M`, `J`        | `diode` ou `transistor`, le type étant tiré de `.model`                 |
| `V`, `I`                  | `source`                                                                |
| `E`, `G`                  | Une `source` commandée, si la carte a deux nœuds de commande et un gain |
| `X`                       | `ic`, avec les noms de broches de `.subckt` s’il est dans le fichier    |

Les lignes qui commencent par `+` prolongent la carte précédente. Les commentaires sont ignorés. La première ligne est le titre, comme dans SPICE lui-même. Un fichier qui commence directement par un composant est une erreur courante, que le crate signale par `missing-title` ou `title-like-part`.

<!-- /schemd-section -->

<!-- schemd-section: id=losses; title=Ce qui est modifié ou abandonné -->

| Dans la netlist                                              | Résultat                                    | Code                                |
| ------------------------------------------------------------ | ------------------------------------------- | ----------------------------------- |
| `.param RV=1k`, utilisé comme `{RV}`                         | Le nombre est écrit dans chaque valeur      | `inlined-parameter`                 |
| `.param` avec une expression                                 | Non résolu, le texte est conservé           | `unresolved-parameter`              |
| Une valeur qui n’est pas un nombre                           | Conservée comme texte                       | `unresolved-value`                  |
| `SIN(...)`                                                   | Seulement l’amplitude                       | `lossy-waveform`                    |
| `IC=`, `TC=`, `W=`, `L=`, une seconde valeur de source       | Abandonné                                   | `dropped-parameter`                 |
| Les inductances et le couplage d’un transformateur           | Réduits au rapport de transformation        | `lossy-transformer`                 |
| Le nœud de substrat d’un MOSFET ou d’un transistor bipolaire | Abandonné                                   | `ignored-bulk`, `ignored-substrate` |
| Les autres éléments, et `E` ou `G` avec une expression       | Ignorés                                     | `unsupported-element`               |
| `.ic`, `.nodeset`, `.include`, `.lib`, `.global`             | Abandonné. Aucun autre fichier n’est ouvert | `ignored-directive`                 |

Les commandes d’analyse comme `.tran` et `.ac`, les commandes de sortie et un bloc `.control` ne disent rien du circuit et sont donc abandonnés sans message. Il en va de même des paramètres d’un `.model` et du contenu d’un `.subckt`. Un élément ignoré manque dans le dessin, lisez donc les avertissements avant d’utiliser le résultat.

<!-- /schemd-section -->

<!-- schemd-section: id=example; title=Regarder les avertissements -->

```rust
use schemd_spice::{ImportOptions, import_spice};

const DECK: &str = "\
* Common-emitter stage
.param RC=4.7k
VCC vcc 0 DC 12
VIN in 0 SIN(0 10m 1k)
C1 in b 10u IC=0
R1 vcc b 47k
RC vcc c {RC}
Q1 c b 0 QN
.model QN NPN(BF=200)
.tran 10u 5m
.end
";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let circuit = import_spice(DECK, &ImportOptions::default())?;
    for warning in &circuit.warnings {
        println!("{warning}");
    }
    println!("verified: {}\n", circuit.verified);
    print!("{}", circuit.dsl);
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[inlined-parameter] line 2: parameter 'RC=4.7k' is written into the values that use it; its name is not kept
warning[lossy-waveform] line 4: 'SIN(0 10m 1k)' of 'VIN' is imported as its amplitude '10 mV'; its offset, frequency and other settings are lost
warning[dropped-parameter] line 5: 'IC=0' of 'C1' is not imported; the initial condition is lost
verified: true

source:VCC "12 V" #blue [type=voltage-dc]
source:VIN "10 mV" #blue [type=voltage-ac]
capacitor:C1 "10 \mu F" #cyan
resistor:R1 "47 k\Omega" #amber
resistor:RC "4.7 k\Omega" #amber
transistor:Q1 "QN" #emerald [type=npn]
ground:GND #slate

GND.in -> VCC.negative #slate [ortho]
VCC.negative -> VIN.negative #slate [ortho]
VIN.negative -> Q1.emitter #slate [ortho]
C1.out -> R1.out #amber [ortho net=b]
R1.out -> Q1.base #amber [ortho net=b]
RC.out -> Q1.collector #amber [ortho net=c]
VIN.positive -> C1.in #amber [ortho net=in]
VCC.positive -> R1.in #amber [ortho net=vcc]
R1.in -> RC.in #amber [ortho net=vcc]
```

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Refuser toute perte -->

Avec `strict: true`, les pertes ci-dessus sont des erreurs et aucune source n’est renvoyée. Deux messages seulement restent des avertissements : un paramètre écrit dans les valeurs, et une première ligne qui ressemble simplement à un composant.

Vous pouvez ainsi tester si une netlist décrit seulement une structure et peut être gardée sous forme de dessin. Si elle a des conditions initiales ou des inclusions, importez-la sans le mode strict et gardez le fichier d’origine pour la simulation.

<!-- /schemd-section -->

<!-- schemd-section: id=verify; title=Comment les connexions sont vérifiées -->

La nouvelle source est compilée avec `schemd-core`, et ses réseaux sont comparés aux nœuds de la netlist. Une différence est l’erreur `topology-mismatch`. Indiquez `verify_topology: false` pour sauter cette étape. Le résultat a alors `verified: false`, et vous devriez compiler la source vous-même.

La vérification ne porte que sur les connexions. Elle ne compare pas les valeurs, qui figurent dans les avertissements lorsqu’elles ont changé.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Donner des positions aux composants -->

La source n’a pas de coordonnées. Le compilateur peut placer un petit circuit, mais un circuit plus grand se lit mieux après [`@schemd/layout`](/docs/layout/latest/getting-started), qui fonctionne dans Node.js ou dans le navigateur. La [page SPICE](/packages/spice) de ce site s’en sert lorsque vous y importez un fichier.

<!-- /schemd-section -->
