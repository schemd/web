<!-- schemd-doc: id=placement; label=Comment les positions sont choisies; title=Comment la disposition choisit les positions; summary=Les règles pour les colonnes, les alimentations, les lignes et le sens des composants, ce qui est gardé de votre source et ce qui se passe quand une feuille est trop chargée.; category=Guides; order=20 -->

La disposition suit des règles fixes et n’utilise aucun nombre aléatoire. Les connaître aide lorsqu’un composant arrive à un endroit inattendu, car elle se fonde surtout sur l’ordre et le sens de vos déclarations.

<!-- schemd-section: id=columns; title=Les colonnes suivent le signal -->

Chaque fil se lit de sa première extrémité à la seconde. Un composant se place une colonne à droite de celui qui l’alimente, et le chemin le plus long décide lorsqu’il y en a plusieurs. Écrivez `VIN.positive -> R1.in` et la source se trouve à gauche de la résistance. Si vous inversez le fil, l’ordre s’inverse aussi.

Une boucle n’a pas de début, et l’un de ses fils est donc ignoré à cette étape. Il est tout de même dessiné. Les sources, les horloges et les entrées logiques que rien n’alimente restent à gauche, tandis que les charges et les appareils de mesure vont à droite.

<!-- /schemd-section -->

<!-- schemd-section: id=rails; title=Alimentations en haut, masses en bas -->

Les composants `power` se placent au-dessus du circuit et les `ground` au-dessous. Ils n’occupent pas de colonne propre. Une alimentation avec `[type=vss]` ou `[type=negative]` va en bas avec les masses.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`power:VCC "5 V" #rose
resistor:R1 "330 \\Omega" #amber
diode:D1 "LED" #emerald [type=led]
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho]
D1.cathode -> GND.in #slate [ortho]`);

if (result.ok) {
	for (const { id, role, x, y } of result.placements) console.log(id, role, x, y);
}
```

<!-- schemd-output -->

```text
R1 main 150 310
D1 main 150 490
VCC power 150 160
GND ground 150 690
```

Le `role` de chaque placement est `main`, `power` ou `ground`.

<!-- /schemd-section -->

<!-- schemd-section: id=rows; title=Lignes et circuits séparés -->

Dans une colonne, les composants sont ordonnés de façon à réduire le nombre de fils qui se croisent. Les colonnes sont parcourues de gauche à droite puis en sens inverse, quatre fois par défaut. Si deux ordres se valent, le composant que vous avez déclaré en premier se place en haut.

Les circuits sans fil commun sont empilés l’un sous l’autre, dans l’ordre de la source. Dans un circuit quantique, les portes d’un même qubit restent sur une seule piste horizontale.

<!-- /schemd-section -->

<!-- schemd-section: id=direction; title=Composants tournés vers la masse -->

Une résistance, un condensateur, une inductance ou une diode reliés directement à une masse sont tournés vers le bas. Pour qu’un composant garde son sens, écrivez `orientation` dans ses options, par exemple `[orientation=right]`. Une orientation présente dans la source n’est jamais modifiée. Passez `autoOrient: false` pour désactiver la règle sur toute la feuille.

<!-- /schemd-section -->

<!-- schemd-section: id=kept; title=Ce qui est conservé -->

Seules les positions et deux options sont écrites. Les commentaires, les lignes vides, les étiquettes, les couleurs et toutes les autres options restent en l’état, tout comme l’ordre des lignes.

| Dans la source                            | Après la disposition                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Pas de position, ou une position relative | `at (x, y)`                                                                 |
| `at (x, y)`                               | Remplacé                                                                    |
| `orientation`                             | Conservé, ou ajouté sous la forme `down` pour un composant relié à la masse |
| `label-pos`                               | Modifié si l’étiquette est recouverte et qu’un côté est libre               |
| Définition de sous-circuit                | Inchangée                                                                   |
| Instance de sous-circuit                  | Garde sa propre position                                                    |

Comme une instance ne bouge pas, un autre composant peut se retrouver dessus. Donnez à l’instance une position éloignée du circuit, comme `at (100, 1200)`, ou écrivez ses composants un par un.

<!-- /schemd-section -->

<!-- schemd-section: id=crowded; title=Quand la feuille est chargée -->

Une fois les composants placés, le compilateur dessine la feuille à titre d’essai. Si un composant en recouvre un autre ou si un fil ne trouve pas de passage, tous les espacements sont élargis et la feuille est essayée de nouveau, à 1,35, 1,75 puis 2,25 fois l’espacement d’origine. Dans le résultat, `relaxationStep` indique l’essai qui a réussi, avec `0` pour le premier.

Les étiquettes viennent en dernier. Si l’une d’elles se trouve sur un fil, le compilateur propose un côté libre, qui est écrit sous la forme `label-pos`. Le changement est abandonné si la feuille ne compile plus avec lui.

<!-- /schemd-section -->
