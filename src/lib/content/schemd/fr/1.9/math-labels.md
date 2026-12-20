<!-- schemd-doc: id=math-labels; label=Étiquettes mathématiques; title=Gardez les notations techniques nettes; summary=Contrôlez la visibilité et le placement des étiquettes, et rendez 96 commandes mathématiques intégrées avec texte droit et espacements sans passe de mesure navigateur.; category=Concevoir des schémas; order=30 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- These examples demonstrate label typography and placement, not connectivity. -->

<!-- schemd-section: id=scripts; eyebrow=01 / Texte; title=Composez indices, exposants et symboles sans dérive de ligne de base; example-title=Notations mathématiques toujours droites -->

schemd ne nécessite aucun moteur TeX, mais ses étiquettes se lisent comme une véritable notation d’ingénierie. Les indices `_` et exposants `^` groupés s’imbriquent. Depuis la version 1.5.0, la table intégrée passe de 23 à 96 commandes : les 49 commandes grecques (25 minuscules dont `\varsigma` et 24 majuscules, en omettant `U+03A2` non attribué, générées par décalage Unicode) ainsi que 35 commandes supplémentaires d’ingénierie, de physique, de quantique et de logique dont `\varepsilon`, `\varphi`, `\ohm`, `\div`, `\mp`, `\circ`, `\degree`, `\leq`, `\geq`, `\ne`, `\approx`, `\propto`, `\equiv`, `\sim`, `\otimes`, `\dagger`, `\angle`, `\parallel`, `\perp`, `\partial`, `\nabla`, `\sum`, `\int`, `\prod`, `\neg`, `\land`, `\lor`, `\hbar`, `\ell`, `\to`, `\leftarrow`, `\leftrightarrow`, `\Rightarrow`, `\dots` et `\ldots`.

Les enveloppes de texte droit (`\text{...}`, `\mathrm{...}` et `\rm{...}`) retirent leur nom de commande en ligne ainsi que juste après `_` ou `^` (comme `V_\text{in}` et `R_{\mathrm{th}}`). Les échappements d’espacement mathématique (`\,`, `\;`, `\:`, et `\ `) se traduisent en espaces. Chaque élément `tspan` généré porte une correction explicite de ligne de base, de sorte que le texte suivant un indice ou exposant imbriqué retrouve la ligne de base parente sans dériver. La rotation s’arrête au vecteur : l’étiquette reste en dehors du groupe tourné et demeure droite.

```schemd bounds="940x340" title="Math that stays upright"
source:V9 "V_\text{in}\,\varepsilon" at (110, 150) #emerald [type=current-dc]
resistor:R9 "4.7\,\text{k}\ohm" at (350, 150) #amber [orientation=down]
qgate:Q9 "R_{\mathrm{th}}" at (590, 150) #purple [parameter="\hbar\omega" phase="e^{-i\varphi t}"]
port:O9 "\langle\psi\otimes\phi\rangle" at (820, 150) #emerald
```

La largeur est mesurée depuis une table et jamais par le navigateur, sans charger de fichier de police. Le compilateur embarque les chasses d’Arial — partagées par Helvetica, Liberation Sans et Arimo — et déclare cette pile comme police SVG par défaut. En 1.5.0, la table compacte d’avances passe de 19 à 38 glyphes larges et étroits stockés sur un octet ASCII (`charCode - 24`). Le texte n’est comprimé via `textLength` que s’il risque de déborder, et il n’est jamais étiré. Une étiquette longue agrandit les bornes du composant avant la vérification du placement, ce qui permet de fonctionner sans `getBBox()`, indisponible côté serveur. Une page dont le CSS impose une police plus large sur le SVG verra toutefois les étiquettes dépasser l’espace mesuré pour elles.

<!-- /schemd-section -->

<!-- schemd-section: id=label-control; eyebrow=02 / Étiquettes; title=Contrôlez la visibilité et le placement par feuille ou par composant; example-title=Visibilité sélective et ancrages latéraux -->

Une étiquette peut toujours être omise pour n’afficher que le repère du composant. Depuis la version 1.5.0, vous pouvez également définir `labels` sur le bloc (`schemd ... labels="value"`, ou `labels` dans les options du compilateur) et surcharger `labels` et `label-pos` sur tout composant non UML :

- `labels=both|value|id|none` contrôle l’affichage du repère et de la valeur, de la valeur seule, du repère seul, ou d’aucun texte.
- `label-pos=auto|top|bottom|left|right` conserve la répartition par défaut (`auto`) ou place la pile de texte visible au-dessus, au-dessous, ancrée à gauche (`text-anchor:end`) ou ancrée à droite (`text-anchor:start`).

Les types UML rejettent ces deux options. Les tuples de valeurs à l’exécution (`SCHEMATIC_LABEL_MODES`, `SCHEMATIC_LABEL_POSITIONS`) et les types TypeScript (`SchematicLabelMode`, `SchematicLabelPosition`) sont exportés depuis `@schemd/core` et `@schemd/core/types`, et `@schemd/core/schema` liste les deux options pour chaque type non UML. Les textes masqués évitent la mesure de largeur, ne réservent aucun dégagement d’obstacle au routeur, resserrent les feuilles `bounds="auto"` et n’émettent aucun élément `<text>`.

```schemd title="Selective visibility and side anchors" labels="value"
resistor:RL1 "4.7\,\text{k}\ohm" at (140, 150) #blue [labels=both label-pos=top]
capacitor:CL1 "33\,nF" at (360, 150) #cyan [label-pos=bottom]
inductor:LL1 "10\,\mu H" at (590, 150) #purple [labels=id label-pos=left]
diode:DL1 "1N914" at (800, 150) #rose [labels=none]
```

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=03 / Quantique; title=Exploitez des rangées soignées pour les portes personnalisées; example-title=Une porte personnalisée portant sa matrice -->

`qgate` constitue l’échappatoire dédiée et partage exactement l’enveloppe de `hadamard` : mêmes longueurs de sorties, rayon d’angle, gestion du focus et bornes. Ses lignes `parameter`, `phase` et `matrix` agrandissent le corps par incréments fixes. Un opérateur personnalisé peut donc transporter sa propre définition tout en restant un composant de même nature.

```schemd bounds="860x320" title="A custom gate that carries its matrix"
prepare:PH "|1\rangle" at (80, 130) #blue
rz:RZ9 "R_z" at (270, 130) #cyan [parameter="\theta"]
qgate:UH "U^\dagger" at (480, 130) #purple [parameter="\lambda,\,\varphi" matrix="[p,q;r,s]"]
measure:MH "M_{Z0}" at (700, 130) #emerald

PH.out -> RZ9.in #blue [quantum line]
RZ9.out -> UH.in #cyan [quantum line]
UH.out -> MH.in #purple [quantum line]
```

<!-- /schemd-section -->
