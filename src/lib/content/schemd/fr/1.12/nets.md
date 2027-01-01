<!-- schemd-doc: id=nets; label=Réseaux et jonctions; title=Routez des réseaux, pas des fils isolés; summary=Comment le compilateur choisit le tracé : chaque réseau forme un arbre unique, les jonctions se placent où vous les déclarez et tout contact visuel signifie contact électrique.; category=Concevoir des schémas; order=22 -->

<!-- schemd-section: id=trees; eyebrow=01 / Arbres; title=Un réseau est un arbre; example-title=Une dérivation en sortie de résistance; example-summary=La sortie de RX atteint DX et CX : un réseau, un arbre, un point de jonction. -->

Les connexions partageant une borne appartiennent au même réseau, et le compilateur route le réseau comme un ensemble. La première connexion court de borne à borne. Chaque connexion suivante part du cuivre déjà tracé le plus proche sur le réseau, avec un point de jonction à l’endroit où elle se détache. Un réseau n’est jamais dessiné comme deux fils superposés, et deux fils d’un même réseau ne se rejoignent jamais en T sans point.

Rien dans la source ne dicte l’emplacement d’une dérivation. L’ordre de croissance découle des positions des bornes et jamais de l’ordre des lignes, de sorte que réordonner un document ne modifie pas son dessin.

```schemd bounds="660x380" title="One branch off a resistor"
source:VD "3.3 V" at (110, 210) #emerald [type=voltage-dc orientation=up]
resistor:RX "560 \Omega" at (300, 120) #amber
diode:DX "status" at (510, 120) #rose [type=led]
capacitor:CX "1 \mu F" at (410, 250) #cyan [orientation=down]

VD.positive -> RX.in #purple [ortho]
RX.out -> DX.anode #purple [ortho]
RX.out -> CX.in #purple [ortho]
```

`trunk` reste accepté et enregistré dans `connection.trunk` afin que les sources 0.8 continuent de compiler. Le dessin n’en dépend plus : un réseau sans `trunk` forme le même arbre.

<!-- /schemd-section -->

<!-- schemd-section: id=junctions; eyebrow=02 / Jonctions; title=Placez la jonction là où elle doit être; example-title=Un nœud étiqueté à trois branches; example-summary=Chaque fil relié à ND y aboutit directement. -->

Lorsqu’une dérivation doit se situer à un point précis, placez-y un composant `junction`. Les fils reliés à sa borne `node` y entrent directement par n’importe quel côté, et son propre point sert de jonction sans point supplémentaire à côté. Son repère et son étiquette se placent au-dessus et à droite du point, à l’écart des quatre sorties, afin qu’aucun fil n’ait à contourner son nom. Depuis la 1.2, l’étiquette peut être omise : la jonction affiche alors son repère seul.

```schemd bounds="720x420" title="A labelled node with three branches"
diode:DD "D_{r}" at (190, 180) #cyan
junction:ND "V_{d}" at (370, 180) #rose
port:VDO "out" at (560, 180) #emerald
resistor:RD "R_d" at (370, 310) #amber [orientation=down]

DD.cathode -> ND.node #purple [ortho]
ND.node -> VDO.in #purple [ortho]
ND.node -> RD.in #purple [ortho]
```

Une jonction possède quatre côtés. Un cinquième fil dirigé vers elle n’est pas une erreur : il rejoint le cuivre du réseau juste à côté avec son propre point. Lorsqu’un fil antérieur du réseau traverse déjà le point de la jonction, celle-ci appartient déjà à l’arbre ; une connexion supplémentaire suit alors ce conducteur sans ajouter d’encre. Avant 1.0.2, une telle connexion pouvait tracer une petite boucle près du point, et en 1.0, relier deux fois les mêmes extrémités de jonction sur un tel réseau pouvait provoquer un `TypeError` ; cette répétition suit désormais le cuivre comme les autres.

Un composant placé relativement à une jonction atterrit exactement là où il l’a toujours fait : le placement mesure à partir des lignes de texte centrées de la jonction et le texte placé près du point ne la déplace pas.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; eyebrow=03 / Points de test; title=Amenez un réseau à un point de test; example-title=Un point de mesure derrière un diviseur; example-summary=Trois fils reliés à TPM se rejoignent au centre de son cercle. -->

Depuis la version 1.11, un `testpoint` suit la règle d’une jonction. Les fils dirigés vers sa borne `node` se rejoignent au centre de son cercle depuis n’importe quel côté, un cinquième se raccorde à côté, et les fils des autres réseaux le contournent.

```schemd bounds="760x470" title="A probe point behind a divider"
source:VTP "12 V" at (110, 280) #cyan [type=voltage-dc orientation=up label-pos=left]
resistor:RTA "3.3 k\Omega" at (260, 160) #amber
testpoint:TPM "V_{mid}" at (420, 160) #rose
port:ADC "to ADC" at (630, 160) #emerald
resistor:RTB "1 k\Omega" at (420, 280) #amber [orientation=down label-pos=right]
ground:GTP at (260, 410) #slate [labels=none]

VTP.positive -> RTA.in #blue [ortho]
RTA.out -> TPM.node #purple [ortho]
TPM.node -> ADC.in #purple [ortho]
TPM.node -> RTB.in #purple [ortho]
RTB.out -> GTP.in #slate [ortho]
VTP.negative -> GTP.in #slate [ortho]
```

