<!-- schemd-doc: id=differences; label=Unterschiede zu npm; title=Unterschiede zum npm-Paket; summary=Was schemd-core und @schemd/core gemeinsam haben, welche Namen abweichen, was nur eines davon bietet und wie Sie beide auf derselben Version halten.; category=Anleitungen; order=90 -->

Beide Compiler folgen derselben Grammatik und werden mit denselben Zeichnungen getestet. Version 0.4.1 des Crates nennt `@schemd/core` 1.11.0 und entspricht auch 1.11.1, dessen Zeichnungen gleich sind. Eine Zeichnung, die in dem einen kompiliert, sollte auch in dem anderen kompilieren, mit denselben Positionen und Leitungswegen. `@schemd/core` 1.12.0 hat nach dieser Version Symbole in allen vier Familien korrigiert und `enclosure=none` für Transistoren ergänzt. [Version 0.5](/docs/rust/0.5/differences#upgrade) zeichnet sie auf dieselbe Weise.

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
1.11.0
115 kinds
```

Verwendet ein Projekt beide, aktualisieren Sie sie gemeinsam. Ein Bauteil, das eine neuere Version eingeführt hat, ist in der älteren ein unbekannter Typ. Die [Seite zur Konformität](/conformance) zeigt die Zeichnungen, mit denen beide Compiler getestet werden.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Umstieg von 0.3 -->

Version 0.4.0 ändert Zeichnungen und behält die Typen und Funktionen von 0.3 bei. Wenn Sie Zeichnungen zum Vergleich speichern, erzeugen Sie diese neu:

- Zeichnungen mit einem Prüfpunkt. Seine Leitungen treffen sich von jeder Seite in der Mitte, und sein Name und sein Wert stehen rechts oberhalb. `LabelPosition::Top` setzt diesen Text über den Kreis.
- Zeichnungen, in denen eine Verbindung zweimal angegeben ist oder Verbindungen eine Schleife schließen. Dort entscheidet die Farbe, welche Leitung oben liegt. Zuvor entschied dies die Reihenfolge der Zeilen.

Eine fünfte Leitung an einem Knotenpunkt oder Prüfpunkt schließt nun daneben an ihr Netz an. In 0.3.1 war ein Knotenpunkt mit fünf Leitungen ein Fehler. Auf einem Blatt mit festen Maßen kann ein Prüfpunkt mit einem langen Namen nahe dem rechten Rand zurückgewiesen werden, weil der Text auf dieser Seite steht.

Version 0.4.1 ist schneller und kleiner. Die öffentliche Schnittstelle ist unverändert. Einige dichte Blätter, die mit `routing work limit` abbrachen, kompilieren jetzt. Koordinaten im SVG und im JSON des Dokuments werden auf Tausendstel gerundet. Ein Wert wie `144.44400000000002` in einer gespeicherten Datei wird daher zu `144.444`.

Aktualisieren Sie im selben Schritt `schemd-spice` auf 0.4.1 und `schemd-kicad` auf 0.3.1. Beide benötigen `schemd-core` 0.4, und Typen von `schemd-core` gehören zu ihren Schnittstellen. Lesen Sie für einen Umstieg von 0.2 zuerst [die Änderungen in 0.3](/docs/rust/0.3/differences#upgrade).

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
