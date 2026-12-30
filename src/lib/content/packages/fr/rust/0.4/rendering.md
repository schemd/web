<!-- schemd-doc: id=rendering; label=SVG et impression; title=Choisissez la sortie SVG; summary=Écrivez un SVG autonome pour l’impression et les images, ou une figure pour les pages web, avec vos propres couleurs et un texte accessible.; category=Guides; order=30 -->

Un document peut s’écrire en SVG de deux façons. `to_resvg_svg` donne une image aux couleurs fixes, pour tout programme qui lit le SVG. `render` donne la figure que produit le paquet npm, dont les couleurs peuvent suivre le thème d’une page web.

<!-- schemd-section: id=standalone; title=Une image aux couleurs fixes -->

`to_resvg_svg` reçoit une palette. La sortie n’a ni feuille de style, ni variables CSS, ni scripts, et fonctionne donc avec `resvg`, les outils PDF et les politiques de sécurité de contenu strictes.

```rust
use schemd_core::Palette;

const SOURCE: &str = r#"resistor:R1 "10 k\Omega" at (120, 100) #amber"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let document = schemd_core::compile(SOURCE)?;
    std::fs::write("light.svg", document.to_resvg_svg(Palette::Light)?)?;
    std::fs::write("dark.svg", document.to_resvg_svg(Palette::Dark)?)?;

    let print = Palette::Custom(&[
        ("surface", "#ffffff"),
        ("ink", "#000000"),
        ("amber", "#000000"),
    ]);
    let svg = document.to_resvg_svg(print)?;
    assert!(!svg.contains("var(") && !svg.contains("<style"));
    println!("{} colours in the light palette", Palette::Light.entries().len());
    Ok(())
}
```

<!-- schemd-output -->

```text
9 colours in the light palette
```

Une palette a `surface` pour le fond, `ink` pour le texte et une entrée pour chaque nom de couleur. Omettez `surface` pour une image transparente. Un nom absent de votre palette utilise `ink`.

Pour un PNG, passez le SVG au crate ou au programme `resvg`. Ce crate ne dessine pas de pixels.

<!-- /schemd-section -->

<!-- schemd-section: id=figure; title=Une figure pour une page web -->

`render` reçoit `RenderOptions`, où `mode` décide de ce qui est inclus :

| Mode                | Contenu                                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `Mode::Static`      | La plus petite sortie. Les couleurs viennent de variables CSS que la page définit                   |
| `Mode::EmbeddedCss` | La même avec un élément style qui définit les couleurs, pour les thèmes clair et sombre             |
| `Mode::Full`        | En plus, des attributs `data-` sur chaque composant, borne et fil. La source peut en être récupérée |

```rust
use schemd_core::{Mode, RenderOptions};

const SOURCE: &str = r#"
port:A "In" at (80, 100) #blue
resistor:R1 "1 k" at (240, 100) #amber
A.out -> R1.in #blue
"#;

fn main() -> Result<(), schemd_core::Error> {
    let document = schemd_core::compile(SOURCE)?;
    let figure = document.render(RenderOptions {
        mode: Mode::Full,
        id_prefix: "bias",
        description: Some("An input port connected to a one kilohm resistor."),
        ..RenderOptions::default()
    })?;
    println!("{}", &figure[..figure.find('>').unwrap() + 1]);
    println!("{}", figure.matches("data-node-id=").count());
    println!("{}", figure.matches("data-wire-source=").count());
    Ok(())
}
```

<!-- schemd-output -->

```text
<figure class="schematic-frame" data-schematic>
2
1
```

Les variables CSS et les attributs `data-` sont les mêmes que ceux du paquet npm. [Modes de sortie](/docs/latest/output-modes) les décrit.

<!-- /schemd-section -->

<!-- schemd-section: id=ids; title=ID et descriptions -->

Deux dessins d’une même page ont besoin d’ID différents pour leurs titres et leurs marqueurs. Par défaut, le préfixe est tiré du contenu du dessin, et seuls deux dessins identiques le partagent. Fixez `id_prefix` dans ce cas.

`description` est lu par les lecteurs d’écran. S’il est absent, le crate en écrit un à partir des réseaux. Le titre vient de `Options::title` et devrait nommer le circuit.

<!-- /schemd-section -->

<!-- schemd-section: id=size; title=Sorties volumineuses -->

`render_resvg_into` écrit dans un `String` existant, ce qui évite une nouvelle allocation pour chaque dessin. `Limits::svg_output_bytes` arrête un dessin dont le SVG serait trop grand. Un serveur qui compile les textes de ses utilisateurs devrait l’abaisser, avec les limites de composants et de connexions.

<!-- /schemd-section -->
