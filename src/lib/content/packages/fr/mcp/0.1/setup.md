<!-- schemd-doc: id=setup; label=Mise en place; title=Reliez schemd à un client IA; summary=Démarrez le serveur @schemd/mcp depuis un client MCP, vérifiez qu’il répond et donnez à un modèle les étapes qui mènent à un dessin correct.; category=Guides; order=10 -->

`@schemd/mcp` est un serveur pour le Model Context Protocol (MCP). Il donne à un client IA le compilateur schemd sous forme d’outils, afin que le modèle puisse tester un circuit avant de vous le montrer. Le serveur fonctionne sur votre ordinateur et n’émet lui-même aucune requête réseau.

<!-- schemd-section: id=client; title=Ajouter le serveur à un client -->

Node.js 24 ou une version ultérieure est requis. La plupart des clients lisent un fichier JSON avec un objet `mcpServers`. Ajoutez cette entrée et redémarrez le client :

```json
{
	"mcpServers": {
		"schemd": {
			"command": "npx",
			"args": ["-y", "@schemd/mcp"]
		}
	}
}
```

`npx` télécharge le paquet la première fois et le garde dans son cache. Le nom et l’emplacement du fichier dépendent du client, dont la documentation indique les deux. Pour Claude Code, il existe une commande :

```sh
claude mcp add schemd -- npx -y @schemd/mcp
```

<!-- /schemd-section -->

<!-- schemd-section: id=version; title=Utiliser une version fixe -->

Une équipe devrait utiliser la même version partout. Installez le serveur dans le projet avec les paquets sur lesquels il s’appuie :

```sh
npm install --save-dev @schemd/mcp @schemd/core @schemd/json @schemd/layout
```

L’entrée devient alors `"args": ["--no", "schemd-mcp"]`. Avec `--no`, `npx` utilise la copie du projet ou échoue, et la version suit votre lockfile. Le client doit lancer la commande dans le dossier du projet.

<!-- /schemd-section -->

<!-- schemd-section: id=check; title=Vérifier qu’il répond -->

Le serveur lit un message JSON par ligne et écrit une ligne pour chaque réponse. Vous pouvez le tester sans client :

<!-- schemd-file: requests.jsonl -->

```json
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1"}}}
```

<!-- schemd-run -->

```sh
npx -y @schemd/mcp < requests.jsonl
```

<!-- schemd-output -->

```json
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-03-26","serverInfo":{"name":"@schemd/mcp","version":"0.1.2"},"capabilities":{"tools":{},"resources":{},"prompts":{}}}}
```

Le programme ci-dessous fait la même requête depuis Node.js, avec le serveur de votre projet.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';
import { readFileSync } from 'node:fs';

const server = createSchemdMcpServer();
console.log(server.handleLine(readFileSync('requests.jsonl', 'utf8').trim()));
```

<!-- schemd-output -->

```json
{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2025-03-26","serverInfo":{"name":"@schemd/mcp","version":"0.1.2"},"capabilities":{"tools":{},"resources":{},"prompts":{}}}}
```

Les révisions `2025-03-26` et `2024-11-05` du protocole sont prises en charge. Si un client en demande une autre, le serveur propose la plus récente des deux.

<!-- /schemd-section -->

<!-- schemd-section: id=workflow; title=Des étapes qui donnent de bons résultats -->

Les modèles ont tendance à deviner les coordonnées, et des coordonnées devinées se chevauchent. Demandez d’abord le circuit et laissez les positions au serveur :

1. Le modèle écrit les composants et les fils sans coordonnées.
2. `schemd_layout` les place et renvoie la nouvelle source.
3. `schemd_inspect` énumère les réseaux et les règles de conception enfreintes, que le modèle compare à votre demande.
4. `schemd_compile` renvoie le SVG.

Le prompt `design_circuit` contient ces étapes. Si le client affiche les prompts, choisissez-le et décrivez le circuit. Sinon, écrivez une demande telle que : « Dessine une alimentation de 5 V, une résistance de 330 Ω et une LED en série. Utilise schemd_layout, puis vérifie les réseaux avec schemd_inspect. »

[Les dix outils](/docs/mcp/latest/tools) décrit ce que chaque outil reçoit et renvoie.

<!-- /schemd-section -->

<!-- schemd-section: id=problems; title=Si le client n’affiche aucun outil -->

- Exécutez `node --version` dans le même environnement. Un client lancé depuis une icône du bureau peut trouver un Node.js plus ancien.
- Exécutez la commande `npx` dans un terminal. Elle attend une entrée si tout fonctionne, et affiche une erreur dans le cas contraire.
- Cherchez dans le journal du client le message que le serveur a donné en s’arrêtant.

<!-- /schemd-section -->
