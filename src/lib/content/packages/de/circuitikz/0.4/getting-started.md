<!-- schemd-doc: id=getting-started; label=Erste Umwandlung; title=Wandeln Sie eine CircuiTikZ-Zeichnung um; summary=Installieren Sie @schemd/circuitikz, wandeln Sie eine circuitikz-Umgebung in schemd-Quelltext um und kompilieren Sie ihn ohne TeX-Installation zu SVG.; category=Anleitungen; order=10 -->

`@schemd/circuitikz` liest eine Zeichnung für das LaTeX-Paket CircuiTikZ und gibt schemd-Quelltext für dieselbe Schaltung zurück. Eine TeX-Installation ist nicht beteiligt. Vor der Rückgabe kompiliert der Konverter seine eigene Ausgabe und vergleicht deren Verbindungen mit denen im TeX.

<!-- schemd-section: id=install; title=Paket installieren -->

Version 0.4.0 braucht `@schemd/core` ab 1.9.0 und vor 2.0.0. Sie läuft in Node.js 24 oder neuer, in Browsern und in Web Workern.

```sh
npm install @schemd/circuitikz @schemd/core
```

Wenn Sie es vorher ausprobieren möchten, öffnen Sie eine `.tex`-Datei auf der [Paketseite](/packages/circuitikz).

<!-- /schemd-section -->

<!-- schemd-section: id=convert; title=Umwandeln und kompilieren -->

Speichern Sie die Zeichnung als `filter.tex`. Die Datei enthält eine `circuitikz`-Umgebung und sonst nichts.

<!-- schemd-file: filter.tex -->

```tex
\begin{circuitikz}
  \draw (0,3) to[battery1, l_=$5\,V$] (0,0) node[ground] {};
  \draw (0,3) to[R=$R_1$] (3,3)
              to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}
```

Speichern Sie daneben dieses Programm als `convert.mts` und führen Sie `node convert.mts` aus.

```ts
import { convertCircuitikz } from '@schemd/circuitikz';
import { compileSchematic } from '@schemd/core';
import { readFileSync, writeFileSync } from 'node:fs';

const result = convertCircuitikz(readFileSync('filter.tex', 'utf8'), { title: 'RC filter' });
for (const { line, column, severity, message } of result.diagnostics)
	console.error(`filter.tex:${line}:${column} ${severity}: ${message}`);
if (!result.ok || !result.source || !result.fence) process.exit(1);

writeFileSync('filter.svg', compileSchematic(result.source, result.fence).svg);
process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="RC filter"
source:B1 "5 V" at (80, 230) #blue [type=battery orientation=up label-pos=left]
ground:G1 at (80, 506) #slate [style=earth label-pos=right]
resistor:R1 "R_1" at (230, 80) #amber
capacitor:C1 "C_1" at (380, 230) #cyan [orientation=down label-pos=left]
junction:J1 at (80, 380) #slate

B1.positive -> R1.in #blue [ortho]
B1.negative -> J1.node #blue [ortho]
J1.node -> G1.in #slate [ortho]
R1.out -> C1.in #amber [ortho]
C1.out -> J1.node #cyan [ortho]
```

Eine Einheit in TikZ entspricht 100 Einheiten in schemd, und die senkrechte Achse ist umgekehrt, weil SVG nach unten zählt. Der Punkt, an dem sich Batterie, Kondensator und Masse treffen, ist ein Knoten geworden. Ecken bleiben nicht erhalten, da der Compiler die Leitungen neu verlegt.

<!-- /schemd-section -->

<!-- schemd-section: id=paper; title=Zeichnung aus einem Artikel übernehmen -->

Die Eingabe muss genau eine Umgebung sein, von `\begin{circuitikz}` bis `\end{circuitikz}`. Leerraum und `%`-Kommentare außen herum sind erlaubt, ein ganzes Dokument wird abgelehnt. Das folgende Programm entnimmt jede Umgebung aus einer längeren Datei.

<!-- schemd-file: paper.tex -->

```tex
\documentclass{article}
\usepackage{circuitikz}
\begin{document}
Two circuits follow.
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) to[C=$C_1$] (6,0);
\end{circuitikz}
\begin{circuitikz}[european resistors]
  \draw (0,0) to[R=$R_2$] (3,0) to[vR] (6,0);
\end{circuitikz}
\end{document}
```

```ts
import { convertCircuitikz } from '@schemd/circuitikz';
import { readFileSync } from 'node:fs';

const paper = readFileSync('paper.tex', 'utf8');
for (const match of paper.matchAll(/\\begin\{circuitikz\}[\s\S]*?\\end\{circuitikz\}/g)) {
	const before = paper.slice(0, match.index).split('\n').length - 1;
	const { ok, diagnostics } = convertCircuitikz(match[0]);
	console.log(`line ${before + 1}: ${ok ? 'converted' : 'refused'}`);
	for (const { line, message } of diagnostics) console.log(`  line ${before + line}: ${message}`);
}
```

<!-- schemd-output -->

```text
line 5: converted
line 8: refused
  line 9: Expected one supported component kind in to[...]; correct the statement before converting it.
  line 9: Option vR is not supported; use the documented CircuiTikZ subset instead.
```

Makros aus der Präambel werden nicht aufgelöst. Ersetzen Sie sie vor der Umwandlung in der Zeichnung.

<!-- /schemd-section -->

<!-- schemd-section: id=refused; title=Wenn eine Zeichnung abgelehnt wird -->

Nichts geht stillschweigend verloren. Trifft der Konverter auf ein unbekanntes Konstrukt, ist `ok` false, und es gibt keinen Quelltext, sondern nur Zeile und Spalte jedes Problems. Eine Ausnahme sind Stilangaben wie eine Farbe. Sie führen zu einer Warnung, und die Umwandlung läuft weiter.

[Unterstützte Syntax](/docs/circuitikz/latest/supported-syntax) listet auf, was umgewandelt werden kann. [Optionen](/docs/circuitikz/latest/options) behandelt Beschriftungen und Polarität, [Umwandlung prüfen](/docs/circuitikz/latest/checking) die Meldungen.

<!-- /schemd-section -->
