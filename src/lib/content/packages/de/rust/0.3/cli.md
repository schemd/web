<!-- schemd-doc: id=cli; label=Kommandozeile; title=Verwenden Sie das Programm schemd; summary=Installieren Sie das native Programm schemd, zeichnen Sie eine Datei, prüfen Sie sie in der kontinuierlichen Integration und schreiben Sie Snapshots oder JSON.; category=Anleitungen; order=50 -->

Zum Crate gehört ein Programm namens `schemd`. Es ist eine einzelne Datei, startet sofort und braucht kein Node.js. Das npm-Paket hat ein Programm mit demselben Namen und anderen Optionen. Prüfen Sie daher mit `schemd --version`, welches Ihr Terminal ausführt.

<!-- schemd-section: id=install; title=Programm installieren -->

```sh
cargo install schemd-core --version 0.3.1 --features cli --locked
```

Wenn Sie `cargo-binstall` verwenden, lädt `cargo binstall schemd-core` das fertige Programm herunter. Dieselben Dateien für Linux, macOS und Windows liegen jedem [Release](https://github.com/schemd/core-rs/releases) bei, mit einer Liste von Prüfsummen.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Datei zeichnen -->

Speichern Sie diese Zeichnung als `filter.schemd`:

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

Die Datei enthält nur die Zeichnung. Titel, Größe und Norm geben Sie mit `--fence` an, in der Form, die sie in der ersten Zeile eines Markdown-Codeblocks haben.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Datei prüfen -->

`--check` schreibt keine Zeichnung. Es gibt jeden Fehler mit seiner Zeile aus und endet mit dem Status 1, wenn es einen gibt. Mit `--warn-overlaps` werden zusätzlich verdeckte Beschriftungen gemeldet sowie Spannungs- und Stromreferenzen, die etwas verdecken. Diese Warnungen ändern den Status nicht.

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

Führen Sie es in der kontinuierlichen Integration für jede Datei aus. Diese Schleife prüft alle und schlägt am Ende fehl:

```sh
status=0
for file in diagrams/*.schemd; do
  schemd --check "$file" || status=1
done
exit $status
```

<!-- /schemd-section -->

<!-- schemd-section: id=emit; title=Etwas anderes als SVG schreiben -->

| `--emit`      | Ausgabe                                            |
| ------------- | -------------------------------------------------- |
| `svg`         | Die Zeichnung. Das ist der Standard                |
| `json`        | Bauteile, Leitungen, Netze und Positionen als JSON |
| `snapshot`    | Positionen und Leitungswege als Text, für Tests    |
| `description` | Eine englische Beschreibung der Schaltung          |
| `format`      | Der Quelltext in seiner Standardform               |
| `ast`         | Der Syntaxbaum, zur Fehlersuche                    |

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

`format` entfernt Kommentare und schreibt relative Positionen als Koordinaten. Überschreiben Sie damit keine Datei, in der eines von beiden erhalten bleiben soll.

<!-- /schemd-section -->

<!-- schemd-section: id=options; title=Weitere Optionen -->

| Option                | Bedeutung                                                                    |
| --------------------- | ---------------------------------------------------------------------------- |
| `--mode <MODE>`       | `resvg` (der Standard), `static`, `embedded-css` oder `full`                 |
| `--palette <PALETTE>` | `light` oder `dark`                                                          |
| `--standalone`        | Ein einfaches `<svg>` ohne das umgebende `<figure>`, in den Modi für das Web |
| `-o`, `--output`      | Schreibt in eine Datei. Standard ist die Standardausgabe                     |

Die Modi erklärt [SVG und Druck](/docs/rust/latest/rendering). Ohne Dateinamen liest das Programm die Standardeingabe.

<!-- /schemd-section -->
