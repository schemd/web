<!-- schemd-doc: id=differences; label=Diferencias con npm; title=Diferencias con el paquete de npm; summary=Lo que comparten schemd-core y @schemd/core, qué nombres difieren, lo que solo tiene uno de ellos y cómo mantener ambos en la misma versión.; category=Guías; order=90 -->

Ambos compiladores siguen la misma gramática y se prueban con los mismos dibujos. La versión 0.4.1 del crate indica `@schemd/core` 1.11.0 y coincide también con 1.11.1, que dibuja lo mismo. Un dibujo que compila en uno debería compilar en el otro, con las mismas posiciones y recorridos. Después de esta versión, `@schemd/core` 1.12.0 corrigió símbolos en las cuatro familias y añadió `enclosure=none` en transistores. [La versión 0.5](/docs/rust/0.5/differences#upgrade) los dibuja igual.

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
1.11.0
115 kinds
```

Cuando un proyecto use ambos, actualícelos a la vez. Un componente añadido en una versión nueva es un tipo desconocido en la antigua. La [página de conformidad](/conformance) muestra los dibujos con los que se prueban ambos compiladores.

<!-- /schemd-section -->

<!-- schemd-section: id=upgrade; title=Actualizar desde 0.3 -->

La versión 0.4.0 cambia dibujos y conserva los tipos y las funciones de 0.3. Si guarda dibujos para compararlos, vuelva a crear estos:

- Los dibujos con un punto de prueba. Sus cables se encuentran en el centro desde cualquier lado, y su nombre y su valor se sitúan arriba y a la derecha. `LabelPosition::Top` coloca este texto encima del círculo.
- Los dibujos en los que una conexión está escrita dos veces o las conexiones cierran un bucle. En ellos, el color decide qué cable queda encima. Antes lo decidía el orden de las líneas.

Un quinto cable en una unión o en un punto de prueba se conecta ahora a su red junto a él. En 0.3.1, una unión con cinco cables era un error. En una hoja de tamaño fijo, un punto de prueba con un nombre largo cerca del borde derecho puede rechazarse, porque el texto está en ese lado.

La versión 0.4.1 es más rápida y más pequeña. La interfaz pública no ha cambiado. Algunas hojas densas que se detenían con `routing work limit` ahora compilan. Las coordenadas del SVG y del JSON del documento se redondean a milésimas, así que un valor como `144.44400000000002` en un archivo guardado pasa a ser `144.444`.

Actualice en el mismo paso `schemd-spice` a 0.4.1 y `schemd-kicad` a 0.3.1. Ambos requieren `schemd-core` 0.4, y tipos de `schemd-core` forman parte de sus interfaces. Para actualizar desde 0.2, lea primero [los cambios de 0.3](/docs/rust/0.3/differences#upgrade).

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
