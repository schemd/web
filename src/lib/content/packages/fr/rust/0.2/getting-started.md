<!-- schemd-doc: id=getting-started; label=Premier schéma; title=Dessinez un circuit depuis Rust; summary=Ajoutez le crate schemd-core, compilez un circuit à l’exécution ou gardez-le dans un fichier, et écrivez un SVG sans feuille de style.; category=Guides; order=10 -->

`schemd-core` est le compilateur schemd écrit en Rust. Il lit le même langage que le paquet npm et dessine les mêmes schémas, sans Node.js et sans aucun autre crate. Utilisez-le dans un outil en ligne de commande, un générateur de documentation ou un serveur écrit en Rust.

<!-- schemd-section: id=install; title=Ajouter le crate -->

Rust 1.85 ou une version ultérieure est requis.

```sh
cargo add schemd-core@0.2.1
```

La sortie SVG est une feature par défaut. Si vous n’avez besoin que des réseaux et des positions, désactivez-la avec `--no-default-features` et vous obtiendrez une bibliothèque plus petite.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Compiler et enregistrer un dessin -->

Gardez le dessin dans un fichier à part, `diagram.schemd` :

<!-- schemd-file: diagram.schemd -->

```schemd bounds="auto" title="Voltage divider"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k\Omega" at (260, 100) #amber
resistor:R2 "4.7 k\Omega" at (400, 200) #amber [orientation=down label-pos=left]
ground:G1 at (400, 340) #slate [label-pos=bottom]

V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #emerald [ortho net=OUT]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]
```

```rust
use schemd_core::{Compiler, Options, Palette};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = std::fs::read_to_string("diagram.schemd")?;
    let options = Options {
        title: "Voltage divider",
        ..Options::default()
    };

    let mut compiler = Compiler::default();
    let document = compiler.compile_with(&source, options)?;
    std::fs::write("diagram.svg", document.to_resvg_svg(Palette::Light)?)?;

    let sheet = document.sheet();
    println!("{} parts, {} nets", document.components().len(), document.nets().len());
    println!("{} by {}", sheet.width, sheet.height);
    Ok(())
}
```

<!-- schemd-output -->

```text
4 parts, 3 nets
435 by 394
```

`diagram.svg` contient ses couleurs et garde donc le même aspect dans un navigateur, un outil PDF ou une visionneuse d’images.

<!-- /schemd-section -->

<!-- schemd-section: id=borrow; title=Ce que le document emprunte -->

Un `Document` renvoie au texte dont il est issu et au `Compiler`. Les noms et les étiquettes sont des tranches de ce texte, et rien n’est copié. La source doit donc vivre aussi longtemps que le document, et un compilateur contient un seul document à la fois.

Réutilisez le compilateur pour de nombreux dessins, puisqu’il garde sa mémoire de l’un à l’autre. Dans un programme à plusieurs threads, donnez à chacun le sien.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Options d’un bloc Markdown -->

Si les dessins viennent de Markdown, `parse_fence` lit les réglages dans la première ligne du bloc.

```rust
use schemd_core::{Compiler, parse_fence};

fn main() -> Result<(), schemd_core::Error> {
    let options = parse_fence(r#"schemd title="Bias resistor" standard="iec" bounds="400x240""#)?;
    let mut compiler = Compiler::default();
    let document =
        compiler.compile_with(r#"resistor:R1 "10 k" at (200, 120) #amber"#, options)?;

    println!("{}", document.title());
    println!("{:?}", document.components()[0].option("standard"));
    Ok(())
}
```

<!-- schemd-output -->

```text
Bias resistor
Some("iec")
```

<!-- /schemd-section -->

<!-- schemd-section: id=next; title=Pour continuer -->

- [Constructeur typé](/docs/rust/latest/builder) crée un circuit sans texte schemd.
- [SVG et impression](/docs/rust/latest/rendering) explique les types de sortie.
- [Diagnostics](/docs/rust/latest/diagnostics) montre comment signaler les erreurs de la source.

Le langage est décrit dans la [documentation du paquet npm](/docs/latest/overview). Elle vaut pour les deux compilateurs, hormis les points de [Différences](/docs/rust/latest/differences).

<!-- /schemd-section -->
