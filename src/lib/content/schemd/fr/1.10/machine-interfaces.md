<!-- schemd-doc: id=machine-interfaces; label=Interfaces machine; title=Connectez agents, linters et générateurs; summary=Export de grammaire optionnel (EBNF, GBNF, JSON IR Schema), 41 sous-codes de diagnostic, audit de chevauchement d’étiquettes, formatage canonique, API HTTP et paquets compagnons.; category=Connecter les outils; order=85 -->

`@schemd/core` 1.6.0 fournit trois sous-chemins dédiés conçus pour les analyseurs, le décodage contraint, les boucles de réparation automatisées et les générateurs de code. Chacun disposant de son propre export, les hôtes qui n’appellent que `compileSchematic` ne paient aucun octet supplémentaire.

<!-- schemd-section: id=grammar-subpath; eyebrow=01 / Grammaire; title=Exportez les grammaires EBNF, GBNF et JSON Schema formelles; example-title=Paire de Bell à décodage contraint; example-summary=Un état de Bell à deux qubits dont la syntaxe, les bornes, les symboles mathématiques et les attributs de bloc dérivent directement de @schemd/core/grammar. -->

`@schemd/core/grammar` génère chaque artefact directement depuis les tables du compilateur afin que prompts et grammaires ne puissent jamais dériver de l’analyseur :

```ts
import {
	SCHEMATIC_LANGUAGE_DESCRIPTOR,
	SCHEMATIC_MATH_COMMANDS,
	buildSchemdEbnf,
	buildSchemdGbnf,
	buildSchemdJsonSchema
} from '@schemd/core/grammar';

const ebnf = buildSchemdEbnf(); // ISO-style grammar reference
const gbnf = buildSchemdGbnf(); // llama.cpp / constrained decoding grammar
const schema = buildSchemdJsonSchema(); // Draft 2020-12 JSON IR schema
const mathCount = Object.keys(SCHEMATIC_MATH_COMMANDS).length; // 96
```

`SCHEMATIC_LANGUAGE_DESCRIPTOR` regroupe les attributs de bloc (`SCHEMATIC_FENCE_SCHEMA`), formes de placement (`SCHEMATIC_PLACEMENT_SCHEMA`), options de connexion (`SCHEMATIC_CONNECTION_SCHEMA`), couleurs sémantiques, budgets de ressources, en-têtes de sous-circuits, les 96 commandes mathématiques (enveloppes `\text`, `\mathrm`, `\rm` et espacements) ainsi que tous les schémas de composants dans un unique objet sérialisable en JSON.

Explorez ou téléchargez chaque artefact sur la page [Grammaire machine](/grammar) ou récupérez les formats bruts via `GET /api/grammar?format=ebnf|gbnf|json-schema|descriptor`.

```schemd title="Constrained-decoding Bell pair"
prepare:Q0 "|0\rangle" at (100, 120) #emerald
prepare:Q1 "|0\rangle" at (100, 260) #blue
hadamard:H0 "H" at (260, 120) #purple
cnot:CX0 at (440, 190) #cyan [fit=wires]
measure:M0 "bit_0" at (640, 120) #emerald
measure:M1 "bit_1" at (640, 260) #emerald

Q0.out -> H0.in #emerald [quantum ortho]
H0.out -> CX0.in1 #purple [quantum ortho]
Q1.out -> CX0.in2 #blue [quantum ortho]
CX0.out1 -> M0.in #cyan [quantum ortho]
CX0.out2 -> M1.in #cyan [quantum ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=diagnostics-subpath; eyebrow=02 / Diagnostics; title=Auditez structurellement les erreurs et chevauchements d’étiquettes; example-title=Régulateur shunt sans chevauchement; example-summary=Des choix explicites de label-pos gardent chaque valeur hors des corps voisins et des pistes orthogonales. -->

`@schemd/core/diagnostics` encapsule les erreurs et la géométrie du compilateur dans des enregistrements déterministes exploitables par machine :

- `SCHEMATIC_DIAGNOSTIC_SUBCODES` énumère les 41 sous-codes fins (`invalid-port`, `overlap`, `wire-no-route`, `bus-width-mismatch`, `placement-cycle`, …).
- `classifyDiagnostic(input, components)` enrichit une erreur avec `subcode`, des données typées `data` (telles que `validPorts` ou les identifiants impliqués) et un indice `hint` optionnel.
- `diagnoseSchematicStructured(source, options)` retourne tous les diagnostics structurés en un seul appel sans lever d’exception.
- `checkLabelOverlaps(document, fence)` détecte les collisions `label-label`, `label-component` et `label-wire` à partir des largeurs Arial compactes et propose un `suggestedLabelPos` dégagé.
- `auditSchematic(source, options)` exécute diagnostics structurés, mise en page, routage, règles de netlist et détection de chevauchements d’étiquettes en un seul appel.

```ts
import { auditSchematic } from '@schemd/core/diagnostics';

