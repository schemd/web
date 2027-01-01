<!-- schemd-doc: id=grammar; label=Grammaire; title=Utilisez la grammaire stricte 1.12; summary=Placez des nœuds typés, sélectionnez la norme IEEE ou IEC, contrôlez les étiquettes, reliez des bornes validées et exportez EBNF/GBNF/JSON Schema.; category=Concevoir des schémas; order=20 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Grammar fragments show one declaration at a time. -->

<!-- schemd-section: id=declarations; eyebrow=01 / Nœuds; title=Déclarez un composant borné par ligne; example-title=Référence Zener verticale; example-summary=L’orientation fait pivoter la géométrie tandis que les noms de bornes restent inchangés. -->

Chaque composant se déclare sur une seule ligne :

```text
kind:ID "label" at (x, y) #color [options]
```

Les identifiants respectent la casse et deviennent chacun une clé dans la carte source. Toute option inconnue, répétée ou étrangère au type déclenche une erreur de compilation accompagnée de son numéro de ligne en base 1.

Depuis la 1.2, l’étiquette entre guillemets est facultative : `junction:JZ at (380, 360) #cyan` est une déclaration complète qui n’affiche que le repère. Une paire de guillemets vide reste une erreur, car une étiquette vide doit simplement être omise. Depuis la 1.5, un bloc peut fixer `labels="both|value|id|none"` par défaut pour la feuille, et toute déclaration non UML peut préciser `labels=both|value|id|none` et `label-pos=auto|top|bottom|left|right` (les types UML rejettent les deux). Depuis la 1.6, la grammaire complète lisible par machine (EBNF, GBNF, JSON IR Schema et descripteur des 96 commandes) s’exporte via `@schemd/core/grammar` et se consulte en direct sur [`/grammar`](/grammar). Depuis la 1.7, `parseSchematicFence` accepte `bounds`, `title`, `labels` et `standard="ieee|iec"` dans n’importe quel ordre tout en rejetant les attributs en double ; `standard="iec"` applique la norme IEC 60617 à chaque `resistor`, porte logique classique et (depuis la 1.9) `inductor` fixe sauf surcharge sur le composant (`[standard=ieee]`). Les inductances couplées et de transformateur à deux bornes restent en style IEEE et rejettent `standard=iec`.

`orientation` accepte exactement `right`, `down`, `left` ou `up`. Un composant qu’aucune rotation ne modifie, tel que `junction`, la rejette d’emblée. La rotation déplace toute la géométrie en bloc : corps, bornes, normales sortantes, rectangle de collision et couloirs de routage. Le vocabulaire ne tourne jamais : une diode verticale se câble toujours de `anode` vers `cathode`, et une source verticale conserve `positive` et `negative`. Pivoter un symbole ne force donc jamais à réécrire ses connexions.

