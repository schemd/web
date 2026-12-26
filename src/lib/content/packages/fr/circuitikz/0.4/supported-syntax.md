<!-- schemd-doc: id=supported-syntax; label=Syntaxe prise en charge; title=La syntaxe CircuiTikZ qui se convertit; summary=Les composants, coordonnées, opérations de chemin et étiquettes que convertit la version 0.4, avec ce qui est refusé et ce qu’il faut écrire à la place.; category=Guides; order=20 -->

Le convertisseur connaît une partie définie de CircuiTikZ et refuse le reste. Cette page énumère cette partie. Pour tous les noms de CircuiTikZ 1.8.7 et leur statut, voyez le [tableau de prise en charge](https://github.com/schemd/circuitikz#support-matrix) du dépôt.

<!-- schemd-section: id=statements; title=Instructions -->

Deux instructions sont lues dans l’environnement :

- `\draw[options] path;`
- `\coordinate (name) at (x,y);`

Une instruction `\node` est refusée, de même que les boucles et les autres commandes TikZ. Chaque instruction se termine par un point-virgule.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Composants -->

Les composants s’écrivent dans `to[...]`. Les bornes sont données du début du segment à sa fin.

| CircuiTikZ                                                      | schemd                        | Début → fin             |
| --------------------------------------------------------------- | ----------------------------- | ----------------------- |
| `R`, `resistor`, `american resistor`                            | `resistor`                    | `in` → `out`            |
| `european resistor`                                             | `resistor [standard=iec]`     | `in` → `out`            |
| `C`, `capacitor`                                                | `capacitor`                   | `in` → `out`            |
| `L`, `inductor`, `american inductor`, `cute inductor`           | `inductor`                    | `in` → `out`            |
| `european inductor`                                             | `inductor [standard=iec]`     | `in` → `out`            |
| `battery`, `battery1`, `battery2`                               | `source [type=battery]`       | `positive` → `negative` |
| `V`, `vsource`, `voltage source`, `european voltage source`     | `source [type=voltage-dc]`    | `positive` → `negative` |
| `sV`, `vsourcesin`, `sinusoidal voltage source`                 | `source [type=voltage-ac]`    | `positive` → `negative` |
| `I`, `isource`, `current source`, `european current source`     | `source [type=current-dc]`    | `positive` → `negative` |
| `sI`, `isourcesin`, `sinusoidal current source`                 | `source [type=current-ac]`    | `positive` → `negative` |
| `D`, `diode`, `empty diode`, `full diode`                       | `diode`                       | `anode` → `cathode`     |
| `zD`                                                            | `diode [type=zener]`          | `anode` → `cathode`     |
| `leD`                                                           | `diode [type=led]`            | `anode` → `cathode`     |
| `nos`, `normal open switch`, `ospst`, `cspst`, `switch`, `spst` | `switch [type=spst]`          | `in` → `out`            |
| `ncs`, `normal closed switch`                                   | `switch [type=spst-closed]`   | `in` → `out`            |
| `push button`, `nopb`, `normally open push button`              | `switch [type=pushbutton]`    | `in` → `out`            |
| `ncpb`, `normally closed push button`                           | `switch [type=pushbutton-nc]` | `in` → `out`            |
| `lamp`, `bulb`                                                  | `load [type=lamp]`            | `in` → `out`            |
| `fuse`                                                          | `protection [type=fuse]`      | `in` → `out`            |
| `ammeter`, ou `rmeter` avec `t=A`                               | `meter [type=ammeter]`        | `in` → `out`            |
| `voltmeter`, ou `rmeter` avec `t=V`                             | `meter [type=voltmeter]`      | `in` → `out`            |

`short` est un simple fil. `open` ne dessine rien et laisse les deux côtés non reliés. Les masses sont des nœuds, écrits juste après un point : `node[ground] {}`, `node[sground] {}` ou `node[cground] {}`.

Certains symboles diffèrent de ceux de CircuiTikZ, bien que les connexions soient identiques. La source de tension européenne, par exemple, est dessinée comme un cercle avec les signes plus et moins.

<!-- /schemd-section -->

<!-- schemd-section: id=paths; title=Coordonnées et chemins -->

| Écriture                | Sens                                                            |
| ----------------------- | --------------------------------------------------------------- |
| `(3,2)`, `(3cm,2cm)`    | Un point, avec deux décimales au plus                           |
| `+(1,0)`, `++(1,0)`     | Relatif au dernier point, sans le déplacer puis en le déplaçant |
| `(a)`, `coordinate (a)` | Un point nommé, et sa définition dans un chemin                 |
| `cycle`                 | Retour au début du chemin, après un fil                         |
| `--`                    | Un fil droit                                                    |
| `\|-`, `-\|`            | Un fil à un angle, partie verticale ou horizontale en premier   |

Un composant doit se trouver sur un segment horizontal ou vertical d’au moins 0,84 unité, car le symbole a une taille fixe. Les fils superposés sont refusés. C’est aussi le cas d’un fil qui se termine au milieu d’un autre, car TikZ les dessine en contact sans les relier. Divisez le fil le plus long en ce point :

```tex
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) -- (4,0) -- (6,0) to[R=$R_2$] (9,0);
  \draw (4,0) to[C=$C_1$] (4,-3) node[ground] {};
\end{circuitikz}
```

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Texte des étiquettes -->

Hors du mode mathématique, une étiquette peut contenir des lettres et des chiffres de toute langue, des espaces et les signes `. , - + / ( ) : '`. Les symboles tels que `°`, `±` et `≤` sont également acceptés.

Les formules s’écrivent entre signes dollar ou dans `\ensuremath{...}`. Les indices et les exposants fonctionnent, tout comme les lettres grecques et les autres commandes que connaît le compilateur. `\mathrm` est retiré, puisque schemd dessine des lettres droites. Un indice hors formule, comme dans `R=R_1`, est refusé, exactement comme par LaTeX.

<!-- /schemd-section -->

<!-- schemd-section: id=not-supported; title=Ce qui est refusé -->

Voici les cas courants, avec une modification qui permet de convertir le dessin :

| Construction                                               | Que faire                                          |
| ---------------------------------------------------------- | -------------------------------------------------- |
| Transistors, amplificateurs opérationnels, portes logiques | Ajoutez-les à la main dans la source schemd        |
| Sources commandées, américaines et de bruit                | Utilisez `V` ou `I` lorsque le sens le permet      |
| Flèches `v=` et `i=` à côté d’un composant                 | Retirez-les, ou mettez le texte dans l’étiquette   |
| `[european]` sur l’environnement                           | Écrivez `[european resistors, european inductors]` |
| `n=` ou `name=` sur un composant                           | Retirez-le                                         |
| Plus de deux décimales                                     | Arrondissez la coordonnée                          |
| Un fil avec une extrémité libre                            | Terminez-le sur un composant, ou retirez-le        |

Le refus lui-même nomme la construction et sa position. S’il manque un nom dont vous avez besoin, ouvrez un ticket dans le [dépôt](https://github.com/schemd/circuitikz/issues).

<!-- /schemd-section -->
