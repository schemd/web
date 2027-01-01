<!-- schemd-doc: id=responsive-svg; label=SVG réactif; title=Adaptez la géométrie exacte sans décalage de mise en page; summary=Réservez le ratio d’aspect, préservez le viewBox et gardez les étiquettes et bornes tournées stables.; category=Concevoir des schémas; order=50 -->

<!-- schemd-section: id=intrinsic-sizing; eyebrow=01 / Mise en page; title=Réservez le canevas avant l’arrivée du SVG; example-title=Filtre passe-haut RC réactif -->

Le compilateur émet explicitement `width`, `height` et `viewBox`, permettant à une page de réserver l’espace exact du dessin avant même son arrivée. On applique le même `aspect-ratio` à l’hôte afin d’éviter tout décalage de mise en page. Parce que le diagramme est borné avant son analyse, la page connaît ses dimensions avant la lecture du premier tracé, et c’est ici que cette borne porte ses fruits.

```css
.schemd-frame {
	aspect-ratio: 840 / 380;
	contain: layout paint;
}
.schemd-frame > svg {
	display: block;
	inline-size: 100%;
	block-size: auto;
}
```

```schemd bounds="840x380" title="Responsive RC high-pass"
source:SRC5 "AC" at (80, 120) #emerald [type=voltage-ac]
capacitor:CS5 "68 nF" at (280, 120) #blue
junction:JN5 at (460, 120) #cyan
resistor:RS5 "R" at (460, 240) #amber [orientation=down]
port:VO5 "out" at (720, 120) #emerald

SRC5.positive -> CS5.in #purple [ortho]
CS5.out -> JN5.node #purple [ortho]
JN5.node -> RS5.in #amber [ortho]
JN5.node -> VO5.in #emerald [ortho]
```

Les étiquettes sont émises en dehors du groupe vectoriel tourné. Le texte reste donc toujours droit quelle que soit la largeur d’écran, et les zones de contact des bornes en mode `full` demeurent alignées avec leurs terminaux. La mise à l’échelle change la taille ; le contenu reste fixe.

<!-- /schemd-section -->

<!-- schemd-section: id=containment; eyebrow=02 / Performance; title=Isolez les repeintures coûteuses de l’hôte; example-title=Circuit sonore compact -->

Une longue galerie tire parti de `content-visibility: auto`, avec `contain-intrinsic-size` en espace réservé. Il ne faut jamais animer une chaîne `d` SVG pour déplacer un panneau ; appliquez plutôt une transformation ou un fondu au conteneur. Animer un chemin force un calcul géométrique à chaque image pour un mouvement étranger à la géométrie.

```schemd bounds="700x280" title="Compact tone circuit"
logic:LO5 "0" at (90, 120) #blue [type=low]
buffer:IV5 "NOT" at (330, 120) #purple [type=schmitt-inverter]
load:SP5 "speaker" at (590, 120) #amber [type=speaker]

LO5.out -> IV5.in1 #cyan [digital line]
IV5.out1 -> SP5.in #emerald [line]
```

<!-- /schemd-section -->
