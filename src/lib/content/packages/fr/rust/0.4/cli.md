<!-- schemd-doc: id=cli; label=Ligne de commande; title=Utilisez le programme schemd; summary=Installez le programme natif schemd, dessinez un fichier, vérifiez-le en intégration continue et écrivez des instantanés ou du JSON.; category=Guides; order=50 -->

Le crate comprend un programme appelé `schemd`. C’est un seul fichier, qui démarre aussitôt et n’a pas besoin de Node.js. Le paquet npm a un programme du même nom avec d’autres options ; vérifiez donc lequel votre terminal exécute avec `schemd --version`.

<!-- schemd-section: id=install; title=Installer le programme -->

```sh
cargo install schemd-core --version 0.4.1 --features cli --locked
```

Si vous utilisez `cargo-binstall`, `cargo binstall schemd-core` télécharge le programme déjà compilé. Les mêmes fichiers pour Linux, macOS et Windows accompagnent chaque [version](https://github.com/schemd/core-rs/releases), avec une liste de sommes de contrôle.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Dessiner un fichier -->

Enregistrez ce dessin sous le nom `filter.schemd` :

<!-- schemd-file: filter.schemd -->

```schemd bounds="auto" title="Low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
capacitor:C1 "100 nF" at (380, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (380, 340) #slate [label-pos=bottom]
IN.out -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho net=OUT]
C1.out -> G1.in #slate [ortho]
```

<!-- schemd-run: schemd-core -->

```sh
schemd filter.schemd -o filter.svg
schemd --palette dark filter.schemd -o filter-dark.svg
schemd --fence 'schemd title="Low-pass filter" standard="iec"' filter.schemd -o filter-iec.svg
ls *.svg
```

<!-- schemd-output -->

```text
filter-dark.svg
filter-iec.svg
filter.svg
```

Le fichier ne contient que le dessin. Son titre, sa taille et sa norme se donnent avec `--fence`, sous la forme qu’ils ont sur la première ligne d’un bloc Markdown.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Vérifier un fichier -->

`--check` n’écrit aucun dessin. Il affiche chaque erreur avec sa ligne et se termine avec le code 1 s’il y en a une. Ajoutez `--warn-overlaps` pour être aussi averti des étiquettes recouvertes, ainsi que des références de tension et de courant qui recouvrent quelque chose. Ces avertissements ne changent pas le code.

<!-- schemd-run: schemd-core -->

```sh
printf 'resistor:R1 "10 k" at (100, 100) #amber\nR1.out -> R2.in #amber\n' > broken.schemd
schemd --check --warn-overlaps filter.schemd && echo "filter.schemd is correct"
schemd --check broken.schemd || echo "exit status $?"
```

<!-- schemd-output -->

```text
filter.schemd is correct
error[reference/unknown-component]: unknown component 'R2'
 --> line 2:1
  |
2 | R1.out -> R2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'R1'?
exit status 1
```

En intégration continue, lancez-le sur chaque fichier. Cette boucle les vérifie tous et échoue à la fin :

```sh
status=0
for file in diagrams/*.schemd; do
  schemd --check "$file" || status=1
done
exit $status
```

<!-- /schemd-section -->

<!-- schemd-section: id=emit; title=Écrire autre chose que du SVG -->

| `--emit`      | Sortie                                                  |
| ------------- | ------------------------------------------------------- |
| `svg`         | Le dessin. C’est la valeur par défaut                   |
| `json`        | Composants, fils, réseaux et positions en JSON          |
| `snapshot`    | Positions et tracés sous forme de texte, pour les tests |
| `description` | Une description du circuit en anglais                   |
| `format`      | La source dans sa forme standard                        |
| `ast`         | L’arbre syntaxique, pour le débogage                    |

<!-- schemd-run: schemd-core -->

```sh
schemd --emit description filter.schemd
schemd --emit snapshot filter.schemd | head -n 3
```

<!-- schemd-output -->

```text
Four components joined by three nets, carrying electrical signals. It contains one port IN (Input), one resistor R1 (1 kΩ), one capacitor C1 (100 nF), and one ground G1. An unnamed net ties IN.out and R1.in. Net OUT ties R1.out and C1.in. An unnamed net ties C1.out and G1.in.
schemd-snapshot 1
bounds 416x394 at 10,36
component IN port rect=(34.000,60.000,92.000,82.000) at=(80.000,100.000) color=token:blue
```

`format` retire les commentaires et écrit les positions relatives sous forme de coordonnées. N’écrasez pas un fichier avec lui si vous tenez à garder les uns ou les autres.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Autres options -->

| Option                | Sens                                                                        |
| --------------------- | --------------------------------------------------------------------------- |
| `--mode <MODE>`       | `resvg` (la valeur par défaut), `static`, `embedded-css` ou `full`          |
| `--palette <PALETTE>` | `light` ou `dark`                                                           |
| `--standalone`        | Un simple `<svg>` sans le `<figure>` autour, dans les modes destinés au web |
| `-o`, `--output`      | Écrit dans un fichier. La sortie standard est utilisée par défaut           |

Les modes sont expliqués dans [SVG et impression](/docs/rust/latest/rendering). Sans nom de fichier, le programme lit l’entrée standard.

<!-- /schemd-section -->
