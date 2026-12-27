<!-- schemd-doc: id=document-format; label=Format du document; title=Tous les champs du document JSON; summary=L’en-tête, les composants, les positions relatives, les connexions et les sous-circuits qu’un document JSON schemd peut contenir, avec les limites de chaque valeur.; category=Guides; order=20 -->

Le document reflète le langage textuel : un objet par déclaration, et une propriété pour chaque chose que la déclaration peut dire. Aucune autre propriété n’est acceptée. Un nom mal orthographié est donc signalé et jamais ignoré.

<!-- schemd-section: id=top; title=Le niveau supérieur -->

| Propriété     | Obligatoire | Contenu                                                             |
| ------------- | ----------- | ------------------------------------------------------------------- |
| `components`  | oui         | Au moins un composant ou une instance de sous-circuit               |
| `connections` | non         | Les fils qui les relient                                            |
| `annotations` | non         | Références de tension et de courant                                 |
| `subcircuits` | non         | Des blocs que `components` peut utiliser par leur nom               |
| `fence`       | non         | Titre, taille de la feuille, mode des étiquettes et norme de dessin |

Les quatre propriétés de `fence` sont toutes facultatives.

| Propriété  | Valeur                                              | Si elle est omise                        |
| ---------- | --------------------------------------------------- | ---------------------------------------- |
| `title`    | Une ligne de 1 à 256 caractères                     | `Schematic`, ou `defaultTitle`           |
| `bounds`   | `"auto"`, ou `width` et `height` en nombres entiers | `"auto"`                                 |
| `labels`   | `both`, `value`, `id` ou `none`                     | Le compilateur affiche les deux          |
| `standard` | `ieee` ou `iec`                                     | Le compilateur utilise les symboles IEEE |

<!-- /schemd-section -->

<!-- schemd-section: id=components; title=Composants -->

`kind` et `id` sont obligatoires. Le type est l’un des [composants que connaît le compilateur](/components), ou le nom d’un sous-circuit du même document. Un `id` commence par une lettre et continue avec des lettres, des chiffres, `_` ou `-`.

| Propriété   | Valeur                                                                                               |
| ----------- | ---------------------------------------------------------------------------------------------------- |
| `label`     | Une ligne de texte sans guillemets doubles. Les notations mathématiques comme `\Omega` sont permises |
| `at`        | `x` et `y`, le centre du composant                                                                   |
| `placement` | Une liste de relations avec d’autres composants, utilisée à la place de `at`                         |
| `color`     | Une couleur : `#amber`, une couleur hexadécimale, `rgb(...)` ou `hsl(...)`                           |
| `options`   | Les options propres au composant, avec des textes ou des nombres pour valeurs                        |

En JSON, une barre oblique inverse s’écrit deux fois, et un kiloohm devient donc `"1 k\\Omega"`. Les options sont celles du langage textuel. Un `ic` doit y déclarer au moins un côté de broches, par exemple `"left": "VIN,GND"`.

Un composant a soit `at`, soit `placement`. La présence des deux est une faute, tandis que leur absence laisse la position au compilateur.

<!-- /schemd-section -->

<!-- schemd-section: id=placement; title=Positions par rapport à un autre composant -->

Chaque relation a un `kind` et un `ref`, le composant à partir duquel on mesure. Les types `right-of`, `left-of`, `above` et `below` acceptent un `gap`. Les deux autres, `aligned-x` et `aligned-y`, acceptent `at`, la borne du composant lui-même qui doit s’aligner sur `port` du composant de référence.

```ts
import { jsonToSchemd } from '@schemd/json';

const result = jsonToSchemd({
	fence: { title: 'Divider placed by relations' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{
			kind: 'resistor',
			id: 'R1',
			label: '22 k\\Omega',
			placement: [{ kind: 'right-of', ref: 'IN', gap: 100 }],
			color: '#amber'
		},
		{
			kind: 'port',
			id: 'OUT',
			label: 'Output',
			placement: [
				{ kind: 'right-of', ref: 'R1', gap: 120 },
				{ kind: 'aligned-y', ref: 'R1', port: 'out', at: 'in' }
			],
			color: '#emerald'
		}
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald' }
	]
});
if (result.ok) process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider placed by relations"
port:IN "Input" at (80, 100) #blue
resistor:R1 "22 k\Omega" right-of IN by 100 #amber
port:OUT "Output" right-of R1 by 120 aligned-y with R1.out at in #emerald

IN.out -> R1.in #blue
R1.out -> OUT.in #emerald
```

[Placement](/docs/latest/placement), dans la documentation du compilateur, donne le sens exact de chaque relation.

<!-- /schemd-section -->

<!-- schemd-section: id=connections; title=Connexions -->

`from` et `to` sont obligatoires et ont la forme `ID.port`. Toutes les autres propriétés modifient le tracé du fil ou ce qu’il représente.

