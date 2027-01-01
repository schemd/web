<!-- schemd-doc: id=overview; label=Démarrage rapide; title=Débuter avec schemd 1.12.0; summary=Compilez des schémas d’ingénierie multi-domaines en SVG routé, déterministe et accessible, avec références de tension et de courant, symboles IEC 60617, rendu différé et sortie compatible CSP.; category=Prise en main; order=10 -->

Symboles électriques, numériques, quantiques et UML corrigés, cercles de transistor optionnels avec `enclosure=none`, et indices d’étiquettes de référence dégagés de leurs flèches. [Voir les nouveautés de 1.12.0](/docs/1.12/overview#symbols-1-12).

<!-- schemd-section: id=first-file; draws=js; title=Exécutez d’abord un fichier; example-title=Diviseur de tension -->

Installez le compilateur, enregistrez ceci sous `draw.mjs` et exécutez-le avec Node.js 24 ou une version ultérieure. Il écrit `divider.svg`, qui s’ouvre dans tout navigateur.

```sh
npm i @schemd/core
```

```js
// draw.mjs
import { writeFileSync } from 'node:fs';
import { compileSchematic } from '@schemd/core';

const source = `source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "4.7 kΩ" at (250, 80) #amber
resistor:R2 "1 kΩ" at (410, 160) #cyan [orientation=down label-pos=right]
ground:G1 at (250, 300) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> R2.in #cyan [ortho net=vout]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]`;

const { svg } = compileSchematic(source, {
	title: 'Voltage divider',
	bounds: 'auto',
	standalone: true,
	palette: 'light'
});
writeFileSync('divider.svg', svg);
```

```sh
node draw.mjs
```

Chaque ligne déclare un composant ou un fil. Modifiez `4.7 kΩ`, relancez le fichier et le dessin suit. Si une ligne ne peut pas être dessinée, l’erreur indique cette ligne et aucun fichier n’est écrit.

<!-- /schemd-section -->

<!-- schemd-section: id=install; eyebrow=01 / Installation; title=Compilez sur le serveur; example-title=Préamplificateur de microphone; example-summary=Un condensateur de liaison, une résistance de polarisation et un amplificateur non inverseur au gain d’environ 46. -->

Le compilateur s’installe depuis npm et reçoit une chaîne de texte. Sans DOM ni fichier de police, il s’exécute aussi bien lors d’un build que dans un gestionnaire de requête, un worker navigateur ou un test.

```ts
import { compileSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="1000x640" title="Microphone preamplifier"')!;
const { svg, document, metrics, sourceMap, routing } = compileSchematic(source, fence);
```

Une seule passe renvoie plusieurs résultats : `svg` contient le dessin, `document` le modèle validé, `metrics` le coût de compilation, `sourceMap` la ligne source de chaque composant et fil, et `routing` le travail effectué par le routeur. Le modèle n’est jamais reconstruit en réanalysant le SVG.

Cette figure montre un préamplificateur de microphone. Un condensateur bloque la composante continue du microphone, une résistance de 100 kΩ fixe l’entrée de l’amplificateur à la masse, et l’amplificateur élève le signal au niveau ligne. Le circuit étant déclaré par sa topologie, on peut en raisonner directement : un étage non inverseur possède un gain de

$$
A_v = 1 + \frac{R_F}{R_G}
$$

soit environ 46 (33 dB) avec $R_F = 100\,\text{k}\Omega$ et $R_G = 2.2\,\text{k}\Omega$, adapté à un microphone dynamique délivrant quelques millivolts.

```schemd bounds="1000x640" title="Microphone preamplifier"
source:MIC "mic" at (90, 250) #emerald [type=voltage-ac orientation=up]
capacitor:CIN "4.7 \mu F" at (240, 110) #cyan
junction:NB at (380, 110) #cyan
resistor:RB "100 k\Omega" at (380, 280) #amber [orientation=down]
amplifier:PRE "preamp" at (560, 130) #purple [type=opamp]
resistor:RF "100 k\Omega" at (560, 320) #amber
junction:NF at (440, 320) #purple
resistor:RG "2.2 k\Omega" at (440, 440) #amber [orientation=down]
port:OUT "line out" at (900, 130) #emerald
ground:AG at (240, 560) #slate

MIC.positive -> CIN.in #blue [ortho]
CIN.out -> NB.node #purple [ortho]
NB.node -> PRE.positive #purple [ortho]
NB.node -> RB.in #purple [ortho]
PRE.out -> RF.out #purple [ortho]
RF.in -> NF.node #amber [ortho]
NF.node -> PRE.negative #purple [ortho]
NF.node -> RG.in #purple [ortho]
PRE.out -> OUT.in #emerald [ortho marker-end=arrow]
RB.out -> AG.in #slate [ortho]
RG.out -> AG.in #slate [ortho]
MIC.negative -> AG.in #slate [ortho]
```

Les deux jonctions `NB` et `NF` ne portent aucune étiquette et n’affichent donc que leur nom. Chaque fil aboutissant sur elles entre droit dans le point, car un composant jonction désigne précisément l’endroit où l’auteur choisit de les réunir.

<!-- /schemd-section -->

<!-- schemd-section: id=migrate; release=true; eyebrow=02 / Migration; title=Passez au schéma 1.3; example-title=Échelle RC à deux pôles; example-summary=Deux cellules RC en série ; les jonctions et la masse ne portent pas d’étiquette. -->

La version 1.3.0 n’a ajouté aucune syntaxe ni modifié aucun dessin (le correctif 1.3.1 corrige les symboles de polarité des sources). Tous les documents 1.2 ont compilé à l’octet près : les 270 documents du corpus étaient identiques à 1.2.0 et le chemin de compilation a gardé sa taille.

La nouveauté 1.3 est une description du langage dédiée aux outils. `@schemd/core/schema` répertorie chaque type de composant et ses options (type, valeurs ou plage et défaut) :

```ts
import { SCHEMATIC_COMPONENT_SCHEMAS, describeComponentPorts } from '@schemd/core/schema';

SCHEMATIC_COMPONENT_SCHEMAS.mux.options.find((option) => option.name === 'inputs');
// { name: 'inputs', type: 'integer', min: 1, max: 32, default: 2, defaultsByType: { demux: 1 } }

describeComponentPorts('mux', { type: 'demux' });
// ['in1', 'out1', 'out2', 'select', 'enable']
```

Un éditeur peut ainsi lister ce qu’un type accepte sans recopier de tableau à la main ni risquer de dérive, un test vérifiant le schéma face à l’analyseur. Les bornes dépendant des options, `describeComponentPorts` interroge l’analyseur lui-même. Ce schéma vivant sur un point d’entrée séparé, un hôte qui se contente de compiler ne le charge jamais. Voir la [référence des composants](/docs/1.12/component-reference#schema).

En venant de 1.1, les [notes 1.2](/docs/1.2/overview#migrate) s’appliquent toujours : un composant peut être déclaré sans étiquette et n’afficher que son repère.

```schemd bounds="980x480" title="Two-pole RC ladder"
port:VIN "V_{in}" at (90, 120) #emerald
resistor:R1 "1 k\Omega" at (250, 120) #amber
junction:N1 at (400, 120) #cyan
capacitor:C1 "33 nF" at (400, 260) #cyan [orientation=down]
resistor:R2 "10 k\Omega" at (560, 120) #amber
junction:N2 at (710, 120) #cyan
capacitor:C2 "10 nF" at (710, 260) #cyan [orientation=down]
port:VOUT "V_{out}" at (880, 120) #emerald
ground:G1 at (560, 400) #slate

VIN.out -> R1.in #purple [ortho]
R1.out -> N1.node #purple [ortho]
N1.node -> C1.in #cyan [ortho]
N1.node -> R2.in #cyan [ortho]
R2.out -> N2.node #purple [ortho]
N2.node -> C2.in #cyan [ortho]
N2.node -> VOUT.in #emerald [ortho marker-end=arrow]
C1.out -> G1.in #slate [ortho]
C2.out -> G1.in #slate [ortho]
```

Les deux jonctions et la masse sont déclarées sans étiquette : seules les valeurs importantes (les deux résistances et les deux condensateurs) apparaissent sur la feuille.

<!-- /schemd-section -->

<!-- schemd-section: id=draft-and-auto; release=true; title=1.4 : feuilles mesurées et placement d’ébauche; example-title=Filtre passe-bas RC ébauché; example-summary=Ni bornes de canevas ni coordonnées ne sont écrites ; le compilateur ébauche chaque composant depuis ses fils et mesure la feuille autour. -->

La version 1.4.0 supprime deux sources de verbiage. D’abord le canevas : lorsque `bounds` est omis d’un bloc (`schemd title="..."`) ou vaut `bounds="auto"`, les fils se routent sur un canevas ouvert et `compileSchematic` renvoie `sheet: { x, y, width, height }`, mesuré avec une marge de 24 unités autour de chaque composant, étiquette, piste et étiquette de fil.

Ensuite la position de chaque composant : une déclaration peut omettre `at (x, y)` (par exemple `resistor:R1 "10 k\Omega" #amber`), et une passe déterministe en largeur place alors ces composants à partir de leurs fils dans l’ordre source, sans déplacer ceux déjà positionnés. Chaque coordonnée dérivée figure dans `placements`.

```schemd title="Drafted RC low-pass filter"
source:VS "5 V" #purple [type=voltage-dc]
resistor:RS "10 k\Omega" #amber
capacitor:CS "330 nF" #cyan [orientation=down]
ground:GS #blue

VS.positive -> RS.in #purple [ortho]
RS.out -> CS.in #purple [ortho]
CS.out -> GS.in #slate [ortho]
VS.negative -> GS.in #slate [ortho]
```

Un document qui précise explicitement `bounds` et ses coordonnées compile aux mêmes octets qu’en 1.3.1. Les mesures de vitesse et de taille figurent sur la page [Performance](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=labels-and-math; release=true; title=1.5 : étiquettes déclaratives et mathématiques enrichies; example-title=Référence divisée à étiquettes sélectives; example-summary=labels="value" au niveau du bloc masque les repères par défaut ; chaque composant peut surcharger sa visibilité et sa position latérale avec les nouvelles commandes mathématiques. -->

La version 1.5.0 permet de choisir quels textes affiche chaque composant non UML et où ils se placent. Définir `labels="value"` sur un bloc `schemd` (ou `labels: 'value'` dans les options) s’applique à toute la feuille parmi `both`, `value`, `id` et `none`. Chaque composant non UML peut surcharger ce choix avec `[labels=...]` et déplacer son texte avec `[label-pos=auto|top|bottom|left|right]`. Les types UML rejettent les deux options, et `@schemd/core/schema` les liste sur chaque schéma non UML. Les étiquettes masquées évitent toute mesure, ne réservent aucun obstacle de routage, resserrent `bounds="auto"` et n’émettent aucun `<text>`.

Les étiquettes mathématiques intégrées passent aussi de 23 à 96 commandes sans moteur TeX : les 49 commandes grecques, 35 symboles d’ingénierie, de physique et de quantique supplémentaires, les enveloppes droites (`\text{...}`, `\mathrm{...}`, `\rm{...}`) en ligne ou après `_` et `^`, et les espacements (`\,`, `\;`, `\:`, `\ `). Voir la page [Étiquettes mathématiques](/docs/1.12/math-labels).

```schemd title="Divided reference with selective labels" labels="value"
source:VIN "V_\text{in}" at (90, 190) #purple [type=voltage-dc label-pos=left]
resistor:R1 "15\,\text{k}\ohm" at (290, 120) #amber [labels=both]
junction:MID at (480, 120) #cyan [labels=none]
resistor:R2 "12\,\text{k}\ohm" at (480, 260) #amber [orientation=down label-pos=right]
port:VOUT "V_{\mathrm{out}}" at (680, 120) #emerald [label-pos=right]
ground:GND "0\,V" at (290, 380) #blue [labels=none]

VIN.positive -> R1.in #purple [ortho]
R1.out -> MID.node #amber [ortho]
MID.node -> R2.in #purple [ortho]
MID.node -> VOUT.in #emerald [ortho marker-end=arrow]
R2.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Ici `R1` réactive `labels=both`, la jonction et la masse masquent tout texte via `labels=none`, `R2` place sa valeur à droite, et `V_\text{in}` et `V_{\mathrm{out}}` mettent en forme des indices droits avec espace fine et `\ohm`.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-5-1; release=true; title=1.5.1 : routage plus rapide et paquet npm réduit d’un tiers -->

La version **1.5.1** est un correctif pur de performance, de sortie de build et d’empaquetage par rapport à 1.5.0. Grammaire, API publiques, octets SVG émis, rapports de routage, cartes source et schémas restent inchangés.

- **Routage et mise en page accélérés :** la compilation à chaud gagne de 1,15× à 1,57× face à 1.5.0 (par exemple une grille de 10 000 composants descend de 115,12 ms à 73,38 ms et le routage dense 16×16 de 2,23 ms à 1,64 ms) grâce à une grille `Uint16Array` compacte, un chemin rapide mono-fil dans `routeUnit`, l’initialisation paresseuse des axes, des tampons spatiaux réutilisés, des compartiments d’obstacles fusionnés, un filtrage vertical dans `sweep` et des caches de rendu.
- **Répertoire `dist/` allégé :** les schémas et codes de règles dérivés du registre ainsi que des annotations de retour plus strictes suppriment 5 fichiers `.d.ts` internes de plus, ramenant `dist/` de 202 278 à 192 448 octets (37 à 32 fichiers, −4,9 %).
- **Installation npm réduite d’un tiers :** `CHANGELOG.md` (94 795 octets) reste à la racine du dépôt pour GitHub Releases et ce site sans être inclus dans l’archive npm, faisant passer la taille décompressée de 309 870 à 205 303 octets (−33,7 %) et compressée de 109,9 kB à 73 691 octets (−33,0 %).

Toutes les mesures détaillées figurent sur la page [Performance](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=machine-subpaths; release=true; title=1.6 : grammaire optionnelle, diagnostics structurés et formatage canonique; example-title=Étage passe-bas Sallen-Key audité; example-summary=Un filtre actif ébauché en alimentation simple dont les positions d’étiquettes et le formatage canonique s’auditent sans ajouter un octet au bundle de compilation. -->

La version **1.6.0** maintient les bundles compilateur, paquet et schéma racine à **+0 B** minifiés (avec une correction linéaire d’expression régulière d’en-tête `subcircuit` dans `src/parser.ts` conservant tous les SVG de corpus identiques à l’octet près) et exporte trois sous-chemins autonomes pour l’outillage et l’automatisation :

- **`@schemd/core/grammar`** (`3,725 B` gzip / `3,235 B` brotli-11) exporte `SCHEMATIC_LANGUAGE_DESCRIPTOR`, `SCHEMATIC_MATH_COMMANDS` (les 96 symboles vérifiés face à `parseMathLabel`), les schémas de bloc/placement/connexion, `buildSchemdEbnf()`, `buildSchemdGbnf()` (décodage contraint) et `buildSchemdJsonSchema()` (JSON IR Draft 2020-12). Consultables en direct sur [`/grammar`](/grammar).
- **`@schemd/core/diagnostics`** (`4,145 B` gzip / `3,656 B` brotli-11) exporte `SCHEMATIC_DIAGNOSTIC_SUBCODES` (36 sous-codes typés), `classifyDiagnostic()`, `diagnoseSchematicStructured()`, `checkLabelOverlaps()` (`label-label`, `label-component` et `label-wire` avec `suggestedLabelPos`) et `auditSchematic()`.
- **`@schemd/core/format`** (`2,934 B` gzip / `2,640 B` brotli-11) exporte `formatSchematicDocument()`, `formatComponentDeclaration()`, `formatConnectionDeclaration()`, `materializePlacements()` (fige les positions d’ébauche ou relatives en `at (x, y)`) et `patchSchematicSource()` (éditions sémantiques ciblées sans manipulation regex).

```schemd title="Audited Sallen-Key low-pass stage" labels="value"
port:VIN "V_\text{in}" at (80, 160) #cyan [label-pos=left]
resistor:R1 "10\,\text{k}\ohm" at (240, 160) #amber [labels=both]
junction:JA at (380, 160) #cyan [labels=none]
resistor:R2 "10\,\text{k}\ohm" at (520, 160) #amber [labels=both]
junction:JB at (660, 160) #cyan [labels=none]
capacitor:C2 "10\,\text{nF}" at (660, 310) #cyan [orientation=down label-pos=right]
amplifier:U1 "unity" at (820, 180) #purple [type=opamp labels=id]
capacitor:C1 "22\,\text{nF}" at (520, 60) #teal [label-pos=top]
port:VOUT "V_\text{out}" at (990, 180) #emerald [label-pos=right]
ground:GND at (660, 440) #blue [labels=none]

VIN.out -> R1.in #rose [ortho]
R1.out -> JA.node #rose [ortho]
JA.node -> R2.in #cyan [ortho]
R2.out -> JB.node #rose [ortho]
JB.node -> U1.positive #cyan [ortho]
JB.node -> C2.in #cyan [ortho]
C2.out -> GND.in #slate [ortho]
JA.node -> C1.in #teal [ortho]
U1.out -> C1.out #teal [ortho]
U1.out -> U1.negative #purple [ortho]
U1.out -> VOUT.in #emerald [ortho marker-end=arrow]
```

Consultez [Interfaces machine](/docs/1.12/machine-interfaces) pour l’API complète, les points d’accès HTTP (`/api/grammar`, `/api/verify`, `/api/format`) et les documents d’agents (`/llms.txt`, `/llms-full.txt`, `/SKILL.md`).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-6-1; release=true; title=1.6.1 : indexation spatiale, routage direct en L et bundles réduits -->

La version **1.6.1** est un correctif pur de performance, de déduplication du registre et de consolidation des chunks par rapport à 1.6.0. Grammaire, API, octets SVG émis, rapports de routage, cartes source et schémas restent inchangés (`270/270` documents de corpus et `380/380` empreintes étendues identiques à l’octet près).

- **Élimination des passes quadratiques :** l’indexation 2D `Buckets` remplace les contrôles de cordes `O(F²)` et `sweep()` dans `src/layout.ts`, les balayages linéaires dans `src/draft.ts` et les comparaisons par paires dans `checkLabelOverlaps`, tandis que `fitComponents` pré-indexe les connexions par extrémité et que `auditSchematic` n’analyse le source qu’une seule fois (`bezier200` 37,5×, `labelOverlaps1000` 33,4×, `line1000` 17,2×, `fit100` 4,06×, `draft300` 2,98×, `audit-dense16` 2,24×).
- **Routage orthogonal accéléré :** `src/route.ts` ajoute un tracé direct en L à 1 coude (`end === 3 - dir`) unifié avec le tracé droit via `shoot()` et un avancement incrémental sur grille (`dense-16x16-routing` 1,32×, `simple-rc` 1,22×, `maximum-512-components` 1,15× dans `benchmark.mjs` ; à chaud `bus12` 1,57×, `bus32` 1,32×, `grid10k` 1,25×).
- **Bundles, sous-chemins et archive allégés :** chaque métrique racine, schéma et sous-chemin optionnel baisse sous 1.6.0 en minifié, gzip-9 et brotli-11 (`grammar` −21,3 %, `format` −14,9 %, `diagnostics` −9,1 %, `schema` −5,2 % minifié), `@schemd/core/netlist` n’importe plus le chunk de mise en page, et la consolidation Rolldown regroupe les modules internes dans `_core.js` (`dist/` : `225,231 B` / 39 fichiers, −3,0 % ; archive npm : `84,726 B` compressés / `239,237 B` décompressés / 42 fichiers).

Les chiffres détaillés figurent sur la page [Performance](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=iec-and-csp; release=true; title=1.7 : normes IEC 60617, glyphes d’interrupteurs et SVG autonome compatible CSP; example-title=Verrouillage IEC avec bouton-poussoir et interrupteur fermé; example-summary=Un schéma complet IEC 60617 combinant résistances rectangulaires, bouton-poussoir normalement fermé, interrupteur SPST fermé et surcharge IEEE. -->

La version **1.7.0** intègre les conventions de dessin internationales et les exports autonomes compatibles CSP strict directement dans le compilateur sans aucune dépendance d’exécution :

- **Normes de dessin au niveau feuille et composant (`standard="ieee|iec"`) :** indiquez `standard="iec"` sur le bloc Markdown (les attributs sont acceptés dans n’importe quel ordre et les doublons rejetés) ou passez `{ standard: 'iec' }` à `compileSchematic` / `parseSchematic`. Chaque `resistor` s’affiche en corps rectangulaire IEC 52×20 sur ses six variantes (`fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`) et chaque porte logique classique passe en notation IEC 60617, tout en préservant les surcharges explicites `standard=ieee` à travers `@schemd/core/format` et `structuredClone`.
- **Glyphes distincts d’interrupteurs et poussoirs :** `switch` ajoute `type=spst-closed` (levier fermé contre butée de contact) et `type=pushbutton-nc` (poussoir horizontal normalement fermé sous les contacts), et dote `type=pushbutton` d’un poussoir en T normalement ouvert distinct au-dessus des contacts sans déplacer aucune coordonnée de borne.
- **`<svg>` nu autonome, `<desc>` personnalisé et `palette` compatible CSP :** passez `standalone: true` pour omettre `<figure>`/`<figcaption>`, `description` (jusqu’à 2 048 unités de code UTF-16 avant échappement XML) pour remplacer `<desc>`, et `palette: 'light' | 'dark' | Record<string, string>` (`SCHEMATIC_PALETTES`) pour émettre des attributs de présentation `color="#..."` et `text-anchor` natifs sans aucune balise `<style>` ni attribut `style=` en ligne sous `style-src 'none'`.
- **Fiabilité et vitesse :** corrige les trajets orthogonaux auto-croisés (`#30`) par validation spatiale `Buckets` pour les longs fils en serpentin, supprime les clés textuelles par croisement pour accélérer de 30 % la grille de croisements sous JavaScriptCore (`bun`, `#31`), aligne les hauteurs verticales des passifs et diodes, corrige la classification `component-out-of-bounds` dans `@schemd/core/diagnostics` et le décodage en une passe de `&#39;` dans `@schemd/core/decompile`.

```schemd bounds="auto" title="IEC interlock with push-button and closed switch" standard="iec"
source:VS "24 V" at (80, 170) #cyan [type=voltage-dc]
switch:ESTOP "Halt" at (240, 100) #rose [type=pushbutton-nc]
switch:RUN "Start" at (420, 100) #emerald [type=pushbutton]
switch:LOCK "Door" at (600, 100) #amber [type=spst-closed]
resistor:RL "4.7 k\Omega" at (780, 100) #amber
resistor:RIEEE "10 k\Omega" at (780, 260) #cyan [standard=ieee]
ground:GND at (780, 390) #slate [label-pos=bottom]

VS.positive -> ESTOP.in #purple [ortho]
ESTOP.out -> RUN.in #emerald [ortho]
RUN.out -> LOCK.in #emerald [ortho]
LOCK.out -> RL.in #amber [ortho]
RL.out -> RIEEE.in #amber [ortho]
RIEEE.out -> GND.in #cyan [ortho]
VS.negative -> GND.in #slate [ortho]
```

Consultez [Modes de sortie](/docs/1.12/output-modes#standalone-csp) pour `standalone`, `palette` et `description`, ou découvrez toute la suite multi-paquets (`@schemd/layout`, `@schemd/json`, `@schemd/mcp`, `@schemd/circuitikz`) dans [Paquets](/packages).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-7-1; release=true; title=1.7.1 : routage A* allégé et bundle compilateur réduit -->

La version **1.7.1** est un correctif dédié aux performances et à la taille du bundle sur la base de 1.7.0. La grammaire, les API publiques, les octets SVG produits et les déclarations TypeScript sont inchangés (`270/270` documents du corpus et `30 000/30 000` schémas de routage aléatoires sont identiques à l’octet près à 1.7.0), ce qui lui permet de partager la documentation 1.7.

- **Routeur A\* allégé :** La descente de Floyd avec comparaisons paresseuses sur `f` réduit les comparaisons dans la file de priorité, le contournement `hotSt` étendu évite les allers-retours en file lorsqu’un successeur est déjà prioritaire, et une relance de recherche redondante est supprimée.
- **Meilleur tree-shaking et bundle compilateur réduit :** Les annotations `/* @__PURE__ */` sur `COMPONENT_KINDS`, `QUANTUM_GATE_KINDS` et `SCHEMATIC_LIMITS` permettent aux applications n’important que `compileSchematic` d’omettre les registres inutilisés. Par rapport à 1.7.0, le bundle compilateur diminue de 534 octets minifiés (`126 695 B`), 147 octets gzip (`48 963 B`, soit 189 B sous le budget) et 79 octets brotli-11 (`42 888 B`).
- **Moteur de rendu et analyseur plus directs :** Le moteur de rendu ignore la collecte des marqueurs sur les schémas sans fil et l’analyseur évite une seconde consultation de table lors de la lecture des options de composants.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-1; release=true; title=1.8.1 : contrat de version portable, parité grammaticale et paquet allégé -->

Pour vérifier la compatibilité d’une autre implémentation avec **1.8.1**, téléchargez [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json) et sa [somme de contrôle SHA-256](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json.sha256). Le contrat couvre 114 types de composants, 277 exemples de bornes (dont 220 avec des alias) et 14 cas de test portant sur la connectivité et les huit catégories de diagnostic.

- En Markdown, `SCHEMATIC_FENCE_SCHEMA` indique désormais la limite de 512 caractères que l’analyseur applique à `title`.
- En JSON IR, `buildSchemdJsonSchema()` limite toujours `title` à 256 caractères.

La taille du paquet npm décompressé passe de 248 177 à 240 524 octets. Les 16 points d’entrée publics restent disponibles.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-2; release=true; title=1.8.2 : analyse, requêtes spatiales et vérifications de mise en page plus rapides -->

La version **1.8.2** est un correctif de performance par rapport à 1.8.1. La sortie SVG, les diagnostics, les 16 points d’entrée publics et les budgets de taille restent inchangés.

- **Balayage de lignes à la demande dans `src/parser.ts` :** Évite `split('\n')` lorsque `subcircuit` n’apparaît pas et n’alloue `SourceLine` que sur les chemins nécessitant des positions, des connexions ou des placements relatifs.
- **Chemin rapide monocellule dans `src/route.ts` :** `Buckets.query` ignore le marquage d’époque, la déduplication et le tri pour les requêtes tenant dans une seule cellule.
- **Gains ciblés en mise en page et table de correspondance :** `insideBox` accélère les `junction` avec `labels='none'`, les obstacles de broches non câblées évitent `inflate(spanOf(...))` et `compileSchematic` évite la validation redondante via `buildSourceMap`.

Sur `darwin-arm64` (Node `v26.13.1`, médianes A/B entrelacées face à `1.8.1` avec SVG identiques à l’octet près), `vertical-stack-8000` passe de 9,943 ms à 8,260 ms (16,9 % plus rapide), `maximum-512` de 0,700 ms à 0,636 ms (9,1 % plus rapide), `dense-16x16` de 1,783 ms à 1,694 ms (5,0 % plus rapide) et `serpentine` de 2,116 ms à 2,094 ms (1,1 % plus rapide). Les mesures détaillées figurent sur la page [Performance](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=inductors-and-transformer; release=true; title=1.9 : Inductances fixes IEC 60617 et transformateur à quatre bornes; example-title=Filtre IEC isolé avec transformateur à deux enroulements; example-summary=La norme IEC 60617 au niveau de la feuille dessine l’inductance fixe L1 en barre pleine, L2 conserve une surcharge IEEE explicite et le transformateur T1 isole le primaire du secondaire. -->

La version **1.9.0** ajoute les inductances fixes IEC 60617 et un type `transformer` dédié à deux enroulements et quatre bornes tout en préservant les déclarations existantes à deux bornes `inductor [type=coupled|transformer]` :

- **Inductances fixes IEC 60617-04-03-01 (`inductor [standard=iec]`) :** Définir `standard="iec"` sur le bloc (ou `standard=iec` sur un `inductor` fixe) dessine un corps rectangulaire plein de 52×16 dans les quatre orientations, aligné avec `resistor [standard=iec]` pour `bounds="auto"`, le rendu `palette` compatible CSP, `@schemd/core/format` et `@schemd/core/decompile`. Les surcharges explicites `[standard=ieee]` restent préservées sur les feuilles IEC. Les inductances couplées et de transformateur à deux bornes (`type=coupled|transformer`) rejettent `standard=iec` à l’analyse et exposent cette contrainte via `valuesByType` dans `SCHEMATIC_COMPONENT_SCHEMAS.inductor`.
- **Type additif `transformer` à quatre bornes :** Expose les bornes canoniques `primary-in`, `primary-out`, `secondary-in` et `secondary-out` avec `core=iron|air` (`iron` par défaut) et `dots=none|same|opposite` (`none` par défaut) dans toutes les orientations. Les enroulements primaire et secondaire restent isolés galvaniquement dans `buildNetlist`, `verifyNetlist` et `describeSchematic`.
- **Contrat de version portable v1.9.0 :** Téléchargez [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json) et sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json.sha256) couvrant 115 types de composants et 19 vecteurs de conformité.

```schemd bounds="auto" title="Isolated IEC filter with two-winding transformer" standard="iec"
source:VS "12 V" at (80, 180) #cyan [type=voltage-ac]
inductor:L1 "10 \mu H" at (260, 120) #purple
transformer:T1 "1:2" at (480, 180) #cyan [core=iron dots=same]
inductor:L2 "4.7 \mu H" at (700, 120) #amber [standard=ieee]
resistor:RL "1 k\Omega" at (860, 180) #emerald [orientation=down]
ground:G1 at (260, 310) #slate [label-pos=bottom]
ground:G2 at (700, 310) #slate [label-pos=bottom]

VS.positive -> L1.in #rose [ortho]
L1.out -> T1.primary-in #rose [ortho]
T1.primary-out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]
T1.secondary-in -> L2.in #cyan [ortho]
L2.out -> RL.in #amber [ortho]
RL.out -> G2.in #emerald [ortho]
T1.secondary-out -> G2.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=voltage-and-current; release=true; title=1.10 : polarité de la tension et sens du courant; example-title=Condensateur chargé à travers une résistance; example-summary=Les deux marques rouges fixent les signes utilisés par l’équation de charge. -->

La version **1.10.0** ajoute deux déclarations. `voltage across A.port -> B.port` marque la première borne comme positive, et `current along A.port -> B.port` pointe vers la seconde. Aucune des deux ne modifie la netlist ni le routage ; un document 1.9 se compile donc en des octets identiques.

```schemd bounds="auto" title="Capacitor that charges through a resistor"
source:VS "5 V" at (90, 190) #cyan [type=voltage-dc orientation=up label-pos=left]
switch:S1 "t = 0" at (240, 90) #slate [type=spst]
resistor:R1 "10 k\Omega" at (410, 90) #amber
capacitor:C1 "100 \mu F" at (570, 190) #cyan [orientation=down label-pos=left]
ground:G1 at (330, 330) #slate [labels=none]

VS.positive -> S1.in #purple [ortho]
S1.out -> R1.in #purple [ortho]
R1.out -> C1.in #cyan [ortho]
C1.out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]

voltage "v_C" across C1.in -> C1.out #rose [side=right]
current "i_C" along R1.out -> C1.in #rose [pos=before]
```

Dans ce circuit, les deux marques fixent les signes de $i_C = C\,\mathrm{d}v_C/\mathrm{d}t$. [Tensions et courants](/docs/1.12/references) explique les options et les erreurs.

- Le compilateur cherche une place où la marque ne couvre ni composant, ni fil, ni texte. `checkLabelOverlaps` énumère les marques qui couvrent encore quelque chose.
- `patchSchematicSource` supprime les courants d’une connexion en même temps que cette connexion.
- `@schemd/core/diagnostics` compte 41 sous-codes, cinq de plus qu’auparavant. `limits.maxAnnotations` autorise 512 références par défaut.
- `SCHEMATIC_GRAMMAR_VERSION` vaut maintenant 2, et `@schemd/json` 0.2.0 transmet les références entre JSON et schemd.
- Le [contrat de version](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json) couvre 115 types de composants et 21 vecteurs de conformité. Sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json.sha256) est publiée avec lui.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-10-1; release=true; title=1.10.1 : un paquet npm plus petit -->

La version **1.10.1** réduit la taille du paquet npm. La grammaire, les fonctions et les types publics ainsi que les dessins sont les mêmes qu’en 1.10.0. Ce correctif partage donc la documentation de 1.10.

- Le paquet décompressé passe de `260,277 B` à `246,729 B`, et le téléchargement de `92,780 B` à `89,312 B`.
- Le README sur npm est plus court. Ses exemples plus longs et les notes de migration se trouvent maintenant dans le [guide de rédaction](https://github.com/schemd/core/blob/main/docs/guide.md).
- [`schemd-core` 0.3.1](/docs/rust/0.3/getting-started), le compilateur pour Rust, suit cette version et dessine les références de tension et de courant.
- Le [contrat de version](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json) ne diffère de celui de 1.10.0 que par son numéro de version. Sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json.sha256) est publiée avec lui.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; release=true; title=1.11 : les fils se rejoignent à un point de test -->

La version **1.11.0** modifie le dessin d’un point de test. La grammaire est la même qu’en 1.10, de même que la netlist de chaque document. Un dessin conservé qui contient un point de test relié à des fils peut changer d’aspect. Comparez donc ces dessins lors de la mise à niveau.

- Les fils dirigés vers un point de test se rejoignent en son centre depuis n’importe quel côté. Dans les versions précédentes, sa borne `node` avait une patte vers la gauche, et un fil vers un composant situé à droite devait faire demi-tour. La section [Points de test](/docs/1.12/nets#test-points) en montre un exemple.
- Le repère et l’étiquette se placent au-dessus et à droite du cercle, comme pour une jonction. `label-pos=top` les remet tous deux au-dessus du cercle.
- Un composant placé à côté d’un point de test garde son écart avec ce texte et peut donc se trouver plus loin qu’avant. Sur une feuille dont les `bounds` sont fixes, un texte qui dépasserait le bord droit est une erreur, et le message indique une position qui convient.
- Quatre fils ont chacun leur côté à un point de test, et un cinquième rejoint son réseau à côté du cercle. Cinq fils qui s’y terminent tous par une flèche constituent une erreur, comme à une jonction.
- Certains documents qui échouaient auparavant se compilent maintenant. Quelques documents très denses n’ont plus de tracé possible.
- Lorsqu’une connexion est écrite deux fois, l’ordre des deux lignes ne change plus le dessin.
- [`schemd-core` 0.4.0](/docs/rust/0.4/differences#upgrade), le compilateur pour Rust, suit cette version.
- Le [contrat de version](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json) ne diffère de celui de 1.10.1 que par son numéro de version. Sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json.sha256) est publiée avec lui.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-11-1; release=true; title=1.11.1 : une compilation plus rapide et un paquet plus petit -->

La version **1.11.1** compile et dessine plus vite. La grammaire, les fonctions publiques et les dessins sont les mêmes qu’en 1.11.0. Ce correctif partage donc la documentation de 1.11.

- L’analyse, le routage et la sortie SVG prennent moins de temps. Les mesures du projet donnent 1.3 fois la vitesse de 1.11.0 sur une feuille de 512 composants et 1.72 fois lors du dessin répété d’un circuit avec des références.
- Le paquet décompressé passe de `247,041 B` à `245,250 B`. La page [Performances](/docs/1.12/performance#budgets) donne la taille de chaque bundle.
- [`schemd-core` 0.4.1](/docs/rust/0.4/getting-started) pour Rust a été conçu pour 1.11.0. Aucun dessin n’a changé, il correspond donc toujours.
- Le [contrat de version](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json) ne diffère de celui de 1.11.0 que par son numéro de version. Sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json.sha256) est publiée avec lui.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols-1-12; release=true; title=1.12 : symboles corrigés, cercles de transistor optionnels et étiquettes de référence dégagées -->

La version **1.12.0** corrige le dessin des symboles dans les quatre familles, ajoute `enclosure=none` aux transistors et dégage les indices et exposants des étiquettes de référence de leurs flèches. Les broches, alias, tracés de fils et netlists restent identiques, mais les SVG enregistrés changent.

- Utilisez `enclosure=none` sur l’un des huit types de transistor pour retirer son cercle. `enclosure=circle` reste la valeur par défaut, et `TRANSISTOR_ENCLOSURES` ainsi que `TransistorEnclosure` sont exportés.
- Les huit types de transistor affichent la bonne polarité : BJT et IGBT portent la flèche sur l’émetteur, les JFET sur la grille, et les MOSFET dessinent un canal segmenté avec le substrat relié à la source.
- Les symboles électriques ont été corrigés pour les thermistances, potentiomètres, LED, photodiodes, photorésistances, sources de courant alternatif, interrupteurs, relais, SCR, varactors, TRIAC et condensateurs polarisés.
- Les marquages des portes logiques IEC restent droits lors d’une rotation, le texte dans les portes, blocs et appareils de mesure n’est plus entouré d’un contour en CSS intégré, la broche `enable` des tampons trois états se raccorde au symbole et les tampons de Schmitt montrent l’hystérésis.
- Les rails quantiques s’arrêtent aux symboles creux (`prepare`, contrôle négatif, `delay`, `cphase` avec `P`, boîtes `controlled` plus larges), et `delay`/`barrier` sur un seul fil gardent leur hauteur avec `fit=wires`.
- Les boîtes de déploiement UML (`node`, `device`, `execution`) ont trois faces reliées dans leurs limites, `package` place son onglet en haut à gauche, les icônes de `component`/`artifact` laissent le titre libre et `partition` laisse place au nom.
- Les indices au-dessus d’une flèche `voltage` ou `current` et les exposants en dessous s’écartent de la pointe de flèche, et `checkLabelOverlaps` / `side=auto` détectent les fils dans cet espace.
- `snapshotSchematic` suit désormais le tracé réel des fils quel que soit le mode d’étiquettes.
- [`schemd-core` 0.5.0](/docs/rust/0.5/differences#upgrade), le compilateur pour Rust, suit cette version.
- Le [contrat de version](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json) ajoute l’option `enclosure` aux transistors pour 115 types et 21 vecteurs de conformité. Sa [somme SHA-256](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json.sha256) est publiée avec lui.

<!-- /schemd-section -->

<!-- schemd-section: id=limitations; eyebrow=03 / Limites; title=À lire avant de vous fier à une compilation sans erreur; example-title=Validation croisant un bus d’adresses; example-summary=Une ligne de validation enjambe trois lignes d’adresse ; une liaison du réseau d’adresse les relie par des points. -->

Un document qui compile est un dessin que le compilateur a su placer et router : cela ne prouve pas que le circuit fonctionne. Un outil de ce type échoue lorsqu’il dessine avec assurance quelque chose de faux ; cette section pose donc les limites de cette garantie.

- `verifyNetlist` est un contrôle structurel, rien de plus. Il applique des règles fixes sur un modèle plat des connexions et ne prouve rien sur le comportement analogique, la chronologie, l’impédance ou la validité quantique. Un résultat vierge signifie simplement qu’aucune règle ne s’est déclenchée.
- Le routage est heuristique et borné. Chaque réseau est routé une fois sur un treillis de canaux dans un ordre géométrique indépendant de l’ordre du fichier, puis tout conflit résiduel est négocié sur un nombre borné de tours. Les fils se posent là où un dessinateur les placerait dans les cas courants, sans preuve d’optimalité. Un document trop encombré est rejeté en nommant le fil impossible à placer.
- Une étiquette reste à l’ancre fixe de son composant sans tenir compte de ses voisins. Sur une feuille dense, elle peut recouvrir un autre composant ou un fil : espacez les composants d’au moins la largeur d’une étiquette, ou utilisez `checkLabelOverlaps` de `@schemd/core/diagnostics` pour détecter ces collisions et obtenir un `label-pos` libre.
- Plusieurs fils fléchés convergeant sur une même broche peuvent l’aborder par quatre côtés : une pointe de flèche n’atterrit jamais sur une jonction, si bien que chaque connexion fléchée conserve son propre chemin jusqu’à la broche.
- Deux fils d’un même réseau peuvent occasionnellement partager un tronçon : une vaste recherche aléatoire l’a observé deux fois sur 8 000 schémas, tout en reliant exactement ce qui devait l’être.
- Un composant `fit=wires` est placé avant de s’ajuster : le placement relatif le mesure sur sa forme initiale, il faut donc laisser à ses voisins l’espace nécessaire à sa croissance.
- Le modèle sous-jacent est plat : les sous-circuits sont développés en composants ordinaires avant toute autre lecture, sans sous-feuilles ni ports inter-pages, et le compilateur n’effectue aucune simulation.
- `describeSchematic` décrit la connectivité sans jamais nommer d’archétype : il rapporte ce que la netlist prouve, pas l’intention du circuit.
- Les chiffres de performance publiés sont des médianes à chaud sur une machine : exécutez `bun run benchmark` pour mesurer votre matériel.

```schemd bounds="860x500" title="Enable across an address bus"
port:A0 "A_0" at (100, 150) #purple
port:A0O "A_0'" at (740, 150) #emerald
port:A1 "A_1" at (100, 240) #emerald
port:A1O "A_1'" at (740, 240) #emerald
port:A2 "A_2" at (100, 330) #emerald
port:A2O "A_2'" at (740, 330) #emerald
port:LINK "bus" at (300, 75) #emerald [orientation=down]
port:LINKO "bus'" at (300, 420) #emerald [orientation=up]
port:EN "EN" at (530, 75) #rose [orientation=down]
port:ENO "EN'" at (530, 420) #rose [orientation=up]

A0.out -> A0O.in #purple [ortho net=ADDR]
A1.out -> A1O.in #purple [ortho net=ADDR]
A2.out -> A2O.in #purple [ortho net=ADDR]
LINK.out -> LINKO.out #purple [ortho net=ADDR]
EN.out -> ENO.out #rose [ortho net=ENABLE]
```

La ligne de validation appartient à un autre réseau et enjambe chaque ligne d’adresse qu’elle croise. La liaison appartient au réseau d’adresse lui-même : ses croisements sont un même conducteur se rencontrant lui-même, marqués chacun d’un point.

<!-- /schemd-section -->
