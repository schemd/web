<!-- schemd-doc: id=getting-started; label=Première disposition; title=Placez les composants d’un circuit; summary=Installez @schemd/layout, donnez-lui un circuit sans coordonnées et compilez la source qu’il renvoie.; category=Guides; order=10 -->

`@schemd/layout` choisit une position pour chaque composant et l’écrit dans la source sous la forme `at (x, y)`. Le résultat est du texte schemd ordinaire. Vous pouvez le lire, changer une coordonnée à la main et l’enregistrer dans votre dépôt avec vos autres fichiers.

<!-- schemd-section: id=install; title=Installer le paquet -->

Le paquet travaille avec la copie de `@schemd/core` de votre projet, à partir de la version 1.6.0 et avant 2.0.0. Il n’a pas d’autre dépendance et demande Node.js 24 ou une version ultérieure. Il fonctionne aussi dans un navigateur.

```sh
npm install @schemd/layout @schemd/core
```

<!-- /schemd-section -->

<!-- schemd-section: id=place; title=Disposer un circuit -->

Écrivez les composants et les fils, et omettez les coordonnées. Mettez `[ortho]` sur les fils, afin que chacun puisse contourner les composants. Enregistrez ce programme sous le nom `place.mts` et lancez-le avec `node place.mts`.

```ts
import { compileSchematic } from '@schemd/core';
import { layoutSchematic } from '@schemd/layout';
import { writeFileSync } from 'node:fs';

const source = `source:VIN "5 V" #blue [type=voltage-dc]
resistor:R1 "1 k\\Omega" #amber
capacitor:C1 "100 nF" #cyan
load:RL "Load" #emerald
ground:GND #slate

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]`;

const placed = layoutSchematic(source, { fence: { bounds: 'auto', title: 'Filter with a load' } });
if (!placed.ok) {
	for (const { line, message } of placed.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', compileSchematic(placed.source, placed.fence).svg);
console.log(placed.source);
```

Il écrit le dessin dans `filter.svg` et affiche la nouvelle source :

<!-- schemd-output -->

```schemd bounds="auto" title="Filter with a load"
source:VIN "5 V" at (150, 180) #blue [type=voltage-dc]
resistor:R1 "1 k\Omega" at (320, 180) #amber
capacitor:C1 "100 nF" at (320, 370) #cyan [orientation=down label-pos=left]
load:RL "Load" at (490, 180) #emerald
ground:GND at (320, 570) #slate [label-pos=bottom]

VIN.positive -> R1.in #blue [ortho]
R1.out -> C1.in #amber [ortho]
R1.out -> RL.in #amber [ortho]
C1.out -> GND.in #slate [ortho]
RL.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Trois choses ont changé. Chaque composant a une coordonnée, le condensateur pointe vers la masse, et deux étiquettes sont passées d’un côté où rien ne les recouvre.

<!-- /schemd-section -->

<!-- schemd-section: id=keep; title=Conserver le résultat -->

La même source avec les mêmes options donne toujours les mêmes coordonnées. Pour un schéma que des personnes modifieront, faites la disposition une fois et enregistrez le résultat à la place de l’original. Un outil qui produit chaque fois un nouveau circuit peut appeler `layoutSchematic` juste avant de compiler.

Une nouvelle exécution sur une feuille déjà placée remplace toutes les coordonnées, y compris celles que vous avez modifiées. Déplacez donc les composants à la main seulement après la dernière exécution.

<!-- /schemd-section -->

<!-- schemd-section: id=when; title=Quand vous en avez besoin -->

Le compilateur place lui aussi les composants sans coordonnées, d’une façon plus simple qui convient à une courte chaîne. Utilisez ce paquet lorsqu’un circuit a des branches, une contre-réaction ou une masse partagée par plusieurs composants. [`@schemd/json`](/docs/json/latest/getting-started) et l’import de netlists produisent souvent de tels circuits.

[Comment les positions sont choisies](/docs/layout/latest/placement) explique les règles, et [Options et résultat](/docs/layout/latest/options) énumère tous les réglages.

<!-- /schemd-section -->
