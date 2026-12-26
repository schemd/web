<!-- schemd-doc: id=validation; label=Validation et schéma; title=Vérifiez un document et renvoyez ses fautes; summary=Lisez les fautes que signale validateSchemdJson, renvoyez-les à un modèle de langage et utilisez le JSON Schema pour la sortie structurée.; category=Guides; order=30 -->

Rien ne garantit que le JSON d’un modèle ou d’une requête web ait la bonne forme. `validateSchemdJson` accepte n’importe quelle valeur et renvoie une liste de fautes, vide lorsque `jsonToSchemd` peut écrire la source.

<!-- schemd-section: id=issues; title=Lire les fautes -->

Chaque faute a deux champs. `path` est un JSON Pointer tel que `/components/0/kind`, et `message` dit ce qui est attendu à cet endroit. Toutes les fautes arrivent ensemble, si bien qu’un tour de plus suffit en général à les corriger.

```ts
import { validateSchemdJson } from '@schemd/json';

const answer: unknown = JSON.parse(`{
  "components": [
    { "kind": "resistr", "id": "R1", "at": { "x": 100, "y": 100 } },
    { "kind": "capacitor", "id": "C1", "colour": "#cyan" },
    { "kind": "source", "id": "V1", "options": { "type": "battry" } }
  ],
  "connections": [{ "from": "R1", "to": "C1.in" }]
}`);

for (const { path, message } of validateSchemdJson(answer)) console.log(path, message);
```

<!-- schemd-output -->

```text
/components/0/kind Unknown component kind "resistr".
/components/1/colour Unknown property "colour".
/components/2/options Option type must be one of: voltage-dc, voltage-ac, voltage-pulse, current-dc, current-ac, battery, vcvs, vccs, ccvs, cccs.
/connections/0/from from must be of the form ID.port.
```

Si la valeur n’est pas du tout un objet, le chemin est vide, ce qui désigne le document entier dans JSON Pointer.

<!-- /schemd-section -->

<!-- schemd-section: id=stages; title=Ce qui est vérifié, et quand -->

La validation lit les noms, les types et les valeurs. Elle connaît les options de chaque type de composant et signale les mauvaises sous `/components/N/options`, mais elle ne suit pas les références entre composants. Une connexion vers un composant absent passe donc cette étape et échoue à la suivante.

| Faute                                                                                       | Signalée par                                              |
| ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Propriété, type de composant ou option inconnus, mauvais type de donnée, couleur incorrecte | `validateSchemdJson`, `jsonToSchemd`, `compileSchemdJson` |
| Composant absent, borne inexistante, ID en double                                           | `compileSchemdJson`, dans `diagnostics`                   |
| Composants superposés, fil sans tracé possible                                              | `compileSchemdJson`, dans `diagnostics`                   |
| Alimentation en court-circuit, composant sans connexion                                     | `compileSchemdJson`, dans `rules` d’un bon résultat       |

Un programme ne devrait donc accepter un dessin que de `compileSchemdJson`. L’exemple cite une borne qu’une résistance n’a pas :

```ts
import { compileSchemdJson, validateSchemdJson } from '@schemd/json';

const document = {
	components: [
		{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
		{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
	],
	connections: [{ from: 'R1.gate', to: 'R2.in' }]
};

console.log(validateSchemdJson(document).length, 'issues');
const result = compileSchemdJson(document);
if (!result.ok)
	for (const { subcode, line, message, hint } of result.diagnostics)
		console.log(`${subcode}, line ${line}: ${message} ${hint}`);
```

<!-- schemd-output -->

```text
0 issues
invalid-port, line 4: Port R1.gate is invalid for resistor. Valid ports for R1 (resistor): in, out.
```

Le numéro de ligne se rapporte à `result.source`, le texte produit à partir du document.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; title=Utiliser le schéma pour la sortie structurée -->

`getSchemdJsonSchema()` renvoie un JSON Schema, draft 2020-12, établi à partir de la grammaire du compilateur installé. Transmettez-le comme paramètres d’un outil ou comme format de réponse d’un modèle.

```ts
import { getSchemdJsonSchema } from '@schemd/json';

const schema = getSchemdJsonSchema();
console.log(schema.$schema);
console.log(schema.required);

const tool = {
	name: 'draw_circuit',
	description: 'Draw a circuit from its parts and connections.',
	parameters: schema
};
console.log(JSON.stringify(tool).length < 4096);
```

<!-- schemd-output -->

```text
https://json-schema.org/draft/2020-12/schema
[ 'components' ]
true
```

Le schéma fixe la forme. Les règles qui lient deux champs, comme `at` et `placement`, et les options de chaque type de composant ne sont vérifiées que par les fonctions ci-dessus. Certains fournisseurs n’acceptent qu’une partie de JSON Schema ; consultez leur documentation pour savoir quels mots-clés ils refusent.

<!-- /schemd-section -->

<!-- schemd-section: id=repair; title=Renvoyer les fautes à un modèle -->

Renvoyez la liste telle quelle et redemandez le document entier. Les chemins étant exacts, un modèle peut rattacher chacun à un champ qu’il a écrit.

```ts
import { compileSchemdJson } from '@schemd/json';

/** The faults in a form that a model can act on, or the drawing. */
export function review(answer: unknown): { svg: string } | { faults: string[] } {
	const result = compileSchemdJson(answer);
	if (result.ok) return { svg: result.svg };
	return {
		faults: [
			...result.issues.map(({ path, message }) => `${path || '/'}: ${message}`),
			...result.diagnostics.map(({ message, hint }) => [message, hint].filter(Boolean).join(' '))
		]
	};
}

console.log(review({ components: [{ kind: 'resistor', id: '1R' }] }));
```

<!-- schemd-output -->

```text
{
  faults: [ '/components/0/id: id must match ^[A-Za-z][A-Za-z0-9_-]*$.' ]
}
```

Limitez le nombre de tours. [`@schemd/mcp`](/docs/mcp/latest/setup) propose la même vérification à un client IA sous forme d’outil.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limiter les entrées non fiables -->

`compileSchemdJson` accepte `limits`, avec les mêmes noms que le compilateur. Un document qui dépasse une limite renvoie un diagnostic et aucun dessin. Les autres fonctions n’ont pas cette option, car elles ne compilent rien.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson(
	{
		components: [
			{ kind: 'resistor', id: 'R1', at: { x: 100, y: 100 } },
			{ kind: 'resistor', id: 'R2', at: { x: 300, y: 100 } }
		]
	},
	{ limits: { components: 1 } }
);
if (!result.ok) console.log(result.diagnostics[0]!.code, result.diagnostics[0]!.message);
```

<!-- schemd-output -->

```text
limit Schematic exceeds the 1 component limit.
```

[Limites](/docs/latest/limits) donne tous les noms avec leur valeur par défaut.

<!-- /schemd-section -->
