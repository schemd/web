<!-- schemd-doc: id=getting-started; label=Première conversion; title=Convertissez un dessin CircuiTikZ; summary=Installez @schemd/circuitikz, convertissez un environnement circuitikz en source schemd et compilez-la en SVG sans installation de TeX.; category=Guides; order=10 -->

`@schemd/circuitikz` lit un dessin écrit pour le paquet LaTeX CircuiTikZ et renvoie la source schemd du même circuit. Aucune installation de TeX n’intervient. Avant de répondre, le convertisseur compile sa propre sortie et compare les connexions à celles du TeX.

<!-- schemd-section: id=install; title=Installer le paquet -->

La version 0.4.0 demande `@schemd/core` à partir de 1.9.0 et avant 2.0.0. Elle fonctionne dans Node.js 24 ou une version ultérieure, dans les navigateurs et dans les web workers.

```sh
npm install @schemd/circuitikz @schemd/core
```

Pour l’essayer d’abord, ouvrez un fichier `.tex` sur la [page du paquet](/packages/circuitikz).

<!-- /schemd-section -->

<!-- schemd-section: id=convert; title=Convertir et compiler -->

Enregistrez le dessin sous le nom `filter.tex`. Le fichier contient un environnement `circuitikz` et rien d’autre.

<!-- schemd-file: filter.tex -->

```tex
\begin{circuitikz}
  \draw (0,3) to[battery1, l_=$5\,V$] (0,0) node[ground] {};
  \draw (0,3) to[R=$R_1$] (3,3)
              to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}
```

Enregistrez ensuite ce programme à côté, sous le nom `convert.mts`, et lancez `node convert.mts`.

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

Une unité TikZ devient 100 unités schemd, et l’axe vertical est inversé car SVG compte vers le bas. Le point où se rejoignent la pile, le condensateur et la masse est devenu une jonction. Les angles ne sont pas conservés, puisque le compilateur trace à nouveau les fils.

<!-- /schemd-section -->

<!-- schemd-section: id=paper; title=Extraire un dessin d’un article -->

L’entrée doit être un seul environnement, de `\begin{circuitikz}` à `\end{circuitikz}`. Des espaces et des commentaires `%` autour sont permis, mais un document entier est refusé. Le programme ci-dessous extrait chaque environnement d’un fichier plus long.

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

Les macros définies dans le préambule ne sont pas développées. Remplacez-les dans le dessin avant la conversion.

<!-- /schemd-section -->

<!-- schemd-section: id=refused; title=Quand un dessin est refusé -->

Rien n’est perdu en silence. Si le convertisseur rencontre une construction inconnue, `ok` vaut false et il n’y a aucune source, seulement la ligne et la colonne de chaque problème. Les détails de style, comme une couleur, font exception. Ils donnent un avertissement et la conversion continue.

[Syntaxe prise en charge](/docs/circuitikz/latest/supported-syntax) énumère ce qui peut être converti. [Options](/docs/circuitikz/latest/options) traite des étiquettes et de la polarité, et [Vérifier une conversion](/docs/circuitikz/latest/checking) explique les messages.

<!-- /schemd-section -->
