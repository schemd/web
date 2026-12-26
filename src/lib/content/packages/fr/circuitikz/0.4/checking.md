<!-- schemd-doc: id=checking; label=Vérifier une conversion; title=Vérifiez un circuit converti; summary=Comment le convertisseur compare les connexions avant de répondre, ce que signifie chaque code de diagnostic, comment les lignes renvoient au TeX et les limites sur les entrées.; category=Guides; order=40 -->

Un dessin qui paraît juste peut tout de même contenir une mauvaise connexion. Le convertisseur compare donc les réseaux, c’est-à-dire les groupes de bornes reliées par des fils, et n’annonce un succès que si les deux côtés ont les mêmes.

<!-- schemd-section: id=connectivity; title=La vérification des connexions -->

Les réseaux sont d’abord lus dans les coordonnées du TeX. La source produite est ensuite compilée, et ses réseaux proviennent de la netlist du compilateur. S’ils diffèrent, le résultat est une erreur `internal`, qui indique toujours un défaut du convertisseur. Merci de le signaler avec le dessin.

Vous pouvez faire la même comparaison après vos propres modifications. `connectivityOf` donne les réseaux d’une feuille dans un ordre fixe, et `connectivityDifference` décrit la première différence ou renvoie `undefined`.

```ts
import { connectivityDifference, connectivityOf, convertCircuitikz } from '@schemd/circuitikz';
import { buildNetlist, parseSchematic } from '@schemd/core';

const { source, fence } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,3) to[battery1] (0,0);
  \draw (0,3) to[R=$R_1$] (3,3) to[C, l_=$C_1$] (3,0) -- (0,0);
\end{circuitikz}`);
if (!source || !fence) throw new Error('The drawing did not convert.');

const nets = (text: string) => connectivityOf(buildNetlist(parseSchematic(text, fence)));
const original = nets(source);
console.log(original);

const edited = source.replace('C1.out -> B1.negative', 'C1.out -> B1.positive');
console.log(connectivityDifference(original, nets(edited)));
```

<!-- schemd-output -->

```text
[
  [ 'B1.negative', 'C1.out' ],
  [ 'B1.positive', 'R1.in' ],
  [ 'C1.in', 'R1.out' ]
]
B1.negative should be on the net {B1.negative, C1.out}, but is on {B1.negative}.
```

Les jonctions n’apparaissent pas, car un réseau qui en traverse une est un seul réseau. Une borne sans fil forme un réseau à elle seule.

<!-- /schemd-section -->

<!-- schemd-section: id=scope; title=Ce que la vérification ne couvre pas -->

Elle compare uniquement les connexions. Les valeurs sont copiées comme du texte sans être lues, et `$R_1$` reste donc un nom. L’aspect n’est pas vérifié non plus : un symbole peut différer de celui qu’imprime LaTeX. Regardez le dessin avant de le publier.

<!-- /schemd-section -->

<!-- schemd-section: id=codes; title=Codes de diagnostic -->

Chaque diagnostic a `code`, `severity`, `message`, `line`, `column` et `endColumn`. Les lignes et les colonnes se comptent à partir de 1.

| Code          | Sens                                                                                   |
| ------------- | -------------------------------------------------------------------------------------- |
| `syntax`      | Le TeX est incomplet ou mal formé, ou un nombre a plus de deux décimales               |
| `unsupported` | Du CircuiTikZ valide qui n’est pas converti ou, en avertissement, un style ignoré      |
| `geometry`    | Un composant oblique ou trop court, des fils superposés ou des composants trop proches |
| `reference`   | Une coordonnée nommée absente ou définie deux fois                                     |
| `limit`       | L’entrée dépasse l’une des limites ci-dessous                                          |
| `internal`    | Un défaut du convertisseur                                                             |

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { ok, diagnostics } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R] (3,2);
  \draw (3,0) to[C, v=$v_C$] (6,0);
\end{circuitikz}`);
console.log(ok);
for (const { code, line, column, message } of diagnostics)
	console.log(`${line}:${column} ${code}: ${message}`);
```

<!-- schemd-output -->

```text
false
3:21 unsupported: Option v is not supported; use the documented CircuiTikZ subset instead.
```

Le convertisseur travaille par étapes et s’arrête après celle qui a trouvé un problème. La ligne 2 est également fausse, car sa résistance est oblique, mais cette erreur `geometry` n’apparaît qu’une fois la ligne 3 corrigée.

<!-- /schemd-section -->

<!-- schemd-section: id=source-map; title=D’une ligne au TeX -->

`sourceMap` a une entrée pour chaque ligne non vide de la source. Un éditeur peut s’en servir pour marquer le TeX qui correspond à un composant, ou pour reporter un message du compilateur sur le fichier d’origine.

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, sourceMap } = convertCircuitikz(String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0)
              to[C=$C_1$] (6,0);
\end{circuitikz}`);
const lines = source?.split('\n') ?? [];
for (const { schemdLine, line, column } of sourceMap)
	console.log(`${line}:${column}`, lines[schemdLine - 1]);
```

<!-- schemd-output -->

```text
2:15 resistor:R1 "R_1" at (230, 80) #amber
3:15 capacitor:C1 "C_1" at (530, 80) #cyan
3:15 R1.out -> C1.in #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limites -->

| Entrée                       | Limite                                     |
| ---------------------------- | ------------------------------------------ |
| Caractères                   | 100 000, ou la valeur de `maxSourceLength` |
| Instructions                 | 1 024                                      |
| Éléments d’un chemin         | 4 096                                      |
| Composants, masses comprises | 512                                        |
| Jonctions                    | 512                                        |
| Profondeur des accolades     | 32                                         |

Le convertisseur n’envoie rien sur un réseau et ne lit aucun fichier. Vous pouvez donc l’appliquer à un texte qui doit rester privé.

<!-- /schemd-section -->
