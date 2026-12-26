<!-- schemd-doc: id=tools; label=Les dix outils; title=Ce que fait chaque outil; summary=Arguments, résultats et erreurs des dix outils de @schemd/mcp, groupés selon leur travail.; category=Guides; order=20 -->

Chaque outil renvoie son résultat sous forme de contenu structuré, avec les mêmes données en texte JSON pour les clients qui n’affichent que du texte. Aucun outil n’écrit de fichier. Le client décide de ce qu’il fait de la source ou du SVG.

<!-- schemd-section: id=arguments; title=Arguments communs -->

`source` est du texte schemd sans la ligne d’en-tête du bloc. `fence` est un objet avec les réglages qui figureraient sur cette ligne :

| Champ      | Valeur                                         |
| ---------- | ---------------------------------------------- |
| `title`    | Texte                                          |
| `bounds`   | `"auto"`, ou un objet avec `width` et `height` |
| `labels`   | `both`, `value`, `id` ou `none`                |
| `standard` | `ieee` ou `iec`                                |

S’il est absent, la taille est automatique et le titre est `Schematic`.

<!-- /schemd-section -->

<!-- schemd-section: id=learn; title=Apprendre le langage -->

`schemd_schema` répond aux questions sur la grammaire. Sans argument, il énumère tous les types de composants. Avec `kind`, il renvoie les options et les bornes d’un composant, et `options` donne les bornes pour un réglage précis. `family` limite la liste à `electrical`, `digital`, `quantum` ou `uml`. `section` renvoie un chapitre de la grammaire, par exemple `placement` ou `limits`.

Un modèle devrait l’appeler avant d’utiliser un composant pour la première fois. Les noms de bornes sont l’erreur la plus fréquente.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Dessiner -->

| Outil              | Reçoit                                                                  | Renvoie                                                             |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `schemd_layout`    | `source`, `fence`, `columnGap`, `rowGap`, `autoOrient`, `resolveLabels` | Source avec coordonnées, positions, réseaux et remarques des règles |
| `schemd_compile`   | `source`, `fence`, `mode`, `idPrefix`, `includeSourceMap`, `autoLayout` | SVG, source, taille de la feuille, positions et mesures             |
| `schemd_from_json` | `document`, `compile`, `mode`, `defaultColor`                           | Source et, sauf si `compile` vaut `false`, le dessin compilé        |

Dans `schemd_compile`, `mode` vaut `full` par défaut. Un tel SVG contient les données dont `schemd_decompile` a besoin. Activez `autoLayout` pour placer les composants et compiler en un seul appel. Le document destiné à `schemd_from_json` est décrit dans les [guides de `@schemd/json`](/docs/json/latest/document-format).

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Vérifier -->

| Outil             | Renvoie                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------- |
| `schemd_diagnose` | Erreurs du compilateur avec ligne, colonne et conseil, et étiquettes recouvertes                                |
| `schemd_inspect`  | Les réseaux, les remarques des sept règles de conception, les étiquettes recouvertes, les fils et les positions |
| `schemd_describe` | Une description en anglais établie à partir des réseaux                                                         |
| `schemd_snapshot` | Toutes les positions et tous les tracés sous forme de texte, pour comparer deux versions                        |

Les quatre reçoivent `source` et `fence`. Utilisez `schemd_inspect` pour comparer un dessin à une demande, car une feuille qui compile peut tout de même relier les mauvaises broches.

<!-- /schemd-section -->

<!-- schemd-section: id=change; title=Modifier -->

`schemd_patch` change des déclarations isolées et laisse le reste du texte en l’état, commentaires compris. Chaque entrée de `edits` a un `op` : `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` ou `remove-connection`. Toutes sont vérifiées avant l’application de la première. La nouvelle source est compilée et inspectée, et les deux résultats sont renvoyés.

`schemd_decompile` reçoit un `svg` compilé en mode full et renvoie la source, avec la liste de ce qui n’a pas pu être récupéré.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = `resistor:R1 "1 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (300, 100) #amber
R1.out -> R2.in #amber`;

const result = server.callTool('schemd_patch', {
	source,
	edits: [
		{ op: 'set-label', id: 'R1', label: '47 k' },
		{ op: 'move-component', id: 'R2', x: 340, y: 100 }
	]
});
console.log(result.structuredContent.source);
```

<!-- schemd-output -->

```text
resistor:R1 "47 k" at (100, 100) #amber // feedback
resistor:R2 "1 k" at (340, 100) #amber
R1.out -> R2.in #amber
```

<!-- /schemd-section -->

<!-- schemd-section: id=errors; title=Erreurs -->

Un outil qui n’a pas pu faire son travail définit `isError`. Son contenu garde les diagnostics complets, et le modèle peut donc corriger la source et réessayer. `schemd_diagnose` est différent : trouver des erreurs est son but, et il renvoie un résultat normal avec `ok: false`.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const source = 'resistr:R1 #amber';
for (const tool of ['schemd_diagnose', 'schemd_compile']) {
	const { isError = false, structuredContent } = server.callTool(tool, { source });
	console.log(tool, isError, structuredContent.ok);
}
const { structuredContent } = server.callTool('schemd_patch', {
	source: 'resistor:R1 #amber',
	edits: [{ op: 'rename', id: 'R1' }]
});
console.log(structuredContent.issues);
```

<!-- schemd-output -->

```text
schemd_diagnose false false
schemd_compile true false
[
  {
    path: '/edits/0/op',
    message: 'op must be one of: add-component, remove-component, move-component, set-label, set-option, add-connection, remove-connection.'
  }
]
```

<!-- /schemd-section -->
