<!-- schemd-doc: id=cli; label=Línea de órdenes; title=Use el programa schemd; summary=Instale el programa nativo schemd, dibuje un archivo, compruébelo en la integración continua y escriba instantáneas o JSON.; category=Guías; order=50 -->

El crate incluye un programa llamado `schemd`. Es un solo archivo, arranca de inmediato y no necesita Node.js. El paquete de npm tiene un programa con el mismo nombre y otras opciones, así que compruebe cuál ejecuta su terminal con `schemd --version`.

<!-- schemd-section: id=install; title=Instale el programa -->

```sh
cargo install schemd-core --version 0.4.1 --features cli --locked
```

Si usa `cargo-binstall`, `cargo binstall schemd-core` descarga el programa ya compilado. Los mismos archivos para Linux, macOS y Windows acompañan a cada [versión](https://github.com/schemd/core-rs/releases), con una lista de sumas de comprobación.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Dibuje un archivo -->

Guarde este dibujo como `filter.schemd`:

<!-- schemd-file: filter.schemd -->

```schemd bounds="auto" title="Low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
capacitor:C1 "100 nF" at (380, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (380, 340) #slate [label-pos=bottom]
IN.out -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho net=OUT]
C1.out -> G1.in #slate [ortho]
```

<!-- schemd-run: schemd-core -->

```sh
schemd filter.schemd -o filter.svg
schemd --palette dark filter.schemd -o filter-dark.svg
schemd --fence 'schemd title="Low-pass filter" standard="iec"' filter.schemd -o filter-iec.svg
ls *.svg
```

<!-- schemd-output -->

```text
filter-dark.svg
filter-iec.svg
filter.svg
```

El archivo contiene solo el dibujo. Su título, tamaño y norma se indican con `--fence`, en la forma que tienen en la primera línea de un bloque de Markdown.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Compruebe un archivo -->

`--check` no escribe ningún dibujo. Muestra cada error con su línea y termina con el código 1 si hay alguno. Añada `--warn-overlaps` para recibir también avisos sobre etiquetas tapadas y sobre referencias de tensión y corriente que tapan algo. Estos avisos no cambian el código.

<!-- schemd-run: schemd-core -->

```sh
printf 'resistor:R1 "10 k" at (100, 100) #amber\nR1.out -> R2.in #amber\n' > broken.schemd
schemd --check --warn-overlaps filter.schemd && echo "filter.schemd is correct"
schemd --check broken.schemd || echo "exit status $?"
```

<!-- schemd-output -->

```text
filter.schemd is correct
error[reference/unknown-component]: unknown component 'R2'
 --> line 2:1
  |
2 | R1.out -> R2.in #amber
  | ^^^^^^^^^^^^^^^^^^^^^^
 = hint: did you mean 'R1'?
exit status 1
```

En la integración continua, ejecútelo con cada archivo. Este bucle los comprueba todos y falla al final:

```sh
status=0
for file in diagrams/*.schemd; do
  schemd --check "$file" || status=1
done
exit $status
```

<!-- /schemd-section -->

<!-- schemd-section: id=emit; title=Escriba algo distinto de SVG -->

| `--emit`      | Salida                                            |
| ------------- | ------------------------------------------------- |
| `svg`         | El dibujo. Es el valor predeterminado             |
| `json`        | Componentes, cables, redes y posiciones como JSON |
| `snapshot`    | Posiciones y recorridos como texto, para pruebas  |
| `description` | Una descripción del circuito en inglés            |
| `format`      | El código fuente en su forma estándar             |
| `ast`         | El árbol sintáctico, para depuración              |

<!-- schemd-run: schemd-core -->

```sh
schemd --emit description filter.schemd
schemd --emit snapshot filter.schemd | head -n 3
```

<!-- schemd-output -->

```text
Four components joined by three nets, carrying electrical signals. It contains one port IN (Input), one resistor R1 (1 kΩ), one capacitor C1 (100 nF), and one ground G1. An unnamed net ties IN.out and R1.in. Net OUT ties R1.out and C1.in. An unnamed net ties C1.out and G1.in.
schemd-snapshot 1
bounds 416x394 at 10,36
component IN port rect=(34.000,60.000,92.000,82.000) at=(80.000,100.000) color=token:blue
```

`format` elimina los comentarios y escribe las posiciones relativas como coordenadas. No sobrescriba un archivo con él si desea conservar cualquiera de las dos cosas.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Otras opciones -->

| Opción                | Significado                                                                |
| --------------------- | -------------------------------------------------------------------------- |
| `--mode <MODE>`       | `resvg` (el valor predeterminado), `static`, `embedded-css` o `full`       |
| `--palette <PALETTE>` | `light` o `dark`                                                           |
| `--standalone`        | Un `<svg>` simple sin el `<figure>` que lo rodea, en los modos para la web |
| `-o`, `--output`      | Escribe en un archivo. El destino predeterminado es la salida estándar     |

Los modos se explican en [SVG e impresión](/docs/rust/latest/rendering). Sin nombre de archivo, el programa lee la entrada estándar.

<!-- /schemd-section -->
