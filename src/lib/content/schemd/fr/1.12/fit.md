<!-- schemd-doc: id=fit; label=Ajustement aux fils; title=Laissez un composant adapter sa hauteur à ses fils; summary=fit=wires aligne les rails d’une porte ou les broches d’un bloc sur les bornes câblées afin que les fils droits restent droits.; category=Concevoir des schémas; order=23 -->

<!-- schemd-section: id=idea; eyebrow=01 / Principe; title=Cessez de couder des fils pour un pas fixe; example-title=Codeur à répétition ajusté; example-summary=Deux portes CNOT dont les rails reposent directement sur les qubits reliés. -->

Un bloc comportant plusieurs bornes sur un même côté possède un pas fixe. Les rails d’un CNOT sont espacés de 18 unités et un circuit intégré répartit ses broches uniformément le long de son corps. Qubits et bus étant rarement espacés de 18 unités, chaque fil devait se couder à l’entrée puis de nouveau à la sortie.

`fit=wires` inverse ce comportement. Sur un composant ainsi déclaré, chaque borne adopte la hauteur de la borne à laquelle elle est reliée. Le composant se centre entre elles et son corps s’agrandit pour les accueillir : les fils arrivent donc droits.

```schemd bounds="900x420" title="Repetition encoder, fitted"
prepare:A1 "|0\rangle" at (80, 100) #emerald
prepare:DQ "|+\rangle" at (80, 220) #cyan
prepare:A2 "|0\rangle" at (80, 340) #blue
cnot:EA at (380, 160) #purple [fit=wires]
cnot:EB at (580, 280) #purple [fit=wires]
port:Q1 "q_1" at (800, 100) #emerald
port:Q0 "q_0" at (800, 220) #emerald
port:Q2 "q_2" at (800, 340) #emerald

DQ.out -> EA.in1 #amber [ortho]
A1.out -> EA.in2 #blue [ortho]
EA.out2 -> Q1.in #purple [ortho]
EA.out1 -> EB.in1 #purple [ortho]
A2.out -> EB.in2 #blue [ortho]
EB.out1 -> Q0.in #purple [ortho]
EB.out2 -> Q2.in #purple [ortho]
```

Les deux portes CNOT copient le qubit de données `DQ` sur un ancilla, répartissant un bit logique sur trois qubits. Un document n’utilisant jamais `fit=wires` compile exactement aux mêmes octets qu’en version 1.0.

<!-- /schemd-section -->

<!-- schemd-section: id=what; eyebrow=02 / Ce qui s’aligne; title=Rails sur les portes, broches sur les blocs; example-title=Bloc oracle à deux bits; example-summary=Un circuit intégré dont trois entrées reposent sur trois sorties Hadamard. -->

Deux familles acceptent cette option :

| Composant                                                                     | Ce qui suit les fils                                                                                      |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `cnot`, `cz`, `cphase`, `toffoli`, `controlled`, `swap`, `barrier`, `delay`   | un rail par qubit, d’après le fil en entrée ou celui en sortie lorsque l’entrée n’est pas reliée          |
| `ic` et blocs numériques (`mux`, `register`, `counter`, `flipflop` et autres) | les bornes gauches et droites dans leur ordre de déclaration ; les bornes hautes et basses ne bougent pas |

Les rails d’une porte quantique peuvent apparaître dans n’importe quel ordre. Un CNOT dont le contrôle se trouve sous la cible ne demande rien de spécial, et ses deux bornes verticales continuent de pointer en sens opposés. Les broches d’un bloc conservent leur ordre de déclaration de haut en bas, et le corps ne descend jamais sous sa hauteur habituelle.

```schemd bounds="920x450" title="Two-bit oracle block"
prepare:XA "|0\rangle" at (80, 110) #emerald
prepare:XB "|0\rangle" at (80, 230) #cyan
prepare:TG "|-\rangle" at (80, 350) #blue
hadamard:HA at (230, 110) #cyan
hadamard:HB at (230, 230) #cyan
hadamard:HT at (230, 350) #cyan
ic:UG "U_{g}" at (500, 230) #purple [left="a,b,t" right="ao,bo,to" fit=wires]
measure:MA at (800, 110) #emerald
measure:MB at (800, 230) #emerald

XA.out -> HA.in #amber [ortho]
XB.out -> HB.in #blue [ortho]
TG.out -> HT.in #blue [ortho]
HA.out -> UG.a #amber [ortho]
HB.out -> UG.b #amber [ortho]
HT.out -> UG.t #amber [ortho]
UG.ao -> MA.in #purple [ortho]
UG.bo -> MB.in #purple [ortho]
```