```schemd bounds="800x720" title="Vertical Zener reference"
source:VS "9 V" at (380, 90) #emerald [type=voltage-dc orientation=down]
resistor:RZ "1.2 k\Omega" at (380, 240) #blue [orientation=down]
junction:JZ at (380, 360) #cyan
diode:DZ "4.7 V" at (380, 490) #rose [type=zener orientation=up]
port:REF "V_{ref}" at (660, 360) #emerald
ground:GZ at (380, 640) #slate

VS.positive -> RZ.in #purple [ortho]
RZ.out -> JZ.node #amber [ortho]
JZ.node -> DZ.cathode #rose [ortho]
JZ.node -> REF.in #emerald [ortho marker-end=arrow]
DZ.anode -> GZ.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=connections; eyebrow=02 / Fils; title=Reliez des bornes sémantiques et des domaines de signaux; example-title=Bus d’inversion à quatre voies; example-summary=Chaque voie doit croiser toutes les autres ; chaque réseau est routé une fois selon un ordre géométrique. -->

Une connexion unit deux bornes par une flèche :

```text
A.port -> B.port #color [options]
```

Un tracé est `line`, `bezier` ou `ortho`. Les domaines de signaux sont `electrical`, `digital`, `quantum` et `classical`. Un désaccord de largeur est rejeté avant la mise en page afin de ne jamais dessiner une erreur plausible.

`net=NAME` donne une identité commune à un groupe de segments. Les segments partageant exactement un même `component.port` fusionnent automatiquement, si bien que toutes les branches issues d’un `junction.node` forment un seul réseau. Un nom peut aussi relier des segments qui ne se touchent pas. Tous les segments d’un réseau doivent s’accorder sur le domaine et la largeur, et deux noms différents sur une même borne produisent une erreur. Un réseau sans nom reçoit une identité stable `$1`, `$2`, etc., dans l’ordre source, visible dans l’AST, la carte source et l’attribut `data-net-id` du SVG en mode `full`.

Un contact sur la page signifie toujours un contact électrique dans le circuit. Deux réseaux distincts ne se touchent jamais : à leur croisement, le segment vertical porte un pont. Les fils d’un même réseau qui se croisent forment un seul nœud et reçoivent un point. Les corps peuvent se toucher par un bord sans jamais se chevaucher. Un fil `line` ou `bezier` traversant la borne d’un autre composant est rejeté car il se lirait comme une connexion. La page [réseaux et jonctions](/docs/1.12/nets) détaille chaque règle.

Un bus d’inversion constitue le test le plus exigeant pour le routeur, car chaque voie doit croiser toutes les autres :

```schemd bounds="880x570" title="Four-lane reversal bus"
port:W0 "B_0" at (100, 110) #cyan [width=1]
port:W1 "D_1" at (100, 230) #blue [width=1]
port:W2 "D_2" at (100, 350) #amber [width=1]
port:W3 "D_3" at (100, 470) #emerald [width=1]
port:Z0 "Z_0" at (780, 470) #rose [width=1]
port:Z1 "Z_1" at (780, 350) #blue [width=1]
port:Z2 "Z_2" at (780, 230) #amber [width=1]
port:Z3 "Z_3" at (780, 110) #emerald [width=1]

W0.out -> Z0.in #purple [ortho digital net=R0]
W1.out -> Z1.in #purple [ortho digital net=R1]
W2.out -> Z2.in #amber [ortho digital net=R2]
W3.out -> Z3.in #emerald [ortho digital net=R3]
```

Chaque réseau est recherché une fois sur un treillis formé du pas des canaux et des coordonnées utiles. L’ordre de recherche provient des positions des bornes et jamais de l’ordre de déclaration, avec contact inter-réseaux interdit sur cette passe. Un réseau encore impossible à placer est posé à coût élevé ; les réseaux touchés sont ensuite arrachés puis reroutés avec un coût accru et une pénalité d’historique sur chaque case contestée. Tous les coûts étant entiers, le résultat est identique sur tous les moteurs JavaScript.

`compileSchematic` expose le travail du routeur dans `routing`. `attempts` compte les tours de négociation, `rippedUp` les fils retirés et `congestion` la charge de chaque cellule du treillis. Un bus contesté à douze fils se route dès la première passe en environ 0,74 ms à chaud. `routing.nudged` vaut toujours `false`, car le décalage de faisceaux de la 0.7 n’existe plus. L’[inspecteur](/inspector/1.7.0) affiche tout le rapport.

<!-- /schemd-section -->

<!-- schemd-section: id=options; eyebrow=03 / Validation; title=Utilisez des options de famille, jamais des attributs non typés; example-title=Pilote de moteur à broches nommées; example-summary=Chaque nom de broche devient une borne adressable sensible à la casse. -->

Les options sont vérifiées par nom selon le type auquel elles appartiennent. Les plus courantes sont `type`, `orientation`, `standard`, `core`, `dots`, `labels`, `label-pos`, `inputs`, `outputs`, `width`, `controls`, `targets`, `wires`, `parameter`, `phase`, `matrix`, `operator`, `control` et [`fit`](/docs/1.12/fit). L’[API des composants](/docs/1.12/component-reference) précise les options admises par chaque type. Il n’existe aucun sac d’attributs libre : une option mal orthographiée déclenche donc toujours une erreur de compilation plutôt qu’un schéma silencieusement erroné.

`ic` l’illustre idéalement : ses listes entre guillemets `left`, `right`, `top` et `bottom` deviennent chacune des bornes sensibles à la casse, et le boîtier s’agrandit automatiquement pour son côté le plus long :

```schemd bounds="960x540" title="Named-pin motor driver"
port:PWM1 "PWM_A" at (90, 130) #emerald
port:PWM2 "PWM_B" at (90, 250) #cyan
port:NSLP "enable" at (90, 370) #amber
ic:U5 "HBR" at (450, 250) #cyan [left="IN1,IN2,nSLEEP" right="OUT1,OUT2" bottom="GND"]
load:MOT "motor" at (790, 250) #emerald [type=motor orientation=down]
ground:DG "0 V" at (450, 460) #slate

