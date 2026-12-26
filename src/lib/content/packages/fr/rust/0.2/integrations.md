<!-- schemd-doc: id=integrations; label=Typst, mdBook et autres; title=Utilisez le crate dans d’autres outils; summary=Dessinez des circuits schemd dans Typst et mdBook, dans des scripts de compilation et des serveurs web, en fichiers PNG et dans le navigateur grâce à WebAssembly.; category=Guides; order=60 -->

Le dépôt du crate a des adaptateurs pour Typst, mdBook et le navigateur. Ils ne sont pas publiés sur crates.io, et vous les compilez donc à partir d’une copie du dépôt. Les autres exemples de cette page utilisent directement le crate.

```sh
git clone --branch v0.2.1 --depth 1 https://github.com/schemd/core-rs
```

<!-- schemd-section: id=typst; title=Typst -->

Le plugin Typst est un fichier WebAssembly accompagné d’un petit module Typst. Compilez-le une fois :

```sh
cd core-rs/integrations/typst-plugin
rustup target add wasm32-unknown-unknown
cargo build --target wasm32-unknown-unknown --release
```

`lib.typ`, dans le même dossier, charge le fichier depuis l’endroit où Cargo l’écrit. Importez-le par son chemin et donnez à `schemd` un bloc raw :

````text
#import "core-rs/integrations/typst-plugin/lib.typ": schemd

#schemd(
  fence: "schemd title=\"Pull-up\" standard=\"iec\"",
  palette: "light",
  ```schemd
  power:VCC "3.3 V" at (100, 80) #rose
  resistor:R1 "10 k" at (100, 200) #amber [orientation=down]
  VCC.in -> R1.in #rose
  ```,
)
````

Typst place le dessin comme image vectorielle, et son texte reste net à toutes les tailles.

<!-- /schemd-section -->

<!-- schemd-section: id=mdbook; title=mdBook -->

Le préprocesseur remplace chaque bloc `schemd` d’un livre par son SVG pendant la construction du livre. Installez-le depuis le dépôt :

```sh
cd core-rs/integrations/mdbook-schemd
cargo install --path . --locked
```

Ajoutez ensuite une table à `book.toml` :

```toml
[preprocessor.schemd]
```

Les lecteurs n’ont besoin d’aucun script, car les pages contiennent déjà les dessins. Une faute dans un dessin arrête la construction avec un rapport d’erreur. Le préprocesseur ne s’exécute que pour la sortie HTML.

<!-- /schemd-section -->

<!-- schemd-section: id=build-script; title=Un script de compilation Cargo -->

Une bibliothèque peut compiler ses dessins lors de sa construction et inclure le SVG. Ajoutez le crate sous `[build-dependencies]` et écrivez ce `build.rs` :

```rust
use schemd_core::{Compiler, Palette};
use std::{env, fs, path::Path};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Cargo sets OUT_DIR for a build script. The fallback lets you run the program by hand.
    let out = env::var("OUT_DIR").unwrap_or_else(|_| ".".to_owned());
    println!("cargo::rerun-if-changed=diagrams");

    let mut compiler = Compiler::default();
    if Path::new("diagrams").is_dir() {
        for entry in fs::read_dir("diagrams")? {
            let path = entry?.path();
            let source = fs::read_to_string(&path)?;
            let document = compiler
                .compile(&source)
                .map_err(|error| format!("{}\n{}", path.display(), error.render_report(&source)))?;
            let name = path.with_extension("svg");
            let target = Path::new(&out).join(name.file_name().unwrap());
            fs::write(target, document.to_resvg_svg(Palette::Light)?)?;
        }
    }
    Ok(())
}
```

Dans la bibliothèque, `include_str!(concat!(env!("OUT_DIR"), "/filter.svg"))` est le dessin terminé, prêt pour un commentaire de documentation ou une page web.

<!-- /schemd-section -->

<!-- schemd-section: id=server; title=Un serveur web -->

Compiler un dessin est un calcul ordinaire, que vous pouvez appeler depuis n’importe quel framework. La fonction ci-dessous est tout ce dont un gestionnaire a besoin. Elle renvoie un code d’état et un corps.

```rust
use schemd_core::{Compiler, Limits, Options, Palette};

fn draw(source: &str) -> (u16, String) {
    let options = Options {
        limits: Limits {
            source_characters: 20_000,
            components: 200,
            connections: 400,
            svg_output_bytes: 1_000_000,
            work: 1_000_000,
            ..Limits::default()
        },
        ..Options::default()
    };
    let mut compiler = Compiler::default();
    let result = compiler
        .compile_with(source, options)
        .and_then(|document| document.to_resvg_svg(Palette::Light));
    match result {
        Ok(svg) => (200, svg),
        Err(error) => (422, error.to_string()),
    }
}

fn main() {
    let (status, body) = draw(r#"resistor:R1 "1 k" at (100, 100) #amber"#);
    println!("{status} {}", &body[..4]);
    let (status, body) = draw("resistor:R1");
    println!("{status} {body}");
}
```

<!-- schemd-output -->

```text
200 <svg
422 line 1 (option/missing-color) missing color
```

Envoyez le SVG avec le type `image/svg+xml`. Dans un framework asynchrone, appelez la fonction là où un travail bloquant est permis, comme `spawn_blocking` dans Tokio.

<!-- /schemd-section -->

<!-- schemd-section: id=png; title=Images PNG -->

La sortie de `to_resvg_svg` est faite pour `resvg`. Son programme transforme le fichier en PNG :

```sh
cargo install resvg
schemd filter.schemd -o filter.svg
resvg --zoom 2 filter.svg filter.png
```

Les étiquettes utilisent les polices de l’ordinateur. Si un serveur n’en a aucune, indiquez une police à `resvg`, sans quoi le texte manquera dans l’image.

<!-- /schemd-section -->

<!-- schemd-section: id=browser; title=Le navigateur -->

Chaque version a une compilation WebAssembly, `schemd_browser.wasm`, et `browser.json` avec sa taille et sa somme de contrôle SHA-256. Le module n’importe rien. Il échange des textes précédés de leur longueur par sa mémoire, dans un format que décrit le [README de l’adaptateur](https://github.com/schemd/core-rs/tree/main/integrations/web).

Le [playground](/playground) de ce site peut exécuter ce module à côté du compilateur npm. Pour votre propre page web, le paquet npm est plus simple, à moins que vous n’ayez besoin du même moteur dans le navigateur et sur un serveur Rust.

<!-- /schemd-section -->
