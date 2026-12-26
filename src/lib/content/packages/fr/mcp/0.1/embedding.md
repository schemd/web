<!-- schemd-doc: id=embedding; label=Dans votre propre programme; title=Exécutez le serveur dans votre programme; summary=Créez le serveur avec createSchemdMcpServer, appelez directement ses outils, reliez-le à un flux et fixez des limites pour les entrées non fiables.; category=Guides; order=40 -->

Le programme en ligne de commande tient en quelques lignes autour de `createSchemdMcpServer`. Le serveur lui-même n’utilise aucun module de Node.js et peut donc fonctionner dans un navigateur, dans un worker ou derrière une route HTTP. Votre code transmet les messages et renvoie les réponses.

<!-- schemd-section: id=tools; title=Appeler directement un outil -->

Une application qui dialogue déjà avec un modèle n’a peut-être besoin que des outils. `tools` contient les définitions sous la forme qu’attendent les fournisseurs de modèles, avec un nom, une description et un JSON Schema. `callTool` exécute l’un d’eux.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
const definitions = server.tools.map(({ name, description, inputSchema }) => ({
	name,
	description,
	parameters: inputSchema
}));
console.log(definitions.length);

const { structuredContent } = server.callTool('schemd_layout', {
	source: `power:VCC "5 V" #rose
resistor:R1 "330" #amber
ground:GND #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> GND.in #slate [ortho]`
});
console.log(structuredContent.source);
```

<!-- schemd-output -->

```text
10
power:VCC "5 V" at (120, 160) #rose
resistor:R1 "330" at (120, 340) #amber [orientation=down label-pos=left]
ground:GND at (120, 540) #slate [label-pos=bottom]
VCC.in -> R1.in #rose [ortho]
R1.out -> GND.in #slate [ortho]
```

Un nom inconnu ne lève pas d’exception. Le résultat a `isError` et un message.

<!-- /schemd-section -->

<!-- schemd-section: id=messages; title=Traiter les messages MCP -->

`handleMessage` reçoit un message JSON-RPC déjà analysé, tandis que `handleLine` en reçoit le texte. Les deux renvoient la réponse, ou `undefined` pour une notification, qui n’en a pas. Tout s’exécute aussitôt et dans le même thread.

| Code     | Sens                                    |
| -------- | --------------------------------------- |
| `-32700` | La ligne n’est pas du JSON              |
| `-32600` | Le message n’est pas une requête valide |
| `-32601` | Méthode inconnue                        |
| `-32602` | Mauvais paramètres                      |
| `-32002` | La ressource n’existe pas               |

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
console.log(server.handleLine('{"jsonrpc":"2.0","id":1,"method":"ping"}'));
console.log(server.handleLine('{"jsonrpc":"2.0","id":2,"method":"draw"}'));
console.log(server.handleLine('{"jsonrpc":"2.0","method":"notifications/initialized"}'));
```

<!-- schemd-output -->

```text
{"jsonrpc":"2.0","id":1,"result":{}}
{"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"Method not found: draw"}}
undefined
```

<!-- /schemd-section -->

<!-- schemd-section: id=stream; title=Relier un flux -->

`attachStdioTransport` lit des lignes dans un flux et écrit les réponses dans un autre. Il accepte toute paire dotée de `on('data')`, `on('end')` et `write`. Avec les flux du processus, voici un serveur complet :

<!-- schemd-typecheck -->

```ts
import { attachStdioTransport, createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer({ limits: { components: 100 } });
attachStdioTransport(server, process.stdin, process.stdout);
```

La sortie standard appartient au protocole. Écrivez vos propres messages sur l’erreur standard, car un seul `console.log` rompt la connexion.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; title=Limites -->

Un modèle peut envoyer par erreur un très grand circuit. Le serveur démarre donc avec des limites plus basses que celles du compilateur, et `limits` remplace celles que vous nommez.

```ts
import { createSchemdMcpServer, DEFAULT_MCP_LIMITS } from '@schemd/mcp';

console.log(DEFAULT_MCP_LIMITS);

const small = createSchemdMcpServer({ limits: { components: 2 } });
const { structuredContent } = small.callTool('schemd_diagnose', {
	source: 'resistor:R1 #amber\nresistor:R2 #amber\nresistor:R3 #amber'
});
console.log(structuredContent.diagnostics);
```

<!-- schemd-output -->

```text
{
  components: 512,
  connections: 2048,
  sourceCharacters: 262144,
  wireCrossings: 2048,
  svgOutputBytes: 2097152,
  placementDepth: 64,
  routingAttempts: 16
}
[
  {
    code: 'limit',
    subcode: 'other',
    message: 'Schematic exceeds the 2 component limit.',
    line: 3,
    data: {}
  }
]
```

Ces limites bornent la taille d’un appel. Elles ne restreignent ni le nombre d’appels ni la durée d’exécution du programme. Un service public a besoin de sa propre limite de requêtes et d’un worker que l’on puisse arrêter.

<!-- /schemd-section -->
