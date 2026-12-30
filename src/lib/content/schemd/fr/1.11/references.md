<!-- schemd-doc: id=references; label=Tensions et courants; title=Indiquez les tensions et les courants sur un dessin; summary=Ajoutez la polarité d’une tension et le sens d’un courant à un schéma, choisissez la place de chaque marque et consultez ce que le compilateur refuse.; category=Concevoir des schémas; order=24 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

Une analyse commence par des sens choisis : cette tension est positive ici, ce courant circule vers là. Depuis la version 1.10, ces deux choix peuvent être écrits dans le source sous forme de références. Une référence est une marque sur le dessin. Elle ne modifie ni la netlist ni le routage.

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

Chaque référence occupe une ligne, à côté des composants et des connexions. L’étiquette et la couleur peuvent être omises, tout comme les options. Une référence sans étiquette montre seulement sa flèche ou ses signes, et la couleur par défaut est `#slate`.

<!-- schemd-section: id=voltage; eyebrow=01 / Tension; title=Donnez à une tension son extrémité positive; example-title=Diviseur avec ses tensions et son courant; example-summary=La flèche de chaque tension pointe vers sa borne positive, et le courant pointe le long du fil. -->

`voltage across A.port -> B.port` indique que la première borne est la borne positive. La marque représente donc V(A) − V(B). Par défaut, c’est une flèche dont la pointe se trouve à la borne positive ; avec `style=signs`, un signe plus et un signe moins la remplacent.

```schemd bounds="auto" title="Divider with its voltages and current"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "2.2 k\Omega" at (290, 90) #amber
resistor:R2 "1 k\Omega" at (480, 200) #amber [orientation=down label-pos=left]
ground:G1 at (290, 350) #slate [labels=none]

V1.positive -> R1.in #purple [ortho]
R1.out -> R2.in #cyan [ortho]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]

voltage "V_1" across R1.in -> R1.out
voltage "V_2" across R2.in -> R2.out
current "I" along V1.positive -> R1.in
```

Les deux bornes peuvent appartenir à un seul composant ou à deux composants différents, et aucun fil ne doit forcément les relier. Il suffit qu’elles soient en des points distincts de la feuille.

Une référence consigne une convention. Elle ne dit pas comment une source est construite. Dans la figure ci-dessous, le signe plus de `V_A` se trouve au pôle négatif de la pile, si bien que la mesure de `V_A` donne −1,5 V. La pile et ses fils restent inchangés.

```schemd bounds="auto" title="Two conventions on one loop"
source:VB "1.5 V" at (120, 200) #blue [type=battery orientation=up label-pos=left]
load:LP "lamp" at (420, 200) #emerald [type=lamp orientation=down label-pos=right]

VB.positive -> LP.in #purple [ortho]
LP.out -> VB.negative #slate [ortho]

voltage "V_A" across VB.negative -> VB.positive #rose [side=right style=signs]
voltage "V_B" across LP.in -> LP.out #blue [side=left style=signs]
current "I_A" along LP.in -> VB.positive #rose
```

<!-- /schemd-section -->

<!-- schemd-section: id=current; eyebrow=02 / Courant; title=Dirigez un courant le long d’un fil ou à travers un composant; example-title=Courants en un nœud; example-summary=Trois courants suivent des fils et le quatrième traverse une résistance. -->

`current along A.port -> B.port` pointe de la première borne vers la seconde. Son chemin doit exister dans le circuit : les deux bornes appartiennent au même composant, ou une seule connexion les relie. Cette connexion peut être déclarée dans l’ordre inverse.

```schemd bounds="auto" title="Currents at a node"
port:IN at (90, 160) #blue
junction:N1 at (330, 160) #cyan [labels=none]
resistor:RA "470 \Omega" at (560, 160) #amber
resistor:RB "1 k\Omega" at (330, 310) #amber [orientation=down label-pos=right]
port:OUT at (760, 160) #emerald
ground:G2 at (330, 440) #slate [labels=none]

IN.out -> N1.node #purple [ortho]
N1.node -> RA.in #cyan [ortho]
N1.node -> RB.in #cyan [ortho]
RA.out -> OUT.in #emerald [ortho]
RB.out -> G2.in #slate [ortho]

current "I_1" along IN.out -> N1.node
current "I_2" along N1.node -> RA.in
current "I_3" along N1.node -> RB.in [side=left]
current "I_4" along RA.in -> RA.out [side=top pos=after]
```

Au nœud `N1`, la loi des nœuds de Kirchhoff donne

$$
I_1 = I_2 + I_3
$$

et le dessin montre maintenant les signes que l’équation suppose. Si la solution donne une valeur négative, le courant réel circule dans le sens contraire de la flèche.

Lorsque deux connexions relient les mêmes bornes, le chemin est incertain et le compilateur le signale. Conservez une seule connexion entre elles, ou dirigez le courant à travers un composant.

<!-- /schemd-section -->

<!-- schemd-section: id=position; eyebrow=03 / Position; title=Choisissez la place de la marque; example-title=Amplificateur inverseur avec son courant d’entrée; example-summary=Un même courant traverse les deux résistances, car presque aucun n’entre dans l’amplificateur. -->

| Option  | S’applique à | Valeurs                                    | Par défaut |
| ------- | ------------ | ------------------------------------------ | ---------- |
| `side`  | les deux     | `auto`, `top`, `bottom`, `left` ou `right` | `auto`     |
| `style` | `voltage`    | `arrow` ou `signs`                         | `arrow`    |
| `pos`   | `current`    | `before`, `mid` ou `after`                 | `mid`      |

`side` se rapporte à la feuille, quelle que soit l’orientation du composant. Une marque le long d’un chemin horizontal accepte `top` ou `bottom`, tandis qu’une marque le long d’un chemin vertical accepte `left` ou `right`. `pos` déplace un courant au quart, à la moitié ou aux trois quarts de son chemin.

