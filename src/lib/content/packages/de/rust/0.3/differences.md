<!-- schemd-doc: id=differences; label=Unterschiede zu npm; title=Unterschiede zum npm-Paket; summary=Was schemd-core und @schemd/core gemeinsam haben, welche Namen abweichen, was nur eines davon bietet und wie Sie beide auf derselben Version halten.; category=Anleitungen; order=90 -->

Beide Compiler folgen derselben Grammatik und werden mit denselben Zeichnungen getestet. Version 0.3.1 des Crates entspricht `@schemd/core` 1.10.1. Eine Zeichnung, die in dem einen kompiliert, sollte auch in dem anderen kompilieren, mit denselben Positionen und Leitungswegen. `@schemd/core` 1.11.0 hat nach dieser Version geändert, wie sich Leitungen an einem Prüfpunkt treffen. [Version 0.4](/docs/rust/0.4/differences#upgrade) zeichnet sie auf dieselbe Weise.

<!-- schemd-section: id=version; title=Welche Versionen zusammengehören -->

Das Crate hat eine eigene Versionsnummer. `CORE_VERSION` nennt die npm-Version, der es folgt.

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

Verwendet ein Projekt beide, aktualisieren Sie sie gemeinsam. Ein Bauteil, das eine neuere Version eingeführt hat, ist in der älteren ein unbekannter Typ. Die [Seite zur Konformität](/conformance) zeigt die Zeichnungen, mit denen beide Compiler getestet werden.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Umstieg von 0.2 -->

Version 0.3.0 ergänzt [Spannungs- und Stromreferenzen](/docs/rust/0.3/builder#references). Zwei Änderungen können ein Programm betreffen, das 0.2 verwendet:

- `Limits`, `SchematicAst` und `SubcircuitDecl` haben ein neues Feld, `annotations`. Code, der alle Felder eines dieser Typen setzt, muss auch dieses setzen.
- `render` zeichnet einige Bauteile anders, so wie das npm-Paket. UML-Kästen wachsen mit ihrem Text, lange Beschriftungen von Quantengattern werden an den Kasten angepasst, und ein Block mit leerer Beschriftung zeigt keinen Namen. Wenn Sie Zeichnungen zum Vergleich speichern, erzeugen Sie diese neu.

<!-- /schemd-section -->

<!-- schemd-section: id=names; title=Dieselbe Aufgabe unter anderem Namen -->

| `@schemd/core`                      | `schemd-core`                                                              |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `compileSchematic(source, options)` | `Compiler::compile_with`, danach `Document::render`                        |
| `parseSchematic`                    | `compile` oder `Compiler::compile_with`                                    |
| `diagnoseSchematic`                 | `Compiler::diagnose`                                                       |
| `buildNetlist`                      | `Document::nets`                                                           |
| `verifyNetlist`                     | `Document::audit`                                                          |
| `describeSchematic`                 | `Document::describe`                                                       |
| `snapshotSchematic`                 | `Document::snapshot`                                                       |
| `formatSchematicDocument`           | `Document::format`                                                         |
| `patchSchematicSource`              | `patch_source`                                                             |
| `parseSchematicSvg`                 | `parse_schematic_svg`                                                      |
| `document.annotations`              | `Document::annotations`                                                    |
| `checkLabelOverlaps`                | `Document::check_label_overlaps` und `Document::check_annotation_overlaps` |

Die npm-Funktionen lösen einen `SchematicSyntaxError` aus. In Rust stehen dieselben Angaben im `Error` eines `Result`.

<!-- /schemd-section -->

<!-- schemd-section: id=behaviour; title=Wo sie sich unterschiedlich verhalten -->

- **Größe des Blatts.** `Options::bounds` ist `None` für eine automatische Größe, wo das npm-Paket `"auto"` hat.
- **Titel.** Das Crate verwendet `Engineering schematic`, wenn Sie keinen Titel angeben. `compileSchematic` verlangt einen.
- **Prüfung.** Das Crate kennt fünf Befunde und das npm-Paket sieben Regeln. Im Crate fehlen `width-mismatch` und `domain-mismatch`.
- **Teilschaltungen.** `diagnose` findet in einem Quelltext mit Teilschaltungen jeweils nur einen Fehler.
- **Kommandozeile.** Beide Programme heißen `schemd`, ihre Optionen sind aber verschieden. Das Programm aus dem Crate beschreibt [Kommandozeile](/docs/rust/latest/cli).

<!-- /schemd-section -->

<!-- schemd-section: id=only; title=Was nur eines von beiden hat -->

Nur das Crate hat den typisierten `SchematicBuilder` und den Syntaxbaum `SchematicAst`. Die Adapter für Markdown, React und andere Frameworks, den interaktiven Viewer und die Browserwerkzeuge gibt es nur im npm-Paket.

JSON-Eingabe, automatisches Layout und die Umwandlung aus CircuiTikZ sind npm-Pakete ohne entsprechendes Crate. Bei [SPICE](/docs/spice/latest/getting-started) und [KiCad](/docs/kicad/latest/getting-started) ist es umgekehrt, wobei diese Website beide Crates in Ihrem Browser ausführt.

<!-- /schemd-section -->

<!-- schemd-section: id=choose; title=Welches Sie verwenden sollten -->

Verwenden Sie das npm-Paket für eine Website, ein Editor-Plugin oder einen JavaScript-Build. Wählen Sie das Crate für ein Rust-Programm, für ein System ohne Node.js und für Bücher in Typst oder mdBook. Da beide dieselben Dateien lesen, muss sich eine Zeichnung nicht ändern, wenn Sie sich später anders entscheiden.

<!-- /schemd-section -->