Le repère et l’étiquette se placent au-dessus et à droite, à l’écart des quatre côtés. Si cette place est nécessaire à autre chose, `label-pos=top` les met au-dessus du cercle, et un fil venant du haut contourne alors le texte. Un composant placé à côté d’un point de test garde son écart avec le texte, si bien qu’une longue étiquette éloigne ce composant.

<!-- /schemd-section -->

<!-- schemd-section: id=contact; eyebrow=04 / Contact; title=Le contact sur la page est un contact dans le circuit; example-title=Sélection de puce croisant une paire de bus; example-summary=Un réseau porte des points où il se croise lui-même ; un autre passe en pont par-dessus. -->

Deux réseaux distincts ne se touchent jamais. Là où le tronçon vertical d’un fil orthogonal croise un autre réseau, ce tronçon porte un petit pont tandis que les horizontales restent droites. Près d’un fil voisin, l’arc rétrécit à la moitié de l’écart afin de ne jamais empiéter sur le voisin. L’amorce d’une broche compte comme un contact sur toute sa longueur : aucun fil ne la traverse près de sa broche, et aucun fil ne traverse une borne libre non câblée.

Les fils d’un même réseau qui se croisent forment un seul nœud, marqué par un point. Le résultat de routage répertorie ces points dans `joins`, aux côtés du champ `junction` signalant l’endroit où une branche quitte le cuivre de son réseau.

```schemd bounds="780x490" title="Chip select across a bus pair"
port:MOSI "COPI" at (100, 180) #emerald
port:MOSIO "MOSI'" at (660, 180) #emerald
port:MISO "MISO" at (100, 310) #cyan
port:MISOO "MISO'" at (660, 310) #cyan
port:PRB "probe A" at (290, 80) #cyan [orientation=down]
port:PRBO "probe A'" at (290, 410) #cyan [orientation=up]
port:CSN "CS" at (470, 80) #amber [orientation=down]
port:CSNO "CS'" at (470, 410) #amber [orientation=up]

MOSI.out -> MOSIO.in #purple [ortho net=SPI]
MISO.out -> MISOO.in #purple [ortho net=SPI]
PRB.out -> PRBO.out #purple [ortho net=SPI]
CSN.out -> CSNO.out #amber [ortho net=CS]
```

La ligne de sonde appartient au réseau du bus : ses deux croisements portent donc des points. Sa voisine de sélection de puce appartient à son propre réseau et enjambe les deux lignes du bus par un pont.

Un fil droit (`line`) ou de Bézier ne peut rien contourner. S’il traverse la borne d’un autre composant, il se lirait comme une fausse connexion : il est donc rejeté, et le diagnostic indique d’utiliser un trajet orthogonal ou de déplacer le composant.

<!-- /schemd-section -->

<!-- schemd-section: id=negotiation; eyebrow=05 / Négociation; title=Les conflits sont négociés en nombres entiers; example-title=Autour du transformateur; example-summary=La ligne d’alimentation contourne le transformateur du côté libre, à l’écart de la ligne de données. -->

Chaque réseau est routé une fois sur un treillis formé par le pas des canaux et les coordonnées significatives : bords d’obstacles, broches et points de sortie des fils. L’ordre découle de la géométrie. Tout contact entre réseaux est interdit lors de cette première passe, où la majorité des documents se terminent.

Un réseau qui ne peut être placé ainsi est posé moyennant un coût, puis le routeur négocie. Les réseaux en contact sont retirés et reroutés avec un coût accru et une pénalité d’historique sur chaque emplacement contesté. Chaque coût est entier et chaque coordonnée s’exprime en milli-unités entières, garantissant un résultat exact et identique sur tous les moteurs. `routing.attempts` compte les tours de négociation et `routing.rippedUp` les fils retirés. `routingAttempts: 1` interdit d’emblée tout contact.

```schemd bounds="780x380" title="Around the transformer"
port:LP "L_{in}" at (90, 160) #cyan
component:TFM "core block" at (390, 160) #slate [width=170 height=100]
port:LQ "L_{out}" at (690, 160) #rose
port:DP "DIN" at (90, 300) #blue
port:DQ "DIN'" at (690, 300) #blue

LP.out -> LQ.in #purple [ortho]
DP.out -> DQ.in #purple [ortho]
```

Lorsqu’un document ne peut être routé du tout, l’erreur nomme le fil impossible à placer et indique quoi modifier : écarter deux composants, élargir les bornes du bloc ou réunir les pistes en conflit sous un même réseau. Deux réseaux dont les amorces se touchent sont signalés comme un contact, distinct d’un échec de routage ; une amorce qui heurte un autre composant ou une borne libre nomme les deux composants.

<!-- /schemd-section -->