```schemd bounds="auto" title="Inverting amplifier with its input current"
port:VI "V_{in}" at (80, 180) #blue
resistor:R1 "10 k\Omega" at (240, 180) #amber
junction:NX at (380, 180) #cyan [labels=none]
resistor:RF "100 k\Omega" at (560, 60) #amber
amplifier:U1 at (560, 200) #purple [type=opamp labels=none]
junction:NO at (720, 200) #purple [labels=none]
port:VO "V_{out}" at (860, 200) #emerald
ground:G3 at (440, 330) #slate [labels=none]

VI.out -> R1.in #rose [ortho]
R1.out -> NX.node #amber [ortho]
NX.node -> U1.negative #cyan [ortho]
NX.node -> RF.in #cyan [ortho]
RF.out -> NO.node #purple [ortho]
U1.out -> NO.node #purple [ortho]
NO.node -> VO.in #emerald [ortho]
U1.positive -> G3.in #slate [ortho]

current "I" along R1.in -> R1.out [side=bottom]
current "I" along RF.in -> RF.out [side=bottom]
voltage "V_{RF}" across RF.in -> RF.out [side=top]
```

Avec `side=auto`, le compilateur cherche une place qui ne couvre ni composant, ni fil, ni texte. Il s’éloigne du chemin par pas de 15 unités, jusqu’à 90, et essaie les deux côtés à chaque pas. Si toutes les places couvrent quelque chose, il utilise celle qui couvre le moins. Les références ne se superposent jamais entre elles.

[`checkLabelOverlaps`](/docs/1.11/diagnostics#structured) énumère ce qu’une marque couvre encore, avec le rôle `annotation`. Un fil plus long ou un autre `side` suffit en général. Sur une feuille de taille fixe, une marque peut aussi atteindre le bord, ce qui est une erreur. `bounds="auto"` lui réserve de la place.

<!-- /schemd-section -->

<!-- schemd-section: id=blocks; eyebrow=04 / Blocs; title=Écrivez des références dans un sous-circuit; example-title=Deux résistances de mesure issues d’un même bloc; example-summary=Chaque instance donne son propre numéro au courant et à la tension. -->

Un [sous-circuit](/docs/1.11/subcircuits) peut contenir des références, et chaque instance dessine sa propre copie. Les paramètres fonctionnent dans leurs étiquettes.

```schemd bounds="auto" title="Two sense resistors from one block"
subcircuit sense [n value="0.1 \Omega"] {
  resistor:RS "{{value}}" at (0, 0) #amber
  current "I_{{n}}" along RS.in -> RS.out [side=top]
  voltage "V_{{n}}" across RS.in -> RS.out [side=bottom style=signs]
  expose in = RS.in
  expose out = RS.out
}

port:P1 at (80, 110) #blue
port:P2 at (80, 300) #blue
sense:S1 at (260, 110) [n=1]
sense:S2 at (260, 300) [n=2 value="0.05 \Omega"]
port:Q1 at (440, 110) #emerald
port:Q2 at (440, 300) #emerald

P1.out -> S1.in #purple [ortho]
P2.out -> S2.in #purple [ortho]
S1.out -> Q1.in #emerald [ortho]
S2.out -> Q2.in #emerald [ortho]
```

Hors du bloc, une référence peut utiliser une borne exposée telle que `S1.in`. Le compilateur la résout vers le composant intérieur.

<!-- /schemd-section -->

<!-- schemd-section: id=tools; eyebrow=05 / Outils; title=Lisez et modifiez les références par programme -->

Le document compilé énumère les références dans l’ordre du source, et la source map donne la ligne de chacune. Les deux listes sont absentes lorsque le source ne contient aucune référence.

```ts
import { compileSchematic } from '@schemd/core';

const { document, sourceMap } = compileSchematic(source, fence);
document.annotations?.[0];
// { quantity: 'voltage', label: 'V_1', from: { componentId: 'R1', port: 'in' }, … }
sourceMap.annotations?.[0];
```

- [`formatSchematicDocument`](/docs/1.11/machine-interfaces) les écrit après les connexions, et [`parseSchematicSvg`](/docs/1.11/reading-back) les retrouve dans un dessin produit en mode `full`.
- Lorsque `patchSchematicSource` supprime une connexion, il supprime aussi les courants qui suivent cette connexion.
- `limits.maxAnnotations` fixe le nombre de références qu’un document peut contenir. La valeur par défaut est 512, comptée après l’expansion des sous-circuits.
- [`@schemd/json`](/docs/json/latest/document-format#annotations) possède, depuis la version 0.2.0, une liste `annotations` équivalente.

<!-- /schemd-section -->

<!-- schemd-section: id=errors; eyebrow=06 / Erreurs; title=Ce que le compilateur refuse -->

| Sous-code                  | Signification                                                                   | Correction                                          |
| -------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------- |
| `self-annotation`          | Les deux extrémités sont la même borne                                          | Indiquez deux bornes                                |
| `missing-current-branch`   | Aucune connexion ne relie les deux extrémités d’un courant                      | Suivez un seul fil, ou traversez un seul composant  |
| `ambiguous-current-branch` | Plusieurs connexions les relient                                                | Conservez une seule des connexions                  |
| `competing-annotation`     | Deux références de même type demandent la même place sur un chemin              | Changez `side` ou `pos`, ou supprimez l’une d’elles |
| `annotation-limit`         | Le document contient plus de références que `limits.maxAnnotations` n’en permet | Supprimez-en, ou augmentez la limite                |

Un `side` situé dans l’axe du chemin est une erreur `geometry`, et son message nomme les deux côtés possibles.

<!-- /schemd-section -->
