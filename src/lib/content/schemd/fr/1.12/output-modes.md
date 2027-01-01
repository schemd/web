<!-- schemd-doc: id=output-modes; label=Modes de sortie; title=Choisissez le mode SVG le plus léger et fidèle; summary=La sortie statique, le CSS de thème embarqué et les crochets sémantiques complets partagent une géométrie identique.; category=Exporter le rendu; order=60 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples demonstrate emitted markup, not connectivity. -->

<!-- schemd-section: id=modes; eyebrow=01 / Sortie; title=Séparez la géométrie de la charge utile interactive; example-title=Géométrie identique dans chaque mode -->

| Mode           | Ajoute                                                                 | Adapté à                                               |
| -------------- | ---------------------------------------------------------------------- | ------------------------------------------------------ |
| `default`      | uniquement du SVG statique accessible                                  | articles, exports compatibles e-mail, actifs immuables |
| `embedded-css` | thème isolé et classes d’état                                          | documents réactifs à thème                             |
| `full`         | attributs de données pour nœuds, bornes, fils, lignes source et réseau | correspondance de l’aire de jeu et simulations         |

Tous les modes partagent un seul document analysé, une seule mise en page, un seul jeu de trajets et un seul `viewBox`. Seuls le style et les métadonnées varient : le dessin ne bouge jamais. Le SVG brut affiché dans l’aire de jeu est la chaîne exacte montrée en vue rendue, sans reconstruction d’instantané DOM.

Lorsque les crochets de fils sont actifs, chaque fil de signal porte sa topologie résolue via `data-net-id`. Un réseau nommé conserve le nom de l’auteur, et un réseau anonyme reçoit un identifiant stable `$N`. La carte source expose la même valeur dans `SchematicWireSource.netId`, que les connecteurs UML purement relationnels omettent. Chaque point de jonction tracé par le routeur porte la classe `schematic-junction` afin qu’un hôte puisse styler les raccords séparément des bornes, y compris les points de dérivation et les croisements sur un même réseau.

Une connexion écrite avec `trunk` porte toujours `data-wire-trunk`, et un composant déclaré `fit=wires` porte `data-fit="wires"`, permettant au décompilateur de les relire tous deux. Un composant sans étiquette n’émet pas de texte d’étiquette et possède un `data-node-label` vide en mode `full`. L’élément `<svg>` racine déclare par défaut la pile mesurée `Arial, Helvetica, 'Liberation Sans', Arimo, sans-serif`.

```schemd bounds="760x320" title="Same geometry in every mode"
source:PK "12 V" at (90, 130) #emerald [type=battery]
switch:KS "key" at (300, 130) #amber [type=pushbutton]
load:MS "motor" at (540, 130) #emerald [type=motor]

PK.positive -> KS.in #purple [line]
KS.out -> MS.in #emerald [line]
```

Le mode `full` conserve des identifiants locaux au diagramme et fournit des cibles de bornes accessibles. Aucun script ni police externe n’est jamais injecté, pas plus que d’image matricielle, d’URL de données ou de `foreignObject`.

<!-- /schemd-section -->

<!-- schemd-section: id=optimization; eyebrow=02 / Octets; title=Réutilisez les symboles canoniques; example-title=Diodes Zener répétées -->

Une définition `<symbol>` unique est partagée par tous les composants identiques. Une orientation ne coûte qu’une rotation de l’instance. Une porte ou un bloc [ajusté](/docs/1.12/fit) ne partage sa définition qu’avec des composants dont les bornes atterrissent aux mêmes positions, puisque sa forme dépend de ses fils. Une famille inutilisée n’ajoute aucun octet : un grand schéma composé de peu de types distincts reste ainsi très compact.

```schemd bounds="820x300" title="Repeated Zener diodes"
diode:ZA at (130, 120) #slate [type=zener]
diode:ZB at (370, 120) #rose [type=zener orientation=down]
diode:ZC at (580, 120) #rose [type=zener orientation=left]
```

Les trois diodes Zener partagent un seul symbole et n’ont pas d’étiquette : chaque instance ne coûte donc qu’une référence, une rotation et son repère.

<!-- /schemd-section -->

