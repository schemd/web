<!-- schemd-doc: id=resources-and-prompts; label=Ressources et prompts; title=Ressources et prompts; summary=Les cinq fichiers de référence et les trois prompts que propose le serveur, et quand un client ou une personne devrait s’en servir.; category=Guides; order=30 -->

Les outils sont appelés par le modèle. MCP a deux autres types de contenu : les ressources, qu’un client lit et peut ajouter à une conversation, et les prompts, qu’une personne choisit. Tous les clients n’affichent pas les deux. Les outils fonctionnent sans eux.

<!-- schemd-section: id=resources; title=Ressources -->

| Adresse                              | Contenu                                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `schemd://reference/grammar.ebnf`    | Le langage entier sous forme de grammaire EBNF                                            |
| `schemd://reference/grammar.gbnf`    | La grammaire en GBNF, pour une sortie contrainte avec llama.cpp                           |
| `schemd://reference/schema.json`     | Le JSON Schema d’un document `@schemd/json`                                               |
| `schemd://reference/descriptor.json` | Tous les composants, options, bornes, réglages d’en-tête et limites sous forme de données |
| `ui://schemd/preview.html`           | Une page qui affiche un dessin compilé                                                    |

Elles sont établies à partir des paquets installés et concordent donc toujours avec les outils.

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const server = createSchemdMcpServer();
for (const { uri, mimeType } of server.resources) console.log(mimeType, uri);

const reply = server.handleMessage({
	jsonrpc: '2.0',
	id: 1,
	method: 'resources/read',
	params: { uri: 'schemd://reference/grammar.ebnf' }
});
const { contents } = reply?.result as { contents: { text: string }[] };
console.log(contents[0]!.text.length > 1000);
```

<!-- schemd-output -->

```text
text/plain schemd://reference/grammar.ebnf
text/plain schemd://reference/grammar.gbnf
application/schema+json schemd://reference/schema.json
application/json schemd://reference/descriptor.json
text/html ui://schemd/preview.html
true
```

Le descripteur est long. Un modèle qui n’a besoin que d’un composant devrait appeler `schemd_schema`, qui renvoie cette seule partie.

<!-- /schemd-section -->

<!-- schemd-section: id=preview; title=La page d’aperçu -->

`ui://schemd/preview.html` est un fichier HTML unique, sans script externe. La page a des boutons de zoom et affiche l’ID du composant ou le réseau du fil placé sous le pointeur. Ce texte demande un SVG compilé en mode full.

La page attend un message de la fenêtre qui la contient. Envoyez un objet avec `svg` et, si vous le souhaitez, `title` :

<!-- schemd-typecheck -->

```ts
import { PREVIEW_HTML } from '@schemd/mcp';

export function preview(frame: HTMLIFrameElement, svg: string, title: string) {
	frame.addEventListener('load', () => frame.contentWindow?.postMessage({ svg, title }, '*'), {
		once: true
	});
	frame.sandbox.add('allow-scripts');
	frame.srcdoc = PREVIEW_HTML;
}
```

La page insère le SVG tel quel dans son document. Ne lui envoyez que des sorties du compilateur, et gardez l’attribut `sandbox` comme indiqué.

<!-- /schemd-section -->

<!-- schemd-section: id=prompts; title=Prompts -->

| Prompt             | Arguments                                       | Usage                                                                            |
| ------------------ | ----------------------------------------------- | -------------------------------------------------------------------------------- |
| `design_circuit`   | `description`, et `domain` si vous le souhaitez | Un nouveau dessin à partir d’une description                                     |
| `repair_schematic` | `source`                                        | Une source avec des erreurs, des règles enfreintes ou des étiquettes recouvertes |
| `explain_svg`      | `svg`                                           | L’explication d’un dessin compilé en mode full                                   |

`domain` vaut `electrical`, `digital`, `quantum` ou `uml`. Chaque prompt renvoie un message qui nomme les outils à utiliser et leur ordre. Un client sans menu pour les prompts peut tout de même demander le texte :

```ts
import { createSchemdMcpServer } from '@schemd/mcp';

const reply = createSchemdMcpServer().handleMessage({
	jsonrpc: '2.0',
	id: 1,
	method: 'prompts/get',
	params: { name: 'design_circuit', arguments: { description: 'An LED with a resistor' } }
});
const { messages } = reply?.result as { messages: { role: string; content: { text: string } }[] };
console.log(messages[0]!.role);
console.log(messages[0]!.content.text);
```

<!-- schemd-output -->

```text
user
Design a schemd diagram for: An LED with a resistor. Query schemd_schema if unsure about ports, emit coordinate-free DSL or run schemd_layout, verify zero diagnostics and zero label overlaps with schemd_inspect, then compile with schemd_compile.
```

<!-- /schemd-section -->
