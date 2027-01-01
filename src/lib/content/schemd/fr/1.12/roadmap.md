<!-- schemd-doc: id=roadmap; label=Feuille de route; title=Ce que 1.12 apporte et ce qui reste ouvert; summary=Fonctionnalités prêtes pour la production, contrôles de validation, ordre de publication et frontières hors du compilateur.; category=Contribuer; order=110 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Roadmap illustrations sketch shape, not a complete circuit. -->

<!-- schemd-section: id=complete; eyebrow=01 / Version; title=1.12 · Symboles corrigés et cercles de transistor optionnels; example-title=Spécimen 1.12 multi-domaines -->

La version 1.12 corrige les symboles électriques, numériques, quantiques et UML, ajoute `enclosure=none` aux transistors (`TRANSISTOR_ENCLOSURES` et `TransistorEnclosure`), maintient les indices des étiquettes de référence à distance de leurs flèches et aligne les trajets de `snapshotSchematic` sur le mode d’étiquettes. Le contrat de version portable couvre `115` types et `21` vecteurs.

Avec la version 1.11, les fils se rejoignent au centre d’un [point de test](/docs/1.12/nets#test-points) depuis n’importe quel côté, et son texte se place au-dessus et à droite, comme pour une jonction. Une connexion écrite deux fois donne désormais le même dessin quel que soit l’ordre de ses lignes. Le langage et le contrat de version portable (`115` types, `21` vecteurs) restent ceux de 1.10.

La version 1.10 ajoute des [références de tension et de courant](/docs/1.12/references) orientées dans le compilateur, la grammaire, le formateur, les diagnostics, le décompilateur et le contrat de version portable (`115` types, `21` vecteurs). Un document sans référence se compile en des octets identiques à ceux de 1.9.0.

La version 1.9 ajoute les inductances fixes IEC 60617-04-03-01 (`inductor [standard=iec]` et `standard="iec"` au niveau de la feuille, avec `valuesByType` limitant `type=coupled|transformer` à `ieee`) ainsi que le type additif `transformer` à quatre bornes (`core=iron|air`, `dots=none|same|opposite`, enroulements isolés `primary-in`/`primary-out` et `secondary-in`/`secondary-out`) dans le compilateur, le schéma, la grammaire, le formateur, les diagnostics, le décompilateur et le contrat de version portable (`115` types, `19` vecteurs).

Avec core 1.8.0, vous pouvez vérifier les connexions et mesurer la feuille avant de décider de la dessiner.

La version 1.7 ajoute le tracé selon la norme IEC 60617 au niveau de la feuille et par composant (`standard="iec"` sur les résistances et portes logiques classiques, attributs de bloc indépendants de l’ordre, `SchematicDocument.standard` sérialisable et conservation des surcharges IEEE dans `@schemd/core/format`), des glyphes distincts pour `switch` (`spst-closed`, `pushbutton` amélioré à poussoir en T, `pushbutton-nc`), la sortie `<svg>` nue (`standalone`), le texte `<desc>` personnalisé (`description`) et le rendu `palette` compatible CSP avec attributs natifs `text-anchor` et remplissages explicites sur `gateLabel`. Elle corrige également les trajets orthogonaux auto-croisés (`#30`) par validation spatiale `Buckets`, supprime les clés de chaîne de la grille de croisements pour accélérer de 30 % l’analyse sous JavaScriptCore (`#31`), aligne les hauteurs des passifs et diodes pour chaque variante, corrige la classification `component-out-of-bounds` dans `@schemd/core/diagnostics` et corrige le décodage en une passe de l’apostrophe `&#39;` dans `@schemd/core/decompile`. Les paquets compagnons `@schemd/layout@0.1.1`, `@schemd/json@0.1.1` et `@schemd/mcp@0.1.1` sont publiés sur npm aux côtés de `1.7.0`.

La version 1.6 ajoute trois sous-chemins optionnels: `@schemd/core/grammar` (EBNF, GBNF, JSON IR Schema et le descripteur de langage à 96 commandes), `@schemd/core/diagnostics` (36 sous-codes structurés, indices, `checkLabelOverlaps` et `auditSchematic`) et `@schemd/core/format` (`formatSchematicDocument`, `materializePlacements` et `patchSchematicSource`), avec +0 octet minifié sur les bundles `Compiler`, `Package` et `Schema`, aucun surcoût sur le chemin de compilation, une correction linéaire de l’expression régulière d’en-tête `subcircuit` et 270/270 SVG de corpus identiques à l’octet près (`dist/` : 41 fichiers, 232 291 octets ; archive npm : 86 310 octets compressés / 246 297 octets décompressés / 44 fichiers sur 16 points d’entrée vérifiés). Le correctif 1.6.1 préserve chaque octet de 1.6.0 tout en éliminant les goulots quadratiques via l’indexation 2D `Buckets` et les tables d’extrémités (jusqu’à 37,5× plus rapide sur les cas extrêmes), en ajoutant un tracé direct en L à 1 coude dans le routeur, en réduisant toutes les mesures racine, schéma et sous-chemins (minifié, gzip-9 et brotli-11), en découplant `@schemd/core/netlist` du chunk de mise en page et en consolidant les chunks internes dans `_core.js` (`dist/` : 39 fichiers, 225 231 octets, −3,0 % ; archive npm : 84 726 octets compressés / 239 237 octets décompressés / 42 fichiers).

La version 1.5 ajoute le contrôle déclaratif de visibilité (`labels=both|value|id|none` sur le bloc ou le composant) et le placement latéral (`label-pos=auto|top|bottom|left|right`) sur tous les types non UML, étend les mathématiques intégrées de 23 à 96 commandes (les 49 lettres grecques, 35 symboles d’ingénierie et de physique supplémentaires, les enveloppes droites `\text`/`\mathrm`/`\rm`, les échappements d’espacement et 38 avances Arial compactées), et remplace les passes quadratiques et cubiques de routage mono-réseau, Dijkstra de boucles et détection de jonctions en T par des passes en O(E log E) (25,0× plus rapide sur un peigne à 512 dérivations, 9,1× sur une grille 16×16) tout en réduisant `dist/` de 209 354 à 202 278 octets (−3,4 %). Tout document omettant les nouvelles options d’étiquette compile aux mêmes octets qu’en 1.4.0. Le correctif 1.5.1 conserve chaque octet de 1.5.0 tout en accélérant la compilation à chaud de 1,15× à 1,57×, en ramenant `dist/` à 192 448 octets (32 fichiers) et en retirant `CHANGELOG.md` de l’archive npm pour réduire la taille décompressée de 309 870 à 205 303 octets (−33,7 %, 35 fichiers).

La version 1.4, publiée le 1er décembre 2026, permet à un document d’omettre les bornes du canevas (`bounds="auto"` ou `bounds` absent) ainsi que les coordonnées de ses composants, calculées de façon déterministe à partir des fils. La compilation et le routage ont accéléré de 2× à 5×, la sortie `dist/` a diminué de plus de 53 % et `@schemd/core/schema` de 75,5 %.

La version 1.3 a formalisé sous forme de données ce que chaque type de composant accepte. `@schemd/core/schema` décrit les options, types, plages et valeurs par défaut de chaque type, et `describeComponentPorts` liste les bornes d’un composant pour n’importe quelles options. Un test du compilateur vérifie le schéma face à l’analyseur pour chaque type et option afin d’empêcher toute dérive. La version 1.3.1 a corrigé le tracé des polarités des batteries et sources pour aligner chaque symbole sur ses bornes nommées.

La version 1.2 a rendu l’étiquette entre guillemets facultative. Une jonction, un point de test ou une porte dont le symbole suffit à l’identifier peut être déclaré sans étiquette et n’afficher que son repère. Chaque document 1.1 a compilé aux mêmes octets pour un coût de 35 octets sur le chemin de compilation. Cette demande venait du convertisseur CircuiTikZ en cours de développement dans [schemd/circuitikz](https://github.com/schemd/circuitikz), qui ne dispose pas d’étiquette lorsqu’un composant TeX n’en porte pas.

La version 1.1 a introduit [`fit=wires`](/docs/1.12/fit), qui aligne les rails d’une porte multi-qubits ou les broches d’un bloc sur les fils qui les rejoignent, ainsi que des alignements plaçant une [borne](/docs/1.12/placement#terminals) au niveau d’un autre composant. La recherche de mise en page avec composants ajustés a également révélé deux défauts corrigés dans la foulée : une connexion répétée entre extrémités de jonction faisait planter le compilateur, et la borne du rail inférieur d’une porte multi-pistes pointait vers le haut, forçant un fil à traverser les bornes supérieures.

La version 1.0 a reconstruit le cœur du compilateur derrière le même langage et la même API. Chaque réseau est routé une seule fois sur un treillis entier sous forme d’arbre, et les conflits sont résolus par négociation PathFinder. Les fils aboutissant à une jonction s’y rejoignent, et tout fil croisant son propre réseau reçoit un point de connexion. La géométrie utilise partout des milli-unités entières exactes et le texte est mesuré d’après les chasses d’Arial. Chaque borne d’un bloc numérique dispose de son propre emplacement, et `diagnoseSchematic` signale tous les problèmes d’un document d’un seul coup avec leurs colonnes.

Les versions antérieures restent intégrées au même compilateur : les sous-circuits et la syntaxe `trunk` de la 0.8, `snapshotSchematic` et `parseSchematicSvg` de la 0.6, le placement relatif de la 0.5 et la suppression des plafonds globaux de composants et connexions de la 0.4, tout comme la géométrie par quarts de tour, les primitives typées, la sémantique des réseaux, les contrôles de collision, l’inspection de netlist, les règles de conception structurelles, les descriptions accessibles, le fuzzing déterministe et les cartes source.

`^1.12.0` est la version à installer. Sur la branche 1.0, 1.0.1 contient le code de 1.0.0 sous un nouveau numéro car le tag a été posé avant la fusion des correctifs prévus ; 1.0.2 embarque ces correctifs.

```schemd bounds="980x420" title="Cross-domain 1.12 specimen" labels="value" standard="iec"
source:PU12 "V_\text{pulse}" at (90, 120) #cyan [type=voltage-pulse labels=both]
inductor:LX12 "10\,\mu\text{H}" at (280, 120) #amber [label-pos=top]
transformer:TX12 "1:1" at (470, 120) #rose [core=iron dots=same labels=both]
hadamard:HQ12 "\hbar" at (670, 120) #purple [label-pos=bottom]
component:BOX12 "fixture" at (860, 290) #blue [width=150 height=80]
voltage "v_1" across TX12.primary-in -> TX12.primary-out #rose
current "i_L" along LX12.in -> LX12.out #amber [side=bottom]
```

<!-- /schemd-section -->

<!-- schemd-section: id=verification; eyebrow=02 / Validation; title=Publier le cœur avant que le site ne le consomme; example-title=Signal de publication -->

La porte de publication exécute la vérification de types et maintient 100 % de couverture d’instructions, de branches, de fonctions et de lignes sur 1 456 tests répartis dans 44 suites. Elle lance un fuzzing de propriétés borné ainsi qu’une recherche par graine sur des mises en page aléatoires, garantissant le respect des règles qu’un dessinateur contrôle à l’œil. 257 mutants ciblés doivent tous être éliminés, un corpus de 271 documents doit correspondre à sa référence et dix vérifications Playwright Chromium doivent réussir. Six d’entre elles comparent un dessin à une référence visuelle identique au pixel près. Les quatre autres portent sur les noms accessibles ARIA, le rendu autonome sans feuille de style, les inductances et transformateurs IEC, et les références de tension et de courant. Des tests aux frontières du paquet installé sur les 16 points d’entrée publics, les budgets gzip et brotli-11 ainsi que des plafonds de latence et de montée en charge complètent cette validation. Un fuzzer de contrat altère de vrais documents comme un éditeur en plein milieu d’une frappe, puis vérifie que `compileSchematic` ne lève que `SchematicSyntaxError`, que `diagnoseSchematic` ne lève jamais d’exception et que les deux restent en accord.

Ces contrôles prouvent les propriétés qu’ils affirment. Ils ne prouvent pas qu’un circuit est électriquement sûr, correct temporellement, certifié conforme à une norme ni fabricable.

L’ordre de publication est fixe et automatisé. Un push de tag publie `@schemd/core` sur npm et découpe la release GitHub à partir de la section correspondante de `CHANGELOG.md`, afin que le texte ne soit rédigé qu’une seule fois. Le workflow refuse tout tag dont la version manque dans le journal des modifications avant toute publication npm. Une tâche planifiée sur le site web adopte ensuite la version : elle met à jour la dépendance et le fichier de verrouillage ensemble, régénère l’instantané depuis le packument npm, exécute toute la porte de validation web et ouvre une pull request. Rien ne fusionne automatiquement, car une version du compilateur peut modifier la géométrie rendue, ce que l’intégration continue ne peut juger seule.

Cet ordre compte, car un répertoire `dist/` lié localement ne prouve qu’une intégration locale. Il ne prouve jamais que l’archive publiée et sa table d’exports fonctionnent ; seule une installation depuis le registre le démontre, raison pour laquelle la tâche installe toujours au lieu de lier.

```schemd bounds="700x300" title="Release signal"
logic:HI12 "1" at (100, 120) #emerald [type=high]
testpoint:TAG12 "tag v1.12.0" at (340, 120) #cyan
load:BZ12 "buzzer" at (590, 120) #emerald [type=buzzer]

HI12.out -> TAG12.node #purple [digital line]
TAG12.node -> BZ12.in #emerald [digital line]
```

Certaines limites demeurent volontaires. La rotation se limite aux quarts de tour. Le texte est mesuré pour une seule pile de polices sans moteur typographique et placé sans tenir compte de ses voisins. Plusieurs fils fléchés convergeant sur une même broche peuvent l’aborder par quatre côtés, et deux fils d’un même réseau peuvent parfois partager un tronçon. Un composant ajusté est placé avant d’être ajusté. Les sous-circuits s’aplatissent dans un modèle unique et ne deviennent jamais des sous-feuilles. Les règles de conception sont structurelles, sans SPICE, analyse temporelle ni vérification formelle. Le routage est déterministe et négocié, mais borné et non optimal au sens mathématique, et toute conversion implicite entre scalaire et bus est rejetée plutôt que devinée. Consultez les pages [limites](/docs/1.12/overview#limitations) et [budgets de ressources](/docs/1.12/limits) avant d’exposer du code non fiable en charge serveur.

<!-- /schemd-section -->
