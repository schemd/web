<!-- schemd-doc: id=integrations; label=Interaction; title=Déléguez l’interaction depuis une seule racine SVG; summary=Exploitez les attributs sémantiques du mode complet sans régénérer le schéma à chaque changement d’état.; category=Exporter le rendu; order=70 -->

<!-- schemd-section: id=delegation; eyebrow=01 / Événements; title=Écoutez une fois et modifiez les classes d’état; example-title=Chemin numérique prêt à être sondé -->

Un diagramme est compilé une seule fois en mode `full`, puis l’interaction est déléguée. Un unique écouteur sur l’hôte résout `event.target.closest('[data-node-id], [data-wire-source], [data-port-id]')`, ce qui constitue toute la couche d’interaction. Une simulation bascule des classes ou des propriétés personnalisées sur l’élément trouvé. Rien n’est recompilé. L’état applicatif vit en dehors du SVG, et recompiler la même source reste déterministe, si bien que le dessin peut être traité comme jetable.

```schemd bounds="860x340" title="A digital path ready for probing"
port:GNT "GNT" at (80, 130) #emerald
clock:BCK "CLK_0" at (80, 270) #amber
and:ARB4 "AND" at (350, 130) #cyan [inputs=2]
testpoint:TPD at (590, 130) #purple
port:VALID at (790, 130) #emerald

GNT.out -> ARB4.in1 #blue [digital ortho]
BCK.out -> ARB4.in2 #blue [digital ortho]
ARB4.out1 -> TPD.node #blue [digital ortho]
TPD.node -> VALID.in #emerald [digital ortho]
```

La correspondance entre la source et le vecteur s’appuie sur les numéros de ligne en base 1 fournis par le compilateur lui-même. Aucun second analyseur n’est nécessaire. La réponse contient déjà la carte source faisant autorité, et un second analyseur finirait tôt ou tard par diverger.

<!-- /schemd-section -->

<!-- schemd-section: id=accessibility; eyebrow=02 / Accessibilité; title=Maintenez des parcours équivalents au pointeur et au clavier; example-title=Chaîne de mesure aux noms complets -->

Les nœuds et les bornes portent des libellés stables dans le SVG généré, mais cela ne couvre que ce que le compilateur émet. Tout ce qu’un hôte ajoute autour doit également offrir une équivalence complète : boutons sémantiques, états `aria-pressed` et `aria-expanded` exacts, focus visible et activation clavier pour chaque action accessible au pointeur.

```schemd bounds="760x320" title="A measurement path with full names"
prepare:QT "|+\rangle" at (80, 130) #emerald
tgate:TT at (300, 130) #cyan
qgate:PT "P" at (520, 130) #purple [parameter="\pi/4"]
measure:MT "M_z" at (700, 130) #emerald

QT.out -> TT.in #amber [quantum line]
TT.out -> PT.in #purple [quantum line]
PT.out -> MT.in #purple [quantum line]
```

Un composant déclaré sans étiquette conserve un nom accessible complet en mode `full`, tel que `TT, tgate`, sans aucun champ vide.

<!-- /schemd-section -->