<!-- schemd-section: id=standalone-csp; eyebrow=03 / CSP et autonome; title=Livrez un SVG nu sans feuille de style ni styles en ligne; example-title=Contrôle autonome d’ampèremètre et d’interrupteur -->

Depuis la version 1.7.0, trois options de rendu permettent à la sortie en mode `default` de fonctionner directement dans des environnements CSP stricts `style-src 'none'`, des clients de messagerie, des éditeurs CMS et des pipelines d’images statiques :

- **`standalone: true`** omet l’enveloppe `<figure class="schematic-frame">` et `<figcaption>` afin que la chaîne retournée commence par `<svg` et se termine par `</svg>`, avec un comptage exact des octets UTF-8 pour un titre unique.
- **`description`** (jusqu’à 2 048 unités de code UTF-16 avant échappement XML) remplace le texte par défaut `"N components and M connections."` dans `<desc>` et entre dans la signature JSON de `idPrefix` afin que des descriptions distinctes reçoivent des identifiants ARIA distincts.
- **`palette: 'light' | 'dark' | Readonly<Record<string, string>>`** (avec préréglages exportés via `SCHEMATIC_PALETTES`) résout les six jetons sémantiques (`amber`, `blue`, `cyan`, `emerald`, `purple`, `slate`), l’alias `rose` ainsi que les entrées facultatives `ink` et `surface` en attributs de présentation SVG `color="#..."` et en rectangle d’arrière-plan `<rect fill="...">` optionnel. Les étiquettes latérales émettent des attributs natifs `text-anchor="start"` / `text-anchor="end"` au lieu de `style=` en ligne, et les marquages internes (`gateLabel`) portent explicitement `fill="currentColor" stroke="none"` afin que les appareils de mesure, multiplexeurs et blocs numériques restent lisibles sans feuille de style hôte.

```ts
import { compileSchematic } from '@schemd/core';

const { svg } = compileSchematic(source, {
	title: 'Self-contained meter and switch check',
	standalone: true,
	palette: 'light',
	description: '24 V supply feeding an ammeter through a normally-closed push-button.'
});
// Starts with <svg ...>, contains zero <style> tags and zero inline style= attributes.
```

```schemd bounds="auto" title="Self-contained meter and switch check" standard="iec"
source:BAT "24 V" at (80, 140) #cyan [type=battery]
switch:SW1 "Reset" at (250, 140) #rose [type=pushbutton-nc]
meter:AM1 "I_{load}" at (430, 140) #cyan [type=ammeter]
resistor:RL1 "270 \Omega" at (610, 140) #amber

BAT.positive -> SW1.in #purple [ortho]
SW1.out -> AM1.in #rose [ortho]
AM1.out -> RL1.in #cyan [ortho]
RL1.out -> BAT.negative #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=without-svg; eyebrow=04 / API; title=Compiler sans produire de SVG -->

Utilisez `render: false` si un test nécessite le document après routage, les dimensions de la feuille ou la liste des connexions. Cet exemple vérifie les deux réseaux d’une branche en série. Vous pourrez dessiner le même document plus tard.

```ts
import { buildNetlist, compileSchematic, renderSchematic } from '@schemd/core';

const source = [
	'port:IN "IN" at (90, 120) #blue',
	'resistor:RS "220 ohm" at (300, 120) #amber',
	'port:OUT "OUT" at (510, 120) #emerald',
	'IN.out -> RS.in #blue [line]',
	'RS.out -> OUT.in #emerald [line]'
].join('\n');

const options = { title: 'Series branch', bounds: 'auto' } as const;
const result = compileSchematic(source, { ...options, render: false });
const { nets } = buildNetlist(result.document);
if (nets.length !== 2) throw new Error('Expected two nets');

const draw = () => renderSchematic(result.document, options);
```

`render` est une option booléenne du compilateur. L’analyse, le placement, le routage, la correspondance avec le code source et la validation des options de sortie restent actifs. Seule la production du SVG est omise. Le résultat vérifie `svg === ""` et `metrics.svgBytes === 0`. La limite de taille du SVG s’applique lors de la production du dessin. Transmettez le document à `renderSchematic` avec les seules options de dessin. Cette fonction refuse `render` même si sa valeur est `true`.

<!-- /schemd-section -->
