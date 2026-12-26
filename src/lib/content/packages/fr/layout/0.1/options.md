<!-- schemd-doc: id=options; label=Options et résultat; title=Options et résultat de la disposition; summary=Toutes les options de layoutSchematic avec leur valeur par défaut, les champs d’un bon résultat et d’un échec, et les limites à connaître.; category=Guides; order=30 -->

`layoutSchematic(source, options)` prend le texte et un objet. Toutes les options ont une valeur par défaut, et la plupart des feuilles n’ont besoin que de `fence`.

<!-- schemd-section: id=options; title=Options -->

| Option           | Par défaut              | Sens                                                                       |
| ---------------- | ----------------------- | -------------------------------------------------------------------------- |
| `fence`          | `Schematic`, `auto`     | Titre, taille, étiquettes, norme et limites, comme pour le compilateur     |
| `origin`         | `{ x: 100, y: 120 }`    | Où commencent la première colonne et la première ligne                     |
| `columnGap`      | `80`                    | Espace libre entre deux colonnes                                           |
| `rowGap`         | `70`                    | Espace libre entre deux lignes                                             |
| `groupGap`       | `110`                   | Espace entre des circuits sans fil commun                                  |
| `snap`           | `10`                    | Les coordonnées sont des multiples de ce nombre                            |
| `crossingSweeps` | `4`                     | Nombre de fois où les lignes sont réordonnées pour réduire les croisements |
| `autoOrient`     | `true`                  | Tourne les composants passifs reliés à la masse                            |
| `resolveLabels`  | `true`                  | Déplace une étiquette recouverte vers un côté libre                        |
| `relaxScales`    | `[1, 1.35, 1.75, 2.25]` | Facteurs d’espacement à essayer, dans l’ordre                              |

Passez le même `fence` que pour la compilation. La taille d’une étiquette dépend de `labels`, celle de certains symboles de `standard`, et avec d’autres réglages la feuille risque de ne plus convenir.

Les valeurs ne sont pas vérifiées. Avec un espacement négatif, par exemple, les composants se recouvrent et le résultat est un échec.

<!-- /schemd-section -->

<!-- schemd-section: id=spacing; title=Modifier l’espacement -->

Les espacements se mesurent entre les bords des composants, étiquettes comprises. Un `columnGap` plus grand laisse de la place aux noms de réseau sur les fils.

```ts
import { layoutSchematic } from '@schemd/layout';

const source = `port:IN "In" #blue
resistor:R1 "1 k" #amber
port:OUT "Out" #emerald
IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho]`;

for (const columnGap of [40, 80, 160]) {
	const result = layoutSchematic(source, { columnGap });
	if (result.ok)
		console.log(
			columnGap,
			result.sheet.width,
			result.placements.map(({ x }) => x)
		);
}
```

<!-- schemd-output -->

```text
40 400 [ 150, 280, 410 ]
80 480 [ 150, 320, 490 ]
160 640 [ 150, 400, 650 ]
```

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Lire le résultat -->

Testez d’abord `ok`. Un bon résultat a ces champs :

| Champ              | Contenu                                                                                |
| ------------------ | -------------------------------------------------------------------------------------- |
| `source`, `fence`  | Ce qu’il faut passer à `compileSchematic`                                              |
| `placements`       | `id`, `x`, `y`, `layer`, `row`, `role` et, si le composant a été tourné, `orientation` |
| `relaxationStep`   | Indice du facteur d’espacement qui a réussi                                            |
| `labelAdjustments` | Étiquettes déplacées, avec leur nouveau côté                                           |
| `labelOverlaps`    | Étiquettes encore recouvertes                                                          |
| `sheet`            | Position et taille du dessin                                                           |
| `netlist`, `rules` | Les réseaux et les remarques des règles de conception                                  |
| `routing`          | Le rapport du compilateur sur les fils                                                 |

C’est `labelOverlaps` qu’il faut vérifier, car une feuille dont une étiquette est recouverte reste un bon résultat. Déplacez cette étiquette avec `label-pos`, ou raccourcissez-la.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=En cas d’échec -->

Un échec a des `diagnostics`, chacun avec une ligne et un message du compilateur. Si le texte lui-même est erroné, `source` est votre propre texte et rien n’a été placé. Si aucun facteur n’a donné une feuille qui convient, `source` et `placements` contiennent le dernier essai, que vous pouvez dessiner pour voir où la place manque.

```ts
import { layoutSchematic } from '@schemd/layout';

const result = layoutSchematic(`resistor:R1 #amber
resistor:R2 #amber
R1.gate -> R2.in #amber [ortho]`);

if (!result.ok)
	for (const { line, subcode, message, hint } of result.diagnostics)
		console.log(line, subcode, message, hint);
```

<!-- schemd-output -->

```text
3 invalid-port Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

Un cas lève une erreur dans la version 0.1. Si des composants qui ont déjà des coordonnées se recouvrent, ou recouvrent une instance de sous-circuit, un `SchematicSyntaxError` est levé avant le début de la disposition. Retirez d’abord les anciennes coordonnées, ou interceptez l’erreur.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limites sur les entrées -->

Les limites du compilateur s’appliquent, et `fence.limits` les abaisse. Fixez-les lorsque la source vient de l’extérieur de votre programme. Les grands circuits prennent plus de temps, car chaque essai compile toute la feuille. Exécutez donc la disposition dans un worker si une page doit rester réactive.

<!-- /schemd-section -->
