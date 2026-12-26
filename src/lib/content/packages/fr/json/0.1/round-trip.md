<!-- schemd-doc: id=round-trip; label=De schemd à JSON et retour; title=Convertissez schemd en JSON et inversement; summary=Ce que schemdToJson conserve, les détails de la source qu’il ne peut pas garder et comment confirmer que les deux formes dessinent le même circuit.; category=Guides; order=40 -->

`schemdToJson` lit une source schemd et renvoie le même circuit sous forme de document. Un autre programme peut alors changer une valeur ou énumérer les composants sans analyseur propre. `jsonToSchemd` réécrit le résultat sous forme de source.

<!-- schemd-section: id=convert; title=Convertir dans les deux sens -->

```ts
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const source = `// Feedback network
resistor:RF "47 k\\Omega" at (120, 100) #amber
resistor:RG "10 k\\Omega" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho net=FB]`;

const document = schemdToJson(source, { title: 'Feedback network', bounds: 'auto' });
console.log(JSON.stringify(document.components[1]));

const back = jsonToSchemd(document);
if (back.ok) process.stdout.write(back.source);
```

<!-- schemd-output -->

```text
{"kind":"resistor","id":"RG","label":"10 k\\Omega","at":{"x":332,"y":100},"color":"#amber"}
resistor:RF "47 k\Omega" at (120, 100) #amber
resistor:RG "10 k\Omega" at (332, 100) #amber

RF.out -> RG.in #cyan [ortho net=FB]
```

Contrairement aux autres fonctions, `schemdToJson` lève des exceptions. Il lui faut une source qui compile, et toute erreur y provoque le `SchematicSyntaxError` du compilateur avec un numéro de ligne.

<!-- /schemd-section -->

<!-- schemd-section: id=lost; title=Ce qui n’est pas conservé -->

Le document décrit le circuit une fois lu par le compilateur. Comme le montre l’exemple, le commentaire a disparu et `right-of RF by 120` est devenu un couple de coordonnées. Ces détails de la source sont perdus :

- Les commentaires, les lignes vides et l’espacement.
- Les positions relatives et les composants sans position. Les deux reviennent sous la forme `at`.
- Les définitions de sous-circuits. Chaque instance revient sous forme de composants séparés, avec des noms tels que `U1_RT`.
- Une option qui a sa valeur par défaut, et l’ordre dans lequel les options étaient écrites.
- La différence entre un `net` écrit et un réseau déduit des fils. Seuls les noms écrits sont renvoyés.

Tout ce qui influe sur le dessin demeure : étiquettes, couleurs, options, styles de fil, noms de réseau, largeurs de bus et réglages de l’en-tête. Gardez le fichier d’origine si des personnes le modifient à la main, et considérez le JSON comme dérivé de lui.

<!-- /schemd-section -->

<!-- schemd-section: id=standard; title=Feuilles aux symboles IEC -->

Sur une feuille avec `standard: 'iec'`, un composant isolé peut toujours demander son symbole IEEE. Ce choix est conservé dans `options`, et le composant garde donc le même aspect après un aller-retour.

```ts
import { schemdToJson } from '@schemd/json';

const { fence, components } = schemdToJson(
	`resistor:R1 "1 k" at (100, 100) #amber
resistor:R2 "1 k" at (260, 100) #amber [standard=ieee]`,
	{ title: 'Two symbols', bounds: 'auto', standard: 'iec' }
);
console.log(
	fence?.standard,
	components.map(({ id, options }) => [id, options])
);
```

<!-- schemd-output -->

```text
iec [ [ 'R1', undefined ], [ 'R2', { standard: 'ieee' } ] ]
```

Avec une version de core antérieure à 1.7.0, l’appel lève une exception, car cette version perdrait le choix.

<!-- /schemd-section -->

<!-- schemd-section: id=confirm; title=Confirmer que rien n’a changé -->

Comparez les dessins et non le texte, puisque la source diffère normalement. Un instantané de `@schemd/core` énumère chaque position et chaque tracé sous forme de texte, sans couleurs ni balisage.

```ts
import { parseSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { jsonToSchemd, schemdToJson } from '@schemd/json';

const fence = { title: 'Feedback network', bounds: 'auto' } as const;
const source = `resistor:RF "47 k" at (120, 100) #amber
resistor:RG "10 k" right-of RF by 120 #amber
RF.out -> RG.in #cyan [ortho]`;

const back = jsonToSchemd(schemdToJson(source, fence));
if (!back.ok) throw new Error(back.issues[0]!.message);

const snapshot = (text: string) => snapshotSchematic(parseSchematic(text, fence), fence);
console.log(snapshot(back.source) === snapshot(source));
```

<!-- schemd-output -->

```text
true
```

<!-- /schemd-section -->
