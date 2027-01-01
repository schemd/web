<!-- schemd-doc: id=differences; label=Differences from npm; title=Differences from the npm package; summary=What schemd-core and @schemd/core share, which names differ, what only one of them has, and how to keep both on the same version.; category=Guides; order=90 -->

Both compilers follow the same grammar and are tested against the same drawings. Version 0.5.0 of the crate follows `@schemd/core` 1.12.0. A drawing that compiles in one should compile in the other, with the same positions and routes.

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
1.12.0
115 kinds
```

When a project uses both, update them together. A part that a newer release added is an unknown kind in the older one. The [conformance page](/conformance) shows the drawings that both compilers are tested with.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Upgrading from 0.4 -->

Version 0.5.0 follows `@schemd/core` 1.12.0, adds `TransistorEnclosure` and `ComponentBuilder::enclosure` for `enclosure=none`, and updates symbol artwork across all four families. If you store drawings to compare them, create these again:

- Drawings with transistors, diodes, switches, relays, potentiometers, thermistors, AC current sources, polarized capacitors, IEC logic gates, tri-state/Schmitt buffers, quantum gates or UML deployment boxes, `package`, `component`, `artifact` or `partition` shapes. Pins, wire routes and netlists stay the same.
- Drawings with a subscript above a `voltage` or `current` arrow or a superscript below it. The label moves further from the arrowhead and its collision box covers the gap, so `side=auto` avoids wires there and a full fixed-bounds sheet can reject a label that crosses its edge.

Update `schemd-spice` to 0.5.0 and `schemd-kicad` to 0.4.0 in the same step. Both require `schemd-core` 0.5, and types of `schemd-core` are part of their interfaces. For an upgrade from 0.3, read [the changes in 0.4](/docs/rust/0.4/differences#upgrade) first.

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
