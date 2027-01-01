<!-- schemd-doc: id=differences; label=Différences avec npm; title=Différences avec le paquet npm; summary=Ce que partagent schemd-core et @schemd/core, les noms qui diffèrent, ce qu’un seul des deux possède et comment garder les deux à la même version.; category=Guides; order=90 -->

Les deux compilateurs suivent la même grammaire et sont testés avec les mêmes dessins. La version 0.4.1 du crate indique `@schemd/core` 1.11.0 et correspond aussi à 1.11.1, qui dessine la même chose. Un dessin qui compile dans l’un devrait compiler dans l’autre, avec les mêmes positions et les mêmes tracés. Après cette version, `@schemd/core` 1.12.0 a corrigé des symboles dans les quatre familles et ajouté `enclosure=none` sur les transistors. [La version 0.5](/docs/rust/0.5/differences#upgrade) les dessine de la même manière.

<!-- schemd-section: id=version; title=Quelles versions vont ensemble -->

Le crate a son propre numéro de version. `CORE_VERSION` nomme la version npm qu’il suit.

```rust
fn main() {
    println!("{}", schemd_core::CORE_VERSION);
    println!("{} kinds", schemd_core::KINDS.len());
}
```

<!-- schemd-output -->

```text
1.11.0
115 kinds
```

Lorsqu’un projet utilise les deux, mettez-les à jour ensemble. Un composant ajouté par une version récente est un type inconnu dans l’ancienne. La [page de conformité](/conformance) montre les dessins avec lesquels les deux compilateurs sont testés.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Mise à niveau depuis 0.3 -->

La version 0.4.0 modifie des dessins et garde les types et les fonctions de 0.3. Si vous conservez des dessins pour les comparer, créez de nouveau ceux-ci :

- Les dessins avec un point de test. Ses fils se rejoignent au centre depuis n’importe quel côté, et son nom et sa valeur se placent au-dessus et à droite. `LabelPosition::Top` met ce texte au-dessus du cercle.
- Les dessins où une connexion est écrite deux fois ou dont les connexions ferment une boucle. La couleur y décide quel fil est au-dessus. Auparavant, c’était l’ordre des lignes.

Un cinquième fil à une jonction ou à un point de test rejoint maintenant son réseau à côté. En 0.3.1, une jonction à cinq fils était une erreur. Sur une feuille de taille fixe, un point de test dont le nom est long peut être refusé près du bord droit, car le texte se trouve de ce côté.

La version 0.4.1 est plus rapide et plus petite. L’interface publique n’a pas changé. Certaines feuilles denses qui s’arrêtaient avec `routing work limit` compilent désormais. Les coordonnées du SVG et du JSON du document sont arrondies au millième, si bien qu’une valeur comme `144.44400000000002` dans un fichier enregistré devient `144.444`.

Mettez à niveau dans la même étape `schemd-spice` vers 0.4.1 et `schemd-kicad` vers 0.3.1. Les deux requièrent `schemd-core` 0.4, et des types de `schemd-core` font partie de leurs interfaces. Pour une mise à niveau depuis 0.2, lisez d’abord [les changements de 0.3](/docs/rust/0.3/differences#upgrade).

<!-- /schemd-section -->

<!-- schemd-section: id=names; title=Le même travail sous d’autres noms -->

| `@schemd/core`                      | `schemd-core`                                                             |
| ----------------------------------- | ------------------------------------------------------------------------- |
| `compileSchematic(source, options)` | `Compiler::compile_with`, puis `Document::render`                         |
| `parseSchematic`                    | `compile` ou `Compiler::compile_with`                                     |
| `diagnoseSchematic`                 | `Compiler::diagnose`                                                      |
| `buildNetlist`                      | `Document::nets`                                                          |
| `verifyNetlist`                     | `Document::audit`                                                         |
| `describeSchematic`                 | `Document::describe`                                                      |
| `snapshotSchematic`                 | `Document::snapshot`                                                      |
| `formatSchematicDocument`           | `Document::format`                                                        |
| `patchSchematicSource`              | `patch_source`                                                            |
| `parseSchematicSvg`                 | `parse_schematic_svg`                                                     |
| `document.annotations`              | `Document::annotations`                                                   |
| `checkLabelOverlaps`                | `Document::check_label_overlaps` et `Document::check_annotation_overlaps` |

Les fonctions npm lèvent un `SchematicSyntaxError`. En Rust, les mêmes informations se trouvent dans l’`Error` d’un `Result`.

<!-- /schemd-section -->

<!-- schemd-section: id=behaviour; title=Là où leur comportement diffère -->

- **Taille de la feuille.** `Options::bounds` vaut `None` pour une taille automatique, là où le paquet npm a `"auto"`.
- **Titre.** Le crate utilise `Engineering schematic` si vous ne donnez pas de titre. `compileSchematic` en exige un.
- **Contrôle.** Le crate a cinq remarques et le paquet npm sept règles. Les deux qui manquent au crate sont `width-mismatch` et `domain-mismatch`.
- **Sous-circuits.** `diagnose` trouve une seule erreur à la fois dans une source avec des sous-circuits.
- **Ligne de commande.** Les deux programmes s’appellent `schemd`, mais leurs options diffèrent. Celui du crate est décrit dans [Ligne de commande](/docs/rust/latest/cli).

<!-- /schemd-section -->

<!-- schemd-section: id=only; title=Ce qu’un seul des deux possède -->

Seul le crate a le `SchematicBuilder` typé et l’arbre syntaxique `SchematicAst`. Le paquet npm est le seul à avoir les adaptateurs pour Markdown, React et d’autres frameworks, la visionneuse interactive et les outils pour navigateur.

L’entrée JSON, la disposition automatique et la conversion depuis CircuiTikZ sont des paquets npm sans crate équivalent. Pour [SPICE](/docs/spice/latest/getting-started) et [KiCad](/docs/kicad/latest/getting-started), c’est l’inverse, même si ce site exécute les deux crates dans votre navigateur.

<!-- /schemd-section -->

<!-- schemd-section: id=choose; title=Lequel utiliser -->

Utilisez le paquet npm pour un site web, un plugin d’éditeur ou une compilation JavaScript. Choisissez le crate pour un programme Rust, pour un système sans Node.js et pour des livres en Typst ou mdBook. Comme les deux lisent les mêmes fichiers, un dessin n’a pas à changer si vous en décidez autrement plus tard.

<!-- /schemd-section -->
