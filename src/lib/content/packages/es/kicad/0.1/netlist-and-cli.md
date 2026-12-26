<!-- schemd-doc: id=netlist-and-cli; label=Netlist y línea de órdenes; title=Escriba una netlist de KiCad y use el programa; summary=Exporte un dibujo como archivo .net de KiCad e importe o exporte archivos con el programa schemd-kicad.; category=Guías; order=40 -->

Una netlist de KiCad enumera los componentes de un circuito y los pines de cada red. Otros programas pueden leerla para comparar un dibujo con una placa. El crate escribe este archivo a partir de cualquier código fuente schemd, proceda o no de KiCad.

<!-- schemd-section: id=netlist; title=Exporte una netlist -->

```rust
use schemd_kicad::export_kicad_netlist;

const SOURCE: &str = r#"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    print!("{}", export_kicad_netlist(SOURCE)?);
    Ok(())
}
```

<!-- schemd-output -->

```kicad
(export (version "E")
  (design
    (source "Engineering schematic")
    (tool "schemd-kicad 0.1.0")
  )
  (components
    (comp (ref "R1")
      (value "10 k")
      (libsource (lib "schemd") (part "resistor"))
    )
    (comp (ref "C1")
      (value "100 nF")
      (libsource (lib "schemd") (part "capacitor"))
    )
  )
  (nets
    (net (code "1") (name "OUT")
      (node (ref "R1") (pin "out") (pinfunction "out"))
      (node (ref "C1") (pin "in") (pinfunction "in"))
    )
  )
)
```

Si ya ha compilado el código fuente, pase el documento a `export_kicad_netlist_document` y evite una segunda compilación.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Lo que no contiene la netlist -->

Los pines llevan los nombres de terminal de schemd, como `in` y `out`, donde una biblioteca de KiCad tiene números. Tampoco hay huellas. Por eso el archivo sirve para comparar y para sus propias herramientas. Una placa necesita ambas cosas, así que empiécela en KiCad.

<!-- /schemd-section -->

<!-- schemd-section: id=install; title=Instale el programa -->

```sh
cargo install schemd-kicad --version 0.1.0 --features cli --locked
```

Tiene dos órdenes, `import` y `export-netlist`.

<!-- /schemd-section -->

<!-- schemd-section: id=commands; title=Convierta archivos -->

<!-- schemd-file: rc.schemd -->

```schemd bounds="auto" title="RC pair"
resistor:R1 "10 k" at (100, 100) #amber
capacitor:C1 "100 nF" at (260, 100) #cyan
R1.out -> C1.in #emerald [net=OUT]
```

<!-- schemd-run: schemd-kicad -->

```sh
schemd-kicad export-netlist rc.schemd -o rc.net
grep -c "(node" rc.net
```

<!-- schemd-output -->

```text
2
```

En el caso de un esquema, escriba el código fuente en un archivo y dibújelo con el programa `schemd` de [`schemd-core`](/docs/rust/latest/cli):

```sh
schemd-kicad import board.kicad_sch --title "Main board" -o board.schemd
schemd board.schemd -o board.svg
```

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Opciones -->

| Opción                        | Significado                                                            |
| ----------------------------- | ---------------------------------------------------------------------- |
| `--strict`                    | Rechaza las subhojas y los símbolos sin un componente propio           |
| `--layout <preserve or auto>` | Conserva las posiciones o las omite                                    |
| `--scale <NUMBER>`            | Unidades por cada milímetro, 10 de forma predeterminada                |
| `--standard <ieee or iec>`    | Los símbolos que se usan                                               |
| `--title <TITLE>`             | Sustituye el título de la hoja                                         |
| `--no-verify`                 | Omite la comparación de las conexiones                                 |
| `-o`, `--output`              | Escribe en un archivo. El destino predeterminado es la salida estándar |

Todas excepto `-o` pertenecen a `import`. El programa lee la entrada estándar si no se indica ningún archivo.

<!-- /schemd-section -->

<!-- schemd-section: id=scripts; title=Mantenga un dibujo al día -->

Los avisos van a la salida de error. El código de salida es 1 si la conversión falló. En una tarea de integración continua, importe de nuevo el esquema y compare el resultado con el archivo guardado en el repositorio:

```sh
schemd-kicad import board.kicad_sch -o /tmp/board.schemd
diff board.schemd /tmp/board.schemd
```

`diff` termina con un error si el esquema ha cambiado y su dibujo no.

<!-- /schemd-section -->
