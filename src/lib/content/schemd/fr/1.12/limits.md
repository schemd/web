<!-- schemd-doc: id=limits; label=Budgets de ressources; title=Compilez un source que vous n’avez pas écrit; summary=Fixez un budget par compilation afin qu’un document trop grand soit rejeté dès la déclaration qui dépasse la limite, avant tout routage.; category=Exploiter en sécurité; order=95 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples demonstrate budgets, not connectivity. -->

Un document peut déclarer autant de composants et de connexions qu’il peut en placer. La version 0.4 a supprimé les plafonds de 512 composants et 2 048 connexions : le compilateur est linéaire dans les deux dimensions, et soixante-quatre mille composants compilent en environ une seconde.

Cette valeur par défaut convient au code maîtrisé par l’hôte, mais pas aux entrées externes comme un bloc Markdown dans un commentaire ou un champ de CMS. Ces sources doivent être compilées avec un budget.

<!-- schemd-section: id=budget; eyebrow=01 / Budgets; title=Rejetez un document excessif avant son routage; example-title=Un petit schéma dans un budget serré -->

```ts
compileSchematic(source, {
	...fence,
	limits: { components: 400, connections: 1_500, sourceCharacters: 64_000 }
});
// SchematicSyntaxError: Line 401: Schematic exceeds the 400 component limit.
```

Le rejet intervient dès l’analyse, à la déclaration exacte qui franchit le plafond. Aucune géométrie n’a encore été vérifiée, aucun fil routé ni aucun balisage généré. C’est tout l’intérêt d’un budget : rendre le refus peu coûteux.

```schemd bounds="720x300" title="A short figure inside a tight budget"
port:KEY "key" at (80, 150) #emerald
resistor:RS "22 k\Omega" at (300, 150) #amber
port:GPIO "GPIO 7" at (620, 150) #emerald

KEY.out -> RS.in #purple [ortho]
RS.out -> GPIO.in #emerald [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=fields; eyebrow=02 / Champs; title=Chaque champ est facultatif; example-title=Un couloir soumis à un budget -->

Chaque champ est facultatif et conserve sa valeur par défaut s’il est omis ; ne rien passer compile donc exactement comme avant l’introduction de l’option. `sourceCharacters` borne aussi l’expansion des [sous-circuits](/docs/1.12/subcircuits) : une instance abrège les déclarations qu’elle représente, et des instances imbriquées pourraient sinon transformer un court document en source non bornée. `Infinity` indique explicitement l’absence de limite et constitue la valeur par défaut des deux compteurs.

| Champ              | Par défaut  | Borne                                                         |
| ------------------ | ----------- | ------------------------------------------------------------- |
| `components`       | illimité    | déclarations de composants                                    |
| `connections`      | illimité    | connexions orientées                                          |
| `sourceCharacters` | 16 777 216  | caractères UTF-16 lus et expansion des sous-circuits          |
| `wireCrossings`    | 32 768      | intersections orthogonales avant abandon du routage           |
| `svgOutputBytes`   | 268 435 456 | octets UTF-8 du balisage généré                               |
| `placementDepth`   | 64          | plus longue chaîne de placements relatifs                     |
| `routingAttempts`  | 12          | tours de négociation avant qu’un conflit ne devienne bloquant |
| `maxAnnotations`   | 512         | références, après l’expansion des sous-circuits               |

`routingAttempts` est le seul budget dont le coût pèse sur les documents en échec. Un diagramme dont les réseaux se routent dès la première passe ne négocie jamais et ne paie rien. Un diagramme impossible à router paie chaque tour avant l’émission du diagnostic. Pour du code externe, gardez-le bas ou fixez-le à `1` pour interdire tout contact et toute négociation.

Les autres valeurs par défaut bornent l’allocation plutôt que la taille du schéma. Elles se situent très au-delà de tout dessin lisible et servent de garde-fou contre les entrées incontrôlées ; tout hôte souhaitant une politique précise doit définir ses propres valeurs.

```schemd bounds="800x370" title="A corridor with a budget"
port:PIN2 "P" at (70, 110) #emerald
capacitor:CK "C" at (330, 110) #cyan [orientation=down]
component:PACK "pack" at (330, 260) #slate [width=170 height=70]
port:POUT "Q" at (700, 110) #emerald

PIN2.out -> CK.in #purple [ortho]
CK.out -> POUT.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=contract; eyebrow=03 / Contrat; title=Ce que le compilateur garantit sur un budget; example-title=Alimentation et mesure sur une même feuille -->

Un budget est résolu une seule fois par compilation et transmis à la fois à l’analyseur et au moteur de rendu. Un accesseur ne peut donc pas donner une valeur large à une passe et stricte à l’autre.

Un budget n’est pas ramené aux valeurs par défaut. Un hôte qui relève `svgOutputBytes` assume cette allocation et le compilateur respecte ce choix.

Un champ mal orthographié déclenche une erreur : `limits: { component: 4 }` lève `Unknown compiler limit component.` Une limite qu’un hôte croit avoir posée sans effet est pire que l’absence de limite.

`SCHEMATIC_LIMITS` expose les valeurs par défaut. Ses deux compteurs illimités valent `Infinity`, que `JSON.stringify` sérialise en `null` : une API qui les expose nécessite donc une fonction de remplacement.

```schemd bounds="780x380" title="Power and sense on one sheet"
port:IN3 "input" at (90, 180) #cyan
port:OUT3 "output" at (670, 180) #emerald
port:PB3 "probe'" at (390, 300) #rose [orientation=up]
port:PT3 "monitor" at (390, 80) #rose [orientation=down]

IN3.out -> OUT3.in #purple [ortho net=POWER]
PT3.out -> PB3.out #rose [ortho net=SENSE]
```

<!-- /schemd-section -->

<!-- schemd-section: id=timeout; eyebrow=04 / Temps; title=Un budget n’est pas un délai d’expiration; example-title=Peu de lignes, vrai travail de routage -->

Chaque champ ci-dessus borne une taille, jamais le temps. Un petit document peut rester coûteux à router : chaque réseau effectue une recherche sur treillis dont le coût provient de la congestion lorsque plusieurs réseaux se disputent les mêmes canaux, indépendamment du nombre de déclarations.

Associez donc toujours un budget à une échéance imposée à l’extérieur du worker de compilation. Exécutez le compilateur synchrone dans un worker que l’hôte peut terminer à l’expiration du délai : un `AbortSignal` ou un `Promise.race` sur le même fil ne peuvent pas l’interrompre. Une file limite le temps d’attente, mais le calcul actif exige un worker résiliable. `wireCrossings` borne la passe de croisements en particulier : c’est la limite la plus proche d’un plafond de travail offerte par le compilateur, sans remplacer un délai maximal.

```schemd bounds="740x330" title="Few lines, real routing work"
port:MI "M_1" at (80, 120) #emerald
port:MO "M_0'" at (640, 260) #cyan
port:NI "N" at (80, 260) #amber
port:NO "N'" at (640, 120) #amber

MI.out -> MO.in #purple [ortho]
NI.out -> NO.in #amber [ortho]
```

<!-- /schemd-section -->
