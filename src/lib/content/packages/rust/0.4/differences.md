<!-- schemd-doc: id=differences; label=Differences from npm; title=Differences from the npm package; summary=What schemd-core and @schemd/core share, which names differ, what only one of them has, and how to keep both on the same version.; category=Guides; order=90 -->

Both compilers follow the same grammar and are tested against the same drawings. Version 0.4.1 of the crate names `@schemd/core` 1.11.0 and also matches 1.11.1, which draws the same. A drawing that compiles in one should compile in the other, with the same positions and routes. `@schemd/core` 1.12.0 corrected symbols across all four families and added `enclosure=none` on transistors after this version. [Version 0.5](/docs/rust/0.5/differences#upgrade) draws them in the same way.

<!-- schemd-section: id=version; title=Which versions belong together -->

The crate has its own version number. `CORE_VERSION` names the npm release that it follows.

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

When a project uses both, update them together. A part that a newer release added is an unknown kind in the older one. The [conformance page](/conformance) shows the drawings that both compilers are tested with.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Upgrading from 0.3 -->

Version 0.4.0 changes drawings and keeps the types and functions of 0.3. If you store drawings to compare them, create these again:

- Drawings with a test point. Its wires meet at the centre from any side, and its name and value stand at the upper right. `LabelPosition::Top` puts this text above the circle.
- Drawings in which a connection is written twice or connections close a loop. There the colour decides which wire is on top, where it was the order of the lines before.

A fifth wire at a junction or a test point now joins its net beside it. In 0.3.1 a junction with five wires was an error. On a sheet with fixed bounds, a test point with a long name near the right edge can be refused, because the text is on that side.

Version 0.4.1 is faster and smaller. The public interface did not change. Some dense sheets that stopped with `routing work limit` compile now. Coordinates in the SVG and the document JSON are rounded to thousandths, so a value such as `144.44400000000002` in a stored file becomes `144.444`.

Update `schemd-spice` to 0.4.1 and `schemd-kicad` to 0.3.1 in the same step. Both require `schemd-core` 0.4, and types of `schemd-core` are part of their interfaces. For an upgrade from 0.2, read [the changes in 0.3](/docs/rust/0.3/differences#upgrade) first.

<!-- /schemd-section -->

<!-- schemd-section: id=names; title=The same work under other names -->

| `@schemd/core`                      | `schemd-core`                                                              |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `compileSchematic(source, options)` | `Compiler::compile_with`, then `Document::render`                          |
| `parseSchematic`                    | `compile` or `Compiler::compile_with`                                      |
| `diagnoseSchematic`                 | `Compiler::diagnose`                                                       |
| `buildNetlist`                      | `Document::nets`                                                           |
| `verifyNetlist`                     | `Document::audit`                                                          |
| `describeSchematic`                 | `Document::describe`                                                       |
| `snapshotSchematic`                 | `Document::snapshot`                                                       |
| `formatSchematicDocument`           | `Document::format`                                                         |
| `patchSchematicSource`              | `patch_source`                                                             |
| `parseSchematicSvg`                 | `parse_schematic_svg`                                                      |
| `document.annotations`              | `Document::annotations`                                                    |
| `checkLabelOverlaps`                | `Document::check_label_overlaps` and `Document::check_annotation_overlaps` |

The npm functions throw a `SchematicSyntaxError`. In Rust, the same facts are in the `Error` of a `Result`.

<!-- /schemd-section -->

<!-- schemd-section: id=behaviour; title=Where they behave differently -->

- **Size of the sheet.** `Options::bounds` is `None` for an automatic size, where the npm package has `"auto"`.
- **Title.** The crate uses `Engineering schematic` when you give no title. `compileSchematic` requires one.
- **Audit.** The crate has five findings and the npm package seven rules. The two that are missing from the findings are `width-mismatch` and `domain-mismatch`.
- **Subcircuits.** `diagnose` finds one error at a time in a source with subcircuits.
- **Command line.** Both programs are called `schemd`, but their options differ. The one from the crate is described in [Command line](/docs/rust/latest/cli).

<!-- /schemd-section -->

<!-- schemd-section: id=only; title=What only one of them has -->

Only the crate has the typed `SchematicBuilder` and the syntax tree `SchematicAst`. The npm package alone has the adapters for Markdown, React and other frameworks, the interactive viewer and the browser tools.

JSON input, automatic layout and the conversion from CircuiTikZ are npm packages with no crate. For [SPICE](/docs/spice/latest/getting-started) and [KiCad](/docs/kicad/latest/getting-started) it is the reverse, although this site runs both crates in your browser.

<!-- /schemd-section -->

<!-- schemd-section: id=choose; title=Which one to use -->

Use the npm package for a web site, an editor plug-in or a JavaScript build. Choose the crate for a Rust program, for a system without Node.js, and for books in Typst or mdBook. Since both read the same files, a drawing does not have to change if you decide differently later.

<!-- /schemd-section -->
