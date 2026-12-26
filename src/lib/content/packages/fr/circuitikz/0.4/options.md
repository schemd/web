<!-- schemd-doc: id=options; label=Étiquettes et options; title=Étiquettes, polarité et options; summary=Choisissez la place des étiquettes et celles qui s’affichent, l’extrémité positive d’une source et l’effet des avertissements de style sur une conversion.; category=Guides; order=30 -->

Certains choix relèvent du TeX et d’autres de l’appel à `convertCircuitikz`. Ce que le dessin signifie, comme le côté d’une étiquette ou le sens d’une pile, s’écrit dans le TeX, tandis que les options de l’appel fixent la rigueur de la conversion et ce que montre la feuille terminée.

<!-- schemd-section: id=options; title=Options de l’appel -->

| Option            | Par défaut                     | Sens                                                                           |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------ |
| `title`           | `Converted CircuiTikZ circuit` | Nom accessible du dessin, jusqu’à 120 caractères                               |
| `labels`          | `both`                         | Affiche les deux (`both`), seulement `value`, seulement `id`, ou rien (`none`) |
| `strict`          | `false`                        | Traite chaque avertissement comme une erreur                                   |
| `maxSourceLength` | `100000`                       | Entrée la plus longue, jusqu’à `1000000` caractères                            |

Une option inconnue ou une mauvaise valeur lève un `TypeError`. C’est une erreur du programme, sans rapport avec le dessin, et elle ne figure donc pas parmi les diagnostics.

CircuiTikZ n’affiche que l’étiquette d’un composant, tandis que schemd affiche aussi son ID. Utilisez `labels: 'value'` pour une feuille plus proche de l’original :

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

const { source, fence } = convertCircuitikz(
	String.raw`\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) to[C, l_=$C_1$] (3,-3);
\end{circuitikz}`,
	{ title: 'Labels only', labels: 'value' }
);
console.log(fence);
console.log(source);
```

<!-- schemd-output -->

```text
{ bounds: 'auto', title: 'Labels only', labels: 'value' }
resistor:R1 "R_1" at (230, 80) #amber
capacitor:C1 "C_1" at (380, 230) #cyan [orientation=down label-pos=left]

R1.out -> C1.in #amber [ortho]

```

<!-- /schemd-section -->

<!-- schemd-section: id=label-sides; title=Le côté d’une étiquette -->

`R=text` et `l=text` laissent le côté au compilateur. Les autres clés le fixent, vu dans le sens du tracé du segment :

| Clé                | Côté du chemin | Tracé vers la droite | Tracé vers le bas |
| ------------------ | -------------- | -------------------- | ----------------- |
| `l^=`, `a^=`       | Gauche         | Au-dessus            | Droite            |
| `l_=`, `a=`, `a_=` | Droite         | Au-dessous           | Gauche            |

Le côté est écrit dans la source sous la forme `label-pos`. Ni `invert` ni le sens de la tension ne le changent.

<!-- /schemd-section -->

<!-- schemd-section: id=polarity; title=Quelle extrémité est positive -->

Une pile ou une source de tension a son extrémité positive au début du segment, sauf si `voltage dir` l’inverse sur l’environnement, comme dans CircuiTikZ :

| `voltage dir` | Pile, positive au | `V` et `sV`, positif au |
| ------------- | ----------------- | ----------------------- |
| Non défini    | Début             | Début                   |
| `old`         | Début             | Fin                     |
| `noold`       | Début             | Début                   |
| `RP`          | Fin               | Fin                     |
| `EF`          | Fin               | Début                   |

Les sources de courant vont toujours du début à la fin. Pour inverser un seul composant, ajoutez `invert` :

```ts
import { convertCircuitikz } from '@schemd/circuitikz';

for (const [environment, keys] of [
	['', 'battery1'],
	['[voltage dir=RP]', 'battery1'],
	['', 'battery1, invert']
]) {
	const { source } = convertCircuitikz(`\\begin{circuitikz}${environment}
\\draw (0,0) to[${keys}] (3,0) to[R] (6,0);
\\end{circuitikz}`);
	console.log(source?.split('\n').at(-2));
}
```

<!-- schemd-output -->

```text
B1.negative -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
B1.positive -> R1.in #blue [ortho]
```

Une source avec `V=$E$` ou `I=$J$` ne peut pas être inversée, car CircuiTikZ garde vers l’avant la flèche de ce texte. Écrivez `to[V, invert, l=$E$]`, qui a une étiquette simple.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=Symboles européens et américains -->

`[european resistors]` sur l’environnement dessine `R` comme un rectangle, et `[american resistors]` comme un zigzag. La paire pour les inductances fonctionne de même. Lorsque les deux sont présents, le dernier compte. Le composant converti porte `[standard=iec]`, si bien qu’une feuille mixte le reste.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Avertissements et mode strict -->

Les couleurs, les épaisseurs de trait, `dashed`, `mirror` et les points de `*-*` n’ont pas d’équivalent dans la feuille convertie. Ils sont ignorés avec un avertissement, et `ok` reste à true. Avec `strict: true`, chacun d’eux est une erreur et il n’y a pas de source.

Le mode strict convient à un test qui doit montrer que rien n’a été perdu. Dans les autres cas, affichez les avertissements et vérifiez le dessin.

<!-- /schemd-section -->
