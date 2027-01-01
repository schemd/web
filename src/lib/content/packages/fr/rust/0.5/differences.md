<!-- schemd-doc: id=differences; label=Différences avec npm; title=Différences avec le paquet npm; summary=Ce que partagent schemd-core et @schemd/core, les noms qui diffèrent, ce qu’un seul des deux possède et comment garder les deux à la même version.; category=Guides; order=90 -->

Les deux compilateurs suivent la même grammaire et sont testés avec les mêmes dessins. La version 0.5.0 du crate suit `@schemd/core` 1.12.0. Un dessin qui compile dans l’un devrait compiler dans l’autre, avec les mêmes positions et les mêmes tracés.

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
1.12.0
115 kinds
```

Lorsqu’un projet utilise les deux, mettez-les à jour ensemble. Un composant ajouté par une version récente est un type inconnu dans l’ancienne. La [page de conformité](/conformance) montre les dessins avec lesquels les deux compilateurs sont testés.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Mise à niveau depuis 0.4 -->

La version 0.5.0 suit `@schemd/core` 1.12.0, ajoute `TransistorEnclosure` et `ComponentBuilder::enclosure` pour `enclosure=none`, et met à jour les symboles des quatre familles. Si vous conservez des dessins pour les comparer, créez de nouveau ceux-ci :

- Les dessins contenant des transistors, diodes, interrupteurs, relais, potentiomètres, thermistances, sources de courant alternatif, condensateurs polarisés, portes logiques IEC, tampons trois états/Schmitt, portes quantiques ou boîtes de déploiement UML, `package`, `component`, `artifact` ou `partition`. Les broches, les tracés et les netlists restent identiques.
- Les dessins comportant un indice au-dessus d’une flèche `voltage` ou `current` ou un exposant en dessous. L’étiquette s’éloigne de la pointe et sa boîte de collision couvre cet écart, de sorte que `side=auto` évite les fils qui y passent et qu’une feuille de taille fixe pleine peut refuser une étiquette dépassant le bord.

Mettez à jour `schemd-spice` vers 0.5.0 et `schemd-kicad` vers 0.4.0 dans la même étape. Les deux requièrent `schemd-core` 0.5, et des types de `schemd-core` font partie de leurs interfaces. Pour une mise à niveau depuis 0.3, lisez d’abord [les changements de 0.4](/docs/rust/0.4/differences#upgrade).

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
