<!-- schemd-doc: id=framework-adapters; label=Frameworks UI; title=Gardez le compilateur à une frontière serveur de confiance; summary=Générez une chaîne SVG déterministe dans Svelte, React, Vue, Angular ou un pipeline de build.; category=Connecter les outils; order=80 -->

<!-- schemd-section: id=server-boundary; eyebrow=01 / Hôte; title=Compilez en dehors de l’état réactif des composants; example-title=Source indépendante du framework -->

Le contrat tient en une phrase : prenez le code source et un bloc validé, appelez `compileSchematic`, puis montez le résultat de confiance. Un hôte ne doit jamais importer d’implémentation du DOM ni recompiler à cause d’un changement d’état d’interface sans rapport. Le compilateur est une fonction pure de la source et du bloc. Le traiter comme tel garde chaque composant léger.

```ts
export function renderDiagram(source: string) {
	return compileSchematic(source, {
		bounds: { width: 760, height: 340 },
		title: 'Framework-neutral source',
		mode: 'embedded-css'
	}).svg;
}
```

```schemd bounds="760x340" title="Framework-neutral source"
source:CELL5 "1.5 V" at (80, 130) #emerald [type=battery]
resistor:RL5 "100 \Omega" at (330, 130) #amber
diode:RDY "ready" at (580, 130) #emerald [type=led]
ground:G5 at (580, 260) #slate

CELL5.positive -> RL5.in #purple [ortho]
RL5.out -> RDY.anode #purple [ortho]
RDY.cathode -> G5.in #slate [ortho]
```

Dans Svelte, le SVG est dérivé uniquement de la source et du bloc, tandis que React mémoïse sur ces deux mêmes valeurs afin qu’un nouveau rendu avec des entrées identiques ne coûte rien. Vue et Angular passent la chaîne à travers leur frontière pour HTML de confiance. Cette frontière est réservée exclusivement à la sortie du compilateur : aucun HTML arbitraire fourni par un utilisateur ne doit y transiter.

<!-- /schemd-section -->
