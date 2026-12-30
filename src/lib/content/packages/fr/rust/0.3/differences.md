<!-- schemd-doc: id=differences; label=Différences avec npm; title=Différences avec le paquet npm; summary=Ce que partagent schemd-core et @schemd/core, les noms qui diffèrent, ce qu’un seul des deux possède et comment garder les deux à la même version.; category=Guides; order=90 -->

Les deux compilateurs suivent la même grammaire et sont testés avec les mêmes dessins. La version 0.3.1 du crate correspond à `@schemd/core` 1.10.1. Un dessin qui compile dans l’un devrait compiler dans l’autre, avec les mêmes positions et les mêmes tracés. `@schemd/core` 1.11.0 a modifié, après cette version, la façon dont les fils se rejoignent à un point de test. La [version 0.4](/docs/rust/0.4/differences#upgrade) les dessine de la même manière.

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
1.10.1
115 kinds
```

Lorsqu’un projet utilise les deux, mettez-les à jour ensemble. Un composant ajouté par une version récente est un type inconnu dans l’ancienne. La [page de conformité](/conformance) montre les dessins avec lesquels les deux compilateurs sont testés.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Mise à niveau depuis 0.2 -->

La version 0.3.0 ajoute les [références de tension et de courant](/docs/rust/0.3/builder#references). Deux changements peuvent concerner un programme qui utilise 0.2 :

- `Limits`, `SchematicAst` et `SubcircuitDecl` ont un nouveau champ, `annotations`. Un code qui définit tous les champs d’un de ces types doit aussi définir celui-ci.
- `render` dessine certains composants autrement, comme le paquet npm. Les boîtes UML grandissent avec leur texte, les longues étiquettes des portes quantiques sont ajustées à la boîte, et un bloc dont l’étiquette est vide n’affiche aucun nom. Si vous conservez des dessins pour les comparer, créez-les de nouveau.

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