La broche non câblée `to` est espacée de sa voisine câblée selon le pas normal du bloc. Un composant sans fil sur ses bornes ajustables garde sa forme habituelle : on peut donc écrire `fit=wires` avant même de tracer ses connexions. Les portes Hadamard et mesures omettent ici leurs étiquettes, car leurs symboles parlent d’eux-mêmes.

<!-- /schemd-section -->

<!-- schemd-section: id=rules; eyebrow=03 / Déterminisme; title=Résolu de gauche à droite, jamais selon l’ordre du fichier; example-title=Contrôle sous la cible; example-summary=Le rail de contrôle se place sous la cible sans syntaxe supplémentaire. -->

L’ajustement est purement arithmétique et n’implique aucune recherche. Ses règles sont brèves :

- Les composants ajustés se stabilisent de gauche à droite, puis de haut en bas, puis par identifiant. Chacun ne lit que les composants déjà stabilisés, si bien qu’une chaîne de portes s’ajuste depuis la première. Dans la figure du codeur, `EB` lit le rail déjà ajusté de `EA`.
- Une borne reliée à plusieurs composants suit le plus proche, puis le plus haut, puis le premier par nom.
- Le centre du composant est dérivé à mi-distance de ses bornes câblées extrêmes : le `y` déclaré ne compte que tant qu’aucun fil n’est présent.
- Le placement s’exécute en premier. Un composant placé relativement à un composant ajusté est mesuré d’après sa forme initiale ; prévoyez donc assez d’espace pour sa croissance ou placez ses voisins avec `at (x, y)`.

Réordonner les lignes d’un document ne modifie jamais le dessin.

```schemd bounds="840x400" title="Control under the target"
prepare:TQ "|0\rangle" at (90, 110) #emerald
prepare:CQ "|1\rangle" at (90, 300) #cyan
cnot:CB at (420, 205) #purple [fit=wires]
port:TOUT "target out" at (740, 110) #emerald
port:COUT "control" at (740, 300) #emerald

CQ.out -> CB.in1 #amber [ortho]
TQ.out -> CB.in2 #blue [ortho]
CB.out1 -> COUT.in #purple [ortho]
CB.out2 -> TOUT.in #purple [ortho]
```

Le composant compilé enregistre les positions de ses bornes en décalages depuis son centre : `rails` pour une porte ajustée et `rows` pour un bloc ajusté. Le balisage en mode `full` porte `data-fit="wires"`, que [`parseSchematicSvg`](/docs/1.12/reading-back) relit en `[fit=wires]`.

<!-- /schemd-section -->

<!-- schemd-section: id=limits; eyebrow=04 / Cas impossibles; title=Un ajustement impossible précise ce qui fonctionnerait; example-title=Aligné sur sa seconde entrée; example-summary=Une porte placée pour que sa propre borne in2 soit au niveau de la diode. -->

Deux bornes doivent arriver à au moins 16 unités d’écart, et les bornes d’un bloc doivent arriver dans l’ordre de déclaration des broches. Sinon, le diagnostic nomme la borne et donne une hauteur valide :

| Cas écrit                                         | Message signalé                                                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Deux broches alimentées à 10 unités d’écart       | `U1 cannot line up q with its wire: it arrives 10 units below p's, and pins need at least 16. Move the wire on q to y >= 216, or remove fit=wires.`                            |
| Broches alimentées dans le mauvais ordre          | `U1 cannot line up i1 with its wire: it arrives at y=100, above i0's at y=200, but i1 sits below i0 on U1's left side. Swap the wires, reorder the pins, or remove fit=wires.` |
| `fit=wires` combiné à `orientation`               | `fit=wires lines terminals up with their wires vertically; remove orientation or fit.`                                                                                         |
| `fit=wires` sur un composant à une borne par côté | `Option fit is not supported for measure; it lines up the rails of a gate that spans several qubits.`                                                                          |

L’ajustement cible les composants qui couvrent plusieurs fils. Un composant n’ayant qu’une borne par côté s’aligne directement sur cette borne : un alignement écrit `at PORT` positionne la borne du composant au niveau de la référence, là où un alignement simple utilise le centre. La page [placement](/docs/1.12/placement#terminals) détaille ce mécanisme.

```schemd bounds="800x360" title="Lined up by its second input"
port:SRC "IN" at (90, 200) #emerald
diode:DF "clip" right-of SRC by 110 #rose
xor:GQ "XOR" right-of DF by 110 aligned-y with DF.cathode at in2 #purple [inputs=2]
port:QX "Y" right-of GQ by 110 #emerald

SRC.out -> DF.anode #amber [ortho]
DF.cathode -> GQ.in2 #purple [ortho]
GQ.out1 -> QX.in #purple [ortho]
```

<!-- /schemd-section -->