const report = auditSchematic(source, { bounds: 'auto', title: 'Shunt regulator' });
if (report.ok) {
	console.log(report.rules.length, report.labelOverlaps.length);
} else {
	console.log(report.diagnostics.map((d) => [d.subcode, d.hint]));
}
```

```schemd title="Non-overlapping shunt regulator" labels="value"
source:VS6 "12\,V" at (100, 220) #blue [type=voltage-dc label-pos=left]
resistor:RS6 "820\,\ohm" at (280, 120) #amber [label-pos=top]
junction:JR6 at (450, 120) #cyan [labels=none]
diode:DZ6 "5.1\,V" at (450, 270) #rose [type=zener orientation=up label-pos=right]
port:VR6 "V_\text{reg}" at (640, 120) #emerald [label-pos=right]
ground:GR6 at (280, 390) #blue [labels=none]

VS6.positive -> RS6.in #amber [ortho]
RS6.out -> JR6.node #amber [ortho]
JR6.node -> DZ6.cathode #rose [ortho]
JR6.node -> VR6.in #emerald [ortho marker-end=arrow]
DZ6.anode -> GR6.in #slate [ortho]
VS6.negative -> GR6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=format-subpath; eyebrow=03 / Formatage; title=Formatez, matérialisez et patchez le DSL; example-title=Suiveur d’émetteur patché; example-summary=Un étage tamponné formaté canoniquement avec coordonnées explicites et placement d’étiquette par composant. -->

`@schemd/core/format` reconvertit les AST et listes de modifications en texte `schemd` propre et déterministe :

```ts
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource
} from '@schemd/core/format';

const nextSource = patchSchematicSource(source, [
	{ op: 'move-component', id: 'RE6', x: 460, y: 310 },
	{ op: 'set-option', id: 'RE6', key: 'label-pos', value: 'right' }
]);
```

Sept opérations typées (`add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection`, `remove-connection`) permettent aux boucles de réparation automatiques de corriger une déclaration à la fois tout en préservant les lignes voisines et les commentaires.

```schemd title="Patched emitter follower"
power:VP6 "5 V" at (460, 70) #rose [type=vcc label-pos=top]
port:VIN6 "V_\text{in}" at (120, 190) #blue [label-pos=left]
resistor:RB6 "15 k\Omega" at (280, 190) #amber [label-pos=top]
transistor:Q6 "BC547" at (460, 190) #purple [type=npn label-pos=right]
resistor:RE6 "1 k\Omega" at (460, 330) #amber [orientation=down label-pos=right]
port:VO6 "V_\text{out}" at (660, 260) #emerald [label-pos=right]
ground:GE6 at (460, 460) #blue [labels=none]

VP6.in -> Q6.collector #purple [ortho]
VIN6.out -> RB6.in #blue [ortho]
RB6.out -> Q6.base #amber [ortho]
Q6.emitter -> RE6.in #purple [ortho]
Q6.emitter -> VO6.in #emerald [ortho marker-end=arrow]
RE6.out -> GE6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=endpoints-and-companions; eyebrow=04 / Écosystème; title=Points d’accès HTTP, documentation agents et paquets compagnons -->

Ce site sert des interfaces texte et JSON directement depuis la version installée de `@schemd/core` :

| Route                                      | Format                            | Rôle                                                                                           |
| ------------------------------------------ | --------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`/grammar`](/grammar)                     | HTML                              | Explorateur interactif d’EBNF, GBNF, JSON IR Schema et des 96 commandes mathématiques          |
| [`/api/grammar`](/api/grammar?format=ebnf) | `text/plain` / `application/json` | Téléchargements bruts via `?format=ebnf\|gbnf\|json-schema\|descriptor`                        |
| `POST /api/verify`                         | `application/json`                | Vérification bornée renvoyant règles de conception, `labelOverlaps` et `structuredDiagnostics` |
| `POST /api/format`                         | `application/json`                | Transformations `canonical`, `materialize` et `patch` avec résumé d’audit et limite de débit   |
| [`/llms.txt`](/llms.txt)                   | `text/plain`                      | Index compact pour les moteurs et assistants LLM                                               |
| [`/llms-full.txt`](/llms-full.txt)         | `text/plain`                      | Référence autonome complète générée depuis les métadonnées vivantes du cœur                    |
| [`/SKILL.md`](/SKILL.md)                   | `text/markdown`                   | Compétence prête à charger avec exemples vérifiés et boucle de réparation                      |

Pour la génération sans coordonnées de plus haut niveau et l’intégration Model Context Protocol hors du compilateur minimal, trois paquets compagnons sans dépendance d’exécution s’appuient sur ces sous-chemins :

- **`@schemd/json`** valide la représentation structurée JSON IR (`validateSchemdJson`), convertit dans les deux sens (`jsonToSchemd`, `schemdToJson`) et compile le JSON directement (`compileSchemdJson`).
- **`@schemd/layout`**: placement automatique déterministe sans coordonnées (`layoutSchematic`) par couches de plus long chemin, rails sémantiques d’alimentation/masse, réduction des croisements par barycentre, espacement Arial exact et correction automatique de `label-pos`.
- **`@schemd/mcp`**: serveur MCP JSON-RPC 2.0 indépendant du moteur exposant 10 outils, 5 ressources de grammaire/schéma/UI et 3 prompts sur stdio ou transports personnalisés.

<!-- /schemd-section -->