PWM1.out -> U5.IN1 #purple [ortho]
PWM2.out -> U5.IN2 #blue [ortho]
NSLP.out -> U5.nSLEEP #amber [ortho]
U5.OUT1 -> MOT.in #emerald [ortho]
U5.OUT2 -> MOT.out #emerald [ortho]
U5.GND -> DG.in #slate [ortho]
```

Chaque fil désigne ici une broche réelle, de `U5.IN1` à `U5.GND`. Les noms génériques `in` et `out` continuent de cibler la première entrée et la première sortie disponibles lorsque le choix n’importe pas, ce qui reste rare sur un boîtier à broches nommées.

<!-- /schemd-section -->

<!-- schemd-section: id=trunks; eyebrow=04 / Arbres; title=Chaque réseau multi-bornes est un arbre; example-title=Lampes sur un même rail; example-summary=Trois lampes et un buzzer partagent une alimentation et un retour, chaque réseau étant tracé en arbre sans option particulière. -->

Un réseau qui dessert plusieurs bornes s’écrit toujours à raison d’une connexion par borne et se dessine automatiquement en arbre. La première connexion relie deux bornes ; chacune des suivantes se détache du conducteur le plus proche déjà tracé sur le réseau, avec un point de jonction au raccord. La géométrie décide du point de branchement, de sorte que réordonner les lignes ne change rien.

```schemd bounds="940x520" title="Lamps on one rail"
port:V24 "12 V" at (90, 110) #emerald
load:L1 "run" at (300, 260) #emerald [type=lamp orientation=down]
load:L2 "stop" at (470, 260) #emerald [type=lamp orientation=down]
load:L3 "trip" at (640, 260) #emerald [type=lamp orientation=down]
load:B4 "alarm" at (810, 260) #emerald [type=buzzer orientation=down]
ground:COM "0 V" at (120, 440) #slate

V24.out -> L1.in #purple [ortho]
V24.out -> L2.in #blue [ortho]
V24.out -> L3.in #blue [ortho]
V24.out -> B4.in #blue [ortho]
L1.out -> COM.in #emerald [ortho]
L2.out -> COM.in #emerald [ortho]
L3.out -> COM.in #emerald [ortho]
B4.out -> COM.in #emerald [ortho]
```

`trunk` reste analysé, validé et consigné dans `connection.trunk` afin que tout document 0.8 continue de compiler, mais le dessin n’en dépend plus. Lorsqu’une dérivation doit apparaître à un endroit précis, placez une `junction` : les fils qui la visent [s’y rejoignent directement](/docs/1.12/nets#junctions). Une connexion portant un marqueur à son extrémité conserve son trajet complet de borne à borne pour éviter qu’une pointe de flèche ne se pose sur une jonction.

<!-- /schemd-section -->

<!-- schemd-section: id=references; eyebrow=05 / Références; title=Indiquez une tension ou un courant -->

Une référence occupe sa propre ligne. Elle nomme une grandeur, puis deux bornes :

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

La première borne d’une tension est positive, et un courant pointe vers la seconde. Les deux bornes d’un courant doivent partager un composant ou une seule connexion. Les références n’ont aucun effet sur la netlist ; elles peuvent donc être ajoutées à un dessin terminé. [Tensions et courants](/docs/1.12/references) décrit chaque option.

<!-- /schemd-section -->