| Propriété                  | Valeur                                                                  |
| -------------------------- | ----------------------------------------------------------------------- |
| `color`                    | Comme pour un composant                                                 |
| `curve`                    | `line` (la valeur par défaut), `ortho` ou `bezier`                      |
| `net`                      | Un nom de 1 à 64 caractères qui réunit des connexions en un seul réseau |
| `width`                    | Nombre de lignes du bus, de 1 à 256                                     |
| `label`                    | De 1 à 256 caractères à côté du fil                                     |
| `signal`                   | Le domaine du signal, comme `digital` ou `quantum`                      |
| `relation`                 | Une relation UML, comme `dependency`                                    |
| `markerStart`, `markerEnd` | La pointe de flèche à chaque extrémité                                  |
| `dashed`, `trunk`          | `true` ou `false`                                                       |

Utilisez `ortho` pour les circuits électriques. Une simple `line` va tout droit d’une broche à l’autre, et elle est refusée si un composant se trouve sur son passage.

<!-- /schemd-section -->

<!-- schemd-section: id=annotations; title=Tensions et courants -->

`annotations` indique une tension ou un courant sur le dessin, sans aucun effet sur le circuit. La propriété appartient au document ou à un sous-circuit et contient un objet pour chaque référence.

| Propriété    | Valeur                                                                             |
| ------------ | ---------------------------------------------------------------------------------- |
| `quantity`   | `voltage` ou `current`, obligatoire                                                |
| `from`, `to` | Deux bornes de la forme `ID.port`, toutes deux obligatoires                        |
| `label`      | De 1 à 256 caractères. Sans étiquette, seuls la flèche ou les signes sont dessinés |
| `color`      | Comme pour un composant                                                            |
| `side`       | `auto` (la valeur par défaut), `top`, `bottom`, `left` ou `right`                  |
| `style`      | `arrow` (la valeur par défaut) ou `signs`, pour une tension seulement              |
| `pos`        | `before`, `mid` (la valeur par défaut) ou `after`, pour un courant seulement       |

Une tension est positive en `from`, et un courant pointe vers `to`. Lorsque les deux bornes d’un courant sont sur des composants différents, une seule connexion doit les relier.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Shunt with its voltage and current' },
	components: [{ kind: 'resistor', id: 'RS', label: '0.1 \\Omega', at: { x: 150, y: 120 } }],
	annotations: [
		{ quantity: 'voltage', from: 'RS.in', to: 'RS.out', label: 'V_S', style: 'signs' },
		{ quantity: 'current', from: 'RS.in', to: 'RS.out', label: 'I_S', side: 'top' }
	]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Shunt with its voltage and current"
resistor:RS "0.1 \Omega" at (150, 120) #slate

voltage "V_S" across RS.in -> RS.out #slate [style=signs]
current "I_S" along RS.in -> RS.out #slate [side=top]
```

La propriété demande `@schemd/json` 0.2.0 et `@schemd/core` 1.10.0. Un compilateur plus ancien accepte toujours les autres documents, et `annotations` devient alors un problème signalé à son propre chemin. [Tensions et courants](/docs/latest/references), dans la documentation du compilateur, décrit les marques elles-mêmes.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Sous-circuits -->

Un bloc a un `name`, ses propres `components` et `connections`, ainsi que `expose`, qui donne un nom extérieur à une borne du bloc. `params` énumère les valeurs qu’une instance peut fixer. Un paramètre associé à un texte a ce texte pour valeur par défaut, et un paramètre à `null` doit être fixé à chaque fois.

Dans le bloc, `{{name}}` représente un paramètre. L’instance utilise le nom du bloc comme `kind` et transmet les valeurs dans `options`. Elle doit avoir `at`, et ne peut porter ni étiquette ni couleur.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Divider from a subcircuit' },
	subcircuits: [
		{
			name: 'divider',
			params: { top: null, bottom: '10 k\\Omega' },
			components: [
				{
					kind: 'resistor',
					id: 'RT',
					label: '{{top}}',
					at: { x: 0, y: 0 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				},
				{
					kind: 'resistor',
					id: 'RB',
					label: '{{bottom}}',
					at: { x: 0, y: 140 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				}
			],
			connections: [{ from: 'RT.out', to: 'RB.in', color: '#emerald' }],
			expose: { vin: 'RT.in', mid: 'RT.out', gnd: 'RB.out' }
		}
	],
	components: [
		{ kind: 'divider', id: 'U1', at: { x: 200, y: 100 }, options: { top: '22 k\\Omega' } },
		{ kind: 'testpoint', id: 'TP', label: 'V_{mid}', at: { x: 340, y: 170 }, color: '#emerald' }
	],
	connections: [{ from: 'U1.mid', to: 'TP.node', color: '#emerald', curve: 'ortho' }]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider from a subcircuit"
subcircuit divider [top bottom="10 k\Omega"] {
  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down label-pos=left]
  resistor:RB "{{bottom}}" at (0, 140) #amber [orientation=down label-pos=left]
  RT.out -> RB.in #emerald
  expose vin = RT.in
  expose mid = RT.out
  expose gnd = RB.out
}

divider:U1 at (200, 100) [top="22 k\Omega"]
testpoint:TP "V_{mid}" at (340, 170) #emerald

U1.mid -> TP.node #emerald [ortho]
```

<!-- /schemd-section -->
