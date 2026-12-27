<!-- schemd-doc: id=placement; label=Placement; title=Placez les composants par relation, pas par calcul; summary=Six relations qui se résolvent en coordonnées absolues avant toute autre passe.; category=Concevoir des schémas; order=25 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

<!-- schemd-section: id=why; eyebrow=01 / Principe; title=Dites où se situe chaque composant; example-title=Placement relatif; example-summary=Seul BAT indique des coordonnées explicites. -->

Les coordonnées conviennent pour quatre composants ; à quatorze, elles deviennent fastidieuses et déplacer un composant oblige à recalculer tous ses voisins. Une déclaration peut donc exprimer une relation à la place d’une coordonnée :

```text
kind:ID "label" at (x, y) #color [options]
kind:ID "label" right-of VIN by 150 #color [options]
```

Les deux formes sont de premier ordre et peuvent coexister dans un même document. L’étiquette est facultative dans les deux cas. Un document n’utilisant aucune relation compile exactement aux mêmes octets qu’auparavant.

```schemd bounds="900x560" title="Relative placement"
// Only BAT states coordinates.
source:BAT "9 V" at (90, 170) #slate [type=battery]
protection:FU "750 mA" right-of BAT by 150 #amber [type=fuse]
junction:VBUS right-of FU by 150 #cyan
capacitor:CBK "100 \mu F" below VBUS by 110 #cyan [type=polarized orientation=down]
port:LOAD "load" right-of VBUS by 150 #emerald
ground:GR "0 V" below FU by 190 aligned-x with FU #slate

BAT.positive -> FU.in #amber [ortho]
FU.out -> VBUS.node #amber [ortho]
VBUS.node -> CBK.in #cyan [ortho]
VBUS.node -> LOAD.in #emerald [ortho marker-end=arrow]
CBK.out -> GR.in #cyan [ortho]
BAT.negative -> GR.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=relations; eyebrow=02 / Vocabulaire; title=Quatre directions, deux alignements; example-title=Ancré sur un composant; example-summary=`aligned-y with EN` aligne le centre de la porte sur le port. -->

Il existe six relations. Chacune prend un composant ou l’une de ses bornes. Les quatre directions acceptent une distance facultative `by`, et les deux alignements acceptent une borne facultative `at` du composant placé :

| Relation             | Définit                                                                | `by` |
| -------------------- | ---------------------------------------------------------------------- | ---- |
| `right-of REF`       | x : le bord gauche du composant dégage le bord droit de la référence   | oui  |
| `left-of REF`        | x : le bord droit du composant dégage le bord gauche de la référence   | oui  |
| `below REF`          | y : le bord supérieur du composant dégage le bord bas de la référence  | oui  |
| `above REF`          | y : le bord inférieur du composant dégage le bord haut de la référence | oui  |
| `aligned-x with REF` | x, copié depuis la référence                                           | non  |
| `aligned-y with REF` | y, copié depuis la référence                                           | non  |

Chaque alignement peut se terminer par `at PORT` pour aligner l’une des bornes du composant plutôt que son origine. La [section suivante](#terminals) détaille ce cas.

Deux détails comptent. Une direction mesure depuis le corps de la référence et jamais depuis son origine : `by 150` garantit 150 unités d’espace libre entre bords en regard, même après rotation. Sans `by`, l’écart par défaut est de 160 unités à l’horizontale et 140 unités à la verticale.

Un axe qu’aucune relation ne fixe est hérité de la première référence : `right-of A` place donc le composant à côté et au même niveau que A. Un alignement remplace cet héritage afin de prendre la colonne d’un composant et la ligne d’un autre :

```schemd bounds="880x520" title="Anchored to a part"
port:EN "EN" at (140, 160) #slate
or:GO "OR" right-of EN by 200 aligned-y with EN #purple
port:OUTO "Q" right-of GO by 200 #emerald
port:RST "clr" below GO by 150 aligned-x with GO #amber [orientation=up]

EN.out -> GO.in1 #purple [ortho]
RST.out -> GO.in2 #amber [ortho]
GO.out -> OUTO.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=terminals; eyebrow=03 / Bornes; title=Alignez une borne, pas un centre; example-title=Borne à borne; example-summary=Chaque porte est placée pour que l’une de ses entrées se trouve au niveau du fil qui l’alimente. -->

Un alignement copie une coordonnée sur l’origine du composant, ce qui convient à une résistance dont les broches suivent l’axe central, mais pas à une porte dont les entrées se trouvent au-dessus et au-dessous du centre : `aligned-y with R.out` décale l’entrée hors du fil, forçant un décrochement.

Depuis la version 1.1, l’alignement peut donc désigner une borne propre du composant grâce à `at` :

```text
and:G2 "G" right-of R2 by 80 aligned-y with R2.out at in2 #blue [inputs=2]
```

Le composant se positionne de sorte que son `in2` soit aligné sur `R2.out`. Les deux côtés peuvent nommer une borne : `REF.port` mesure depuis une borne de la référence et `at PORT` depuis une borne du composant. La borne est normalisée vers son nom canonique (`at out` sur une porte devient `out1`). Une borne absente est signalée avec sa ligne : `R1 has no terminal named nowhere to line up with G1. Name one of R1's terminals, or remove at nowhere to align its centre.`

Aligner une seule borne ne suffit pas pour un composant couvrant plusieurs fils, comme un CNOT ou un circuit intégré : c’est le rôle de [`fit=wires`](/docs/1.10/fit).

