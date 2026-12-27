<!-- schemd-doc: id=inspecting; label=Réseaux et descriptions; title=Examinez un circuit compilé; summary=Parcourez composants, bornes et réseaux, contrôlez le câblage, décrivez un circuit en mots et comparez deux versions avec un instantané.; category=Guides; order=70 -->

Le compilateur sait ce qui est relié avant de dessiner quoi que ce soit. Un `Document` vous donne ce savoir sous forme de données Rust, et aucune fonction de cette page ne produit de SVG.

<!-- schemd-section: id=nets; title=Composants et réseaux -->

`components`, `wires` et `nets` renvoient des slices. Un réseau énumère ses bornes, et chacune a l’indice d’un composant et le nom d’une borne.

```rust
const SOURCE: &str = r#"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k" at (260, 100) #amber
resistor:R2 "4.7 k" at (400, 200) #amber [orientation=down]
ground:G1 at (400, 340) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #emerald [ortho net=OUT]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for part in document.components() {
        println!("{} {} {:?} line {}", part.kind, part.id, part.label, part.line);
    }
    for net in document.nets() {
        let pins: Vec<_> = net
            .terminals
            .iter()
            .map(|pin| format!("{}.{}", document.components()[pin.component].id, pin.port))
            .collect();
        println!("{}: {}", net.name.unwrap_or("(no name)"), pins.join(", "));
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
source V1 "9 V" line 2
resistor R1 "10 k" line 3
resistor R2 "4.7 k" line 4
ground G1 "" line 5
(no name): V1.positive, R1.in
OUT: R1.out, R2.in
(no name): R2.out, G1.in, V1.negative
```

`Component::port` donne la position d’une borne sur la feuille, `option` lit une option, et `center` est le milieu du composant.

<!-- /schemd-section -->

<!-- schemd-section: id=references; title=Tensions et courants -->

`annotations` renvoie les références de tension et de courant dans l’ordre de la source. Le champ `mark` contient la position de chacune sur la feuille. Si un courant va d’un composant à un autre, `wire` est l’indice du fil qu’il suit.

```rust
const SOURCE: &str = r#"
source:V1 "5 V" at (120, 180) #blue [type=battery]
resistor:R1 "1 k" at (320, 180) #amber
V1.positive -> R1.in #blue [ortho]
voltage "V_R" across R1.in -> R1.out
current "I" along V1.positive -> R1.in
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for mark in document.annotations() {
        let (from, to) = (document.endpoint(mark.from), document.endpoint(mark.to));
        println!("{} {}: {from} to {to}, wire {:?}", mark.quantity.as_str(), mark.label, mark.wire);
    }
    println!("{} net", document.nets().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
voltage V_R: R1.in to R1.out, wire None
current I: V1.positive to R1.in, wire Some(0)
1 net
```

Les références n’appartiennent à aucun réseau, et `audit` ne les lit pas.

<!-- /schemd-section -->

<!-- schemd-section: id=audit; title=Contrôler le câblage -->

`audit` cherche le câblage qui compile mais qui est probablement erroné. C’est un appel distinct, afin qu’une simple compilation n’en supporte pas le coût.

| `Finding`                | Sens                                                                    |
| ------------------------ | ----------------------------------------------------------------------- |
| `ShortedSupply`          | Deux alimentations, ou une alimentation et la masse, sur un même réseau |
| `MultipleDrivers`        | Deux sorties pilotent un même réseau numérique                          |
| `DuplicateConnection`    | La même connexion est écrite deux fois                                  |
| `UnconnectedComponent`   | Un composant n’a aucun fil                                              |
| `DisconnectedSubcircuit` | La feuille a des groupes sans fil commun                                |

```rust
use schemd_core::Finding;

const SOURCE: &str = r#"
power:VCC "5 V" at (100, 80) #rose
ground:G1 at (100, 260) #slate
resistor:R1 "1 k" at (300, 100) #amber
VCC.in -> G1.in #rose [ortho]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    for finding in document.audit() {
        match finding {
            Finding::ShortedSupply { net } => {
                println!("supply shorted on line {}", document.nets()[net].line);
            }
            Finding::UnconnectedComponent { component } => {
                println!("{} has no wire", document.components()[component].id);
            }
            other => println!("{other:?}"),
        }
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
supply shorted on line 5
R1 has no wire
DisconnectedSubcircuit { groups: 2 }
```

Il ne s’agit pas d’une simulation, et les valeurs ne sont pas lues. Un circuit sans remarque peut rester mal conçu.

<!-- /schemd-section -->

<!-- schemd-section: id=describe; title=Décrire le circuit en mots -->

`describe` écrit une description en anglais à partir des composants et des réseaux. Elle convient à un texte de remplacement ou à un index de recherche.

```rust
const SOURCE: &str = r#"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
port:OUT "Output" at (420, 100) #emerald
IN.out -> R1.in #blue
R1.out -> OUT.in #emerald [net=VOUT]
"#;

fn main() -> Result<(), schemd_core::Error> {
    let description = schemd_core::compile(SOURCE)?.describe();
    println!("{}", description.headline);
    println!("{}", description.inventory);
    for connection in &description.connections {
        println!("{connection}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
Three components joined by two nets, carrying electrical signals.
It contains two ports (IN (Input), OUT (Output)) and one resistor R1 (1 k).
An unnamed net ties IN.out and R1.in.
Net VOUT ties R1.out and OUT.in.
```

<!-- /schemd-section -->

<!-- schemd-section: id=snapshot; title=Comparer deux versions -->

`snapshot` écrit chaque rectangle, position et tracé sous forme de texte. Gardez-le dans un test, et une modification du dessin apparaît comme une différence lisible.

```rust
fn main() -> Result<(), schemd_core::Error> {
    let before = schemd_core::compile(r#"resistor:R1 "1 k" at (100, 100) #amber"#)?.snapshot();
    let after = schemd_core::compile(r#"resistor:R1 "1 k" at (140, 100) #amber"#)?.snapshot();
    for (old, new) in before.lines().zip(after.lines()).filter(|(a, b)| a != b) {
        println!("- {old}\n+ {new}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
- bounds 140x130 at 30,36
+ bounds 140x130 at 70,36
- component R1 resistor rect=(54.000,60.000,92.000,82.000) at=(100.000,100.000) color=token:amber
+ component R1 resistor rect=(94.000,60.000,92.000,82.000) at=(140.000,100.000) color=token:amber
```

Le paquet npm écrit le même texte pour le même dessin, et les deux peuvent donc partager un instantané. `document_json` est plus détaillé, pour les programmes écrits dans d’autres langages.

<!-- /schemd-section -->
