<!-- schemd-doc: id=getting-started; label=Premier dessin en JSON; title=Dessinez un circuit à partir de JSON; summary=Installez @schemd/json, décrivez un filtre sous forme d’objet JSON et compilez-le en SVG en un seul appel.; category=Guides; order=10 -->

Un programme qui construit des circuits a déjà les composants en mémoire, et un modèle de langage à sortie structurée renvoie du JSON. Dans les deux cas, un objet est plus facile à produire que du texte schemd. `@schemd/json` reçoit cet objet, le vérifie, écrit la source schemd et compile le dessin.

<!-- schemd-section: id=install; title=Installer le paquet -->

Le paquet n’a pas de dépendance propre. Il utilise la copie de `@schemd/core` de votre projet, installez donc les deux. Node.js 24 ou une version ultérieure est requis.

```sh
npm install @schemd/json @schemd/core
```

Toute version de core à partir de 1.6.0 et antérieure à 2.0.0 est acceptée. Utilisez la version 1.7.0 ou une version ultérieure si une feuille demande des symboles IEC, car le champ `standard` en dépend. Utilisez la version 1.10.0 ou une version ultérieure pour `annotations`, qui indique les tensions et les courants.

<!-- /schemd-section -->

<!-- schemd-section: id=compile; title=Compiler l’objet -->

Un document n’a besoin que de `components`. La plupart ont aussi des `connections`, dont les extrémités s’écrivent `ID.port`, et un `fence` qui donne un nom au dessin. Enregistrez le programme ci-dessous sous le nom `filter.mts` et lancez-le avec `node filter.mts`.

```ts
import { compileSchemdJson, type SchemdJsonDocument } from '@schemd/json';
import { writeFileSync } from 'node:fs';

const filter: SchemdJsonDocument = {
	fence: { title: 'RC low-pass filter', bounds: 'auto' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{ kind: 'resistor', id: 'R1', label: '1 k\\Omega', at: { x: 240, y: 100 }, color: '#amber' },
		{ kind: 'port', id: 'OUT', label: 'Output', at: { x: 480, y: 100 }, color: '#emerald' },
		{
			kind: 'capacitor',
			id: 'C1',
			label: '100 nF',
			at: { x: 360, y: 200 },
			color: '#cyan',
			options: { orientation: 'down', 'label-pos': 'left' }
		},
		{ kind: 'ground', id: 'G1', at: { x: 360, y: 320 }, options: { 'label-pos': 'bottom' } }
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue', curve: 'ortho' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'R1.out', to: 'C1.in', color: '#emerald', curve: 'ortho', net: 'VOUT' },
		{ from: 'C1.out', to: 'G1.in', curve: 'ortho' }
	]
};

const result = compileSchemdJson(filter);
if (!result.ok) {
	for (const { path, message } of result.issues) console.error(path, message);
	for (const { line, message } of result.diagnostics) console.error(`line ${line}`, message);
	process.exit(1);
}
writeFileSync('filter.svg', result.svg);
process.stdout.write(result.source);
```

Il écrit `filter.svg` et affiche la source dont provient le dessin :

<!-- schemd-output -->

```schemd bounds="auto" title="RC low-pass filter"
port:IN "Input" at (80, 100) #blue
resistor:R1 "1 k\Omega" at (240, 100) #amber
port:OUT "Output" at (480, 100) #emerald
capacitor:C1 "100 nF" at (360, 200) #cyan [orientation=down label-pos=left]
ground:G1 at (360, 320) #slate [label-pos=bottom]

IN.out -> R1.in #blue [ortho]
R1.out -> OUT.in #emerald [ortho net=VOUT]
R1.out -> C1.in #emerald [ortho net=VOUT]
C1.out -> G1.in #slate [ortho]
```

La masse n’a pas de couleur dans l’objet et a donc reçu `#slate`, la valeur par défaut. Indiquez `defaultColor` pour en choisir une autre.

<!-- /schemd-section -->

<!-- schemd-section: id=failures; title=Deux sortes d’échec -->

`compileSchemdJson` ne lève pas d’exception quand le document est erroné. La fonction renvoie `ok: false`, et la raison figure dans l’une de ces deux listes :

- `issues` contient les fautes du JSON lui-même, comme une propriété inconnue ou une couleur illisible. Chacune porte un JSON Pointer vers le champ.
- `diagnostics` contient les fautes que le compilateur trouve ensuite, comme une borne que le composant n’a pas ou deux composants superposés. Elles indiquent une ligne et une colonne de la source produite, qui est renvoyée avec elles.

Une seule des deux listes est remplie à la fois, car un document dont le JSON est fautif n’est jamais compilé. [Validation](/docs/json/latest/validation) explique comment utiliser les deux.

<!-- /schemd-section -->

<!-- schemd-section: id=result; title=Contenu d’un bon résultat -->

Outre `svg` et `source`, le résultat contient ce que le compilateur a mesuré. `netlist` énumère les réseaux, `rules` les remarques des règles de conception et `labelOverlaps` les étiquettes placées sur un fil ou sur un autre composant. Vérifiez les deux derniers avant de publier un dessin généré, car aucun n’arrête la compilation.

Vous pouvez aussi omettre les coordonnées. Le compilateur place alors lui-même les composants, ce qui suffit pour une courte chaîne. Pour un circuit avec des branches, passez `source` à [`@schemd/layout`](/docs/layout/latest/getting-started) et compilez ce qu’il renvoie.

<!-- /schemd-section -->
