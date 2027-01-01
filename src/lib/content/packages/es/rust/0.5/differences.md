<!-- schemd-doc: id=differences; label=Diferencias con npm; title=Diferencias con el paquete de npm; summary=Lo que comparten schemd-core y @schemd/core, qué nombres difieren, lo que solo tiene uno de ellos y cómo mantener ambos en la misma versión.; category=Guías; order=90 -->

Ambos compiladores siguen la misma gramática y se prueban con los mismos dibujos. La versión 0.5.0 del crate sigue a `@schemd/core` 1.12.0. Un dibujo que compila en uno debería compilar en el otro, con las mismas posiciones y recorridos.

<!-- schemd-section: id=version; title=Qué versiones van juntas -->

El crate tiene su propio número de versión. `CORE_VERSION` indica la versión de npm que sigue.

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

Cuando un proyecto use ambos, actualícelos a la vez. Un componente añadido en una versión nueva es un tipo desconocido en la antigua. La [página de conformidad](/conformance) muestra los dibujos con los que se prueban ambos compiladores.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Actualizar desde 0.4 -->

La versión 0.5.0 sigue a `@schemd/core` 1.12.0, añade `TransistorEnclosure` y `ComponentBuilder::enclosure` para `enclosure=none`, y actualiza los símbolos de las cuatro familias. Si guarda dibujos para compararlos, vuelva a crear estos:

- Los dibujos con transistores, diodos, interruptores, relés, potenciómetros, termistores, fuentes de corriente alterna, condensadores polarizados, puertas lógicas IEC, búferes triestado/Schmitt, puertas cuánticas o cajas UML de despliegue, `package`, `component`, `artifact` o `partition`. Los pines, los recorridos y las listas de conexiones no cambian.
- Los dibujos con un subíndice sobre una flecha de `voltage` o `current` o un superíndice debajo. La etiqueta se aleja de la punta y su caja de colisión cubre el hueco, de modo que `side=auto` evita cables allí y una hoja llena de tamaño fijo puede rechazar una etiqueta que cruce el borde.

Actualice `schemd-spice` a 0.5.0 y `schemd-kicad` a 0.4.0 en el mismo paso. Ambos requieren `schemd-core` 0.5, y los tipos de `schemd-core` forman parte de sus interfaces. Para actualizar desde 0.3, lea primero [los cambios de 0.4](/docs/rust/0.4/differences#upgrade).

<!-- /schemd-section -->

<!-- schemd-section: id=names; title=El mismo trabajo con otros nombres -->

| `@schemd/core`                      | `schemd-core`                                                            |
| ----------------------------------- | ------------------------------------------------------------------------ |
| `compileSchematic(source, options)` | `Compiler::compile_with`, después `Document::render`                     |
| `parseSchematic`                    | `compile` o `Compiler::compile_with`                                     |
| `diagnoseSchematic`                 | `Compiler::diagnose`                                                     |
| `buildNetlist`                      | `Document::nets`                                                         |
| `verifyNetlist`                     | `Document::audit`                                                        |
| `describeSchematic`                 | `Document::describe`                                                     |
| `snapshotSchematic`                 | `Document::snapshot`                                                     |
| `formatSchematicDocument`           | `Document::format`                                                       |
| `patchSchematicSource`              | `patch_source`                                                           |
| `parseSchematicSvg`                 | `parse_schematic_svg`                                                    |
| `document.annotations`              | `Document::annotations`                                                  |
| `checkLabelOverlaps`                | `Document::check_label_overlaps` y `Document::check_annotation_overlaps` |

Las funciones de npm lanzan un `SchematicSyntaxError`. En Rust, los mismos datos están en el `Error` de un `Result`.

<!-- /schemd-section -->

<!-- schemd-section: id=behaviour; title=Dónde se comportan de forma distinta -->

- **Tamaño de la hoja.** `Options::bounds` es `None` para un tamaño automático, donde el paquete de npm tiene `"auto"`.
- **Título.** El crate usa `Engineering schematic` si usted no indica un título. `compileSchematic` lo exige.
- **Revisión.** El crate tiene cinco avisos y el paquete de npm siete reglas. Las dos que faltan en el crate son `width-mismatch` y `domain-mismatch`.
- **Subcircuitos.** `diagnose` encuentra un solo error cada vez en un código fuente con subcircuitos.
- **Línea de órdenes.** Ambos programas se llaman `schemd`, pero sus opciones difieren. El del crate se describe en [Línea de órdenes](/docs/rust/latest/cli).

<!-- /schemd-section -->

<!-- schemd-section: id=only; title=Lo que solo tiene uno de ellos -->

Solo el crate tiene el `SchematicBuilder` tipado y el árbol sintáctico `SchematicAst`. Solo el paquete de npm tiene los adaptadores para Markdown, React y otros frameworks, el visor interactivo y las herramientas del navegador.

La entrada JSON, la colocación automática y la conversión desde CircuiTikZ son paquetes de npm sin un crate equivalente. Con [SPICE](/docs/spice/latest/getting-started) y [KiCad](/docs/kicad/latest/getting-started) ocurre lo contrario, aunque este sitio ejecuta ambos crates en su navegador.

<!-- /schemd-section -->

<!-- schemd-section: id=choose; title=Cuál debe usar -->

Use el paquete de npm para un sitio web, un plugin de editor o una compilación con JavaScript. Elija el crate para un programa en Rust, para un sistema sin Node.js y para libros en Typst o mdBook. Como ambos leen los mismos archivos, un dibujo no tiene que cambiar si más adelante decide otra cosa.

<!-- /schemd-section -->