```schemd bounds="900x420" title="Terminal to terminal"
port:IC "c" at (100, 130) #slate
inductor:LC "33 \mu H" right-of IC by 100 #purple
and:GAN "AND" right-of LC by 100 aligned-y with LC.out at in2 #purple [inputs=2]
port:ID "d" at (100, 300) #cyan
diode:DD "D" right-of ID by 100 #rose
or:GOR "OR" right-of DD by 100 aligned-y with DD.cathode at in1 #purple [inputs=2]

IC.out -> LC.in #blue [ortho]
LC.out -> GAN.in2 #purple [ortho]
ID.out -> DD.anode #blue [ortho]
DD.cathode -> GOR.in1 #purple [ortho]
```

La porte AND s’aligne sur sa deuxième entrée et la porte OR sur sa première, si bien que les deux fils arrivent droits.

<!-- /schemd-section -->

<!-- schemd-section: id=lowering; eyebrow=04 / Fonctionnement; title=Les relations se résolvent avant toute autre étape; example-title=Formes mixtes; example-summary=Déclarations absolues et relatives résolues ensemble. -->

Le placement n’est pas un moteur de disposition automatique : il ne décide jamais de l’emplacement d’un composant, puisque chaque coordonnée découle directement des relations écrites. Les relations se réduisent en coordonnées `at (x, y)` avant la fin de l’AST. La netlist, les règles, la carte source et le moteur de rendu ignorent même l’existence du placement relatif. Les tests du compilateur verrouillent cette propriété : un document relatif et le document absolu équivalent produisent un SVG identique à l’octet près.

La résolution consiste en un tri topologique suivi d’une seule passe arithmétique, sans solveur ni itération :

- Les références avant fonctionnent : un composant peut se référer à un composant déclaré plus bas.
- Un cycle déclenche une erreur qui en nomme les membres : `Placement cycle: A -> C -> B -> A.`
- L’ordre d’évaluation ne peut modifier le résultat, chaque position dépendant uniquement de ses références.

```schemd bounds="900x600" title="Mixed forms"
source:VGS "V_{gs}" at (110, 300) #rose [type=voltage-dc]
resistor:RGJ "2 M\Omega" right-of VGS by 130 #purple
transistor:JF "J201" right-of RGJ by 130 #blue [type=njfet]
resistor:RDJ "3.3 k\Omega" above JF by 80 aligned-x with JF #cyan [orientation=down]
ground:JG "0 V" at (560, 510) #blue

VGS.positive -> RGJ.in #purple [ortho]
RGJ.out -> JF.gate #purple [ortho]
RDJ.out -> JF.drain #cyan [ortho]
JF.source -> JG.in #slate [ortho]
VGS.negative -> JG.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=budget; eyebrow=05 / En cas d’erreur; title=Chaque erreur nomme sa ligne et son correctif; example-title=Lire les coordonnées résolues; example-summary=`placements` indique le résultat de chaque relation. -->

`limits.placementDepth` plafonne la longueur d’une chaîne à 64 par défaut. Chaque diagnostic indique sa ligne :

| Cas écrit                                 | Message signalé                                                                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Référence à un composant non déclaré      | `B is placed relative to R9, which the document never declares. Declare R9 anywhere in the document, or place B with at (x, y).` |
| Composant placé par rapport à lui-même    | `B is placed relative to itself. Reference another declaration, or place it with at (x, y).`                                     |
| Cycle                                     | `Placement cycle: A -> B -> C -> A. One component in a cycle must be placed with at (x, y).`                                     |
| `by -80`                                  | `B states a negative by distance of -80. Distances are unsigned; use the opposite direction instead.`                            |
| Borne inexistante sur la référence        | `A has no terminal named clock, so B cannot be placed against it. Reference A itself, or name a terminal it declares.`           |
| Borne `at` absente sur le composant placé | `B has no terminal named clock to line up with A. Name one of B's terminals, or remove at clock to align its centre.`            |
| Chaîne trop longue                        | `P5 sits 5 placements deep, past the 4 chain budget. Anchor one component in the chain with at (x, y).`                          |

[`diagnoseSchematic`](/docs/1.10/diagnostics) signale toutes les relations cassées à la fois, aux colonnes exactes de la référence en cause. Un cycle n’est signalé qu’une seule fois sur sa première ligne bloquée, et rien de ce qui dépend d’une déclaration invalide n’est incriminé en cascade. L’arithmétique travaille en milli-unités entières afin qu’une relation et son symétrique tombent exactement en regard.

Une relation poussant un composant hors du canevas lève le même diagnostic hors limites qu’un `at (x, y)` invalide en indiquant une coordonnée valide.

La compilation expose les coordonnées résolues :

```ts
const { placements } = compileSchematic(source, fence);
// [{ id: 'L1', line: 2, resolved: { x: 372, y: 200 },
//    relations: [{ kind: 'right-of', ref: 'FROM', gap: 160 }] }, …]
```

La liste est vide pour un document entièrement absolu et triée par ligne source. Ses relations portent des noms de bornes canoniques, toujours cohérents avec la netlist. L’[inspecteur](/inspector/1.6.0) affiche cette liste à l’étape Place.

```schemd bounds="960x400" title="Reading the resolved coordinates"
port:FROM "in" at (120, 200) #rose
inductor:L1 "L_1" right-of FROM by 160 #emerald
resistor:R1 "R" right-of L1 by 160 #purple
port:TO "out" right-of R1 by 160 #emerald

FROM.out -> L1.in #violet [line]
L1.out -> R1.in #emerald [line]
R1.out -> TO.in #amber [line]
```

<!-- /schemd-section -->
