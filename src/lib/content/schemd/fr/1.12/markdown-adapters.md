<!-- schemd-doc: id=markdown-adapters; label=Pipelines Markdown; title=Ne compilez que les blocs schemd canoniques; summary=Laissez l’analyse du texte à l’hôte et compilez les blocs schemd bornés avec des diagnostics exacts.; category=Connecter les outils; order=90 -->

<!-- schemd-section: id=fences; eyebrow=01 / Markdown; title=Analysez la chaîne d’information avant le corps; example-title=Exemple d’adaptateur Markdown -->

La chaîne d’information est transmise à `parseSchematicFence` avant même de lire le corps du bloc. Lorsqu’elle renvoie `undefined`, le bloc appartient à un autre langage et retourne directement à l’analyseur hôte. Sinon, le corps est compilé et `SchematicSyntaxError.line` est signalé. Ignorer silencieusement un exemple cassé reviendrait simplement à le publier.

```ts
const fence = parseSchematicFence(token.info);
if (!fence) return next(token);
return compileSchematic(token.text, { ...fence, mode: 'default' }).svg;
```

```schemd bounds="780x480" title="Markdown adapter fixture"
source:VZ "5 V" at (80, 170) #emerald [type=voltage-dc orientation=up]
resistor:RLDR "LDR" at (300, 90) #amber [type=ldr]
junction:NL at (500, 90) #cyan
resistor:RFX "68 k\Omega" at (500, 230) #amber [orientation=down]
port:LUX "to ADC" at (680, 90) #emerald
ground:GL "0 V" at (500, 400) #slate

VZ.positive -> RLDR.in #purple [ortho]
RLDR.out -> NL.node #purple [ortho]
NL.node -> RFX.in #cyan [ortho]
NL.node -> LUX.in #emerald [ortho marker-end=arrow]
RFX.out -> GL.in #slate [ortho]
VZ.negative -> GL.in #slate [ortho]
```

Ce site compile chaque bloc versionné dans sa propre suite de tests, ce qui évite qu’un exemple de documentation ne devienne purement décoratif. Chaque ligne de documentation conserve ses propres exemples. Une syntaxe plus récente n’est jamais rétroportée sur une ligne antérieure : seules les pages 1.2 et 1.3 omettent donc les étiquettes.

<!-- /schemd-section -->
