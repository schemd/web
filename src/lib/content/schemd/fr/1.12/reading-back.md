<!-- schemd-doc: id=reading-back; label=Relire la sortie; title=Relisez un schéma compilé; summary=Un résumé textuel de la géométrie et la récupération des déclarations depuis le SVG lui-même.; category=Exporter le rendu; order=75 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

<!-- schemd-section: id=snapshot; eyebrow=01 / Empreinte; title=Révisez la géométrie en texte, pas uniquement en image; example-title=Le schéma résumé; example-summary=Cinq composants et quatre pistes, dans l’ordre source. -->

Les références pixel montrent si un dessin s’affiche correctement, ce que seul un navigateur peut trancher, mais elles montrent mal ce qui a bougé : un sommet décalé apparaît comme une tache rouge et impose d’ouvrir deux images côte à côte.

`snapshotSchematic` répond à cette seconde question en texte brut :

```ts
import { snapshotSchematic } from '@schemd/core/snapshot';

const digest = snapshotSchematic(document, fence);
```

Pour la figure ci-contre, le résumé commence ainsi :

```text
schemd-snapshot 1
bounds 900x560
component RB resistor rect=(284.000,110.000,92.000,82.000) at=(330.000,150.000) color=token:amber
component CB capacitor rect=(535.540,256.000,48.920,130.000) at=(560.000,320.000) orient=down color=token:purple
trace VB.positive->RB.in curve=ortho markers=none/none color=token:blue net=$1 vertices=[(152.000,150.000),(288.000,150.000)]
```

Il énumère chaque rectangle et chaque sommet dans l’ordre source, avec les trois décimales utilisées par le rédacteur SVG. Versionné comme fixture, il transforme un changement de routage en revue des quelques coordonnées réellement déplacées.

Deux détails comptent. L’en-tête `schemd-snapshot 1` indique la version du format : une fixture versionnée survit au code qui l’a écrite, et sans cette ligne une évolution ultérieure créerait un diff sur tous les instantanés à la fois. L’orientation n’apparaît aussi que lorsqu’elle figurait dans la déclaration, car un composant sans orientation diffère d’un composant déclarant sa direction canonique.

Un résumé ne remplace pas un moteur de rendu : il ne montre ni une flèche disparue ni une collision d’étiquette, raisons pour lesquelles le compilateur conserve ses références Chromium pour ces cas.

```schemd bounds="900x560" title="The digested diagram"
source:VB "5 V" at (110, 150) #emerald [type=voltage-dc]
resistor:RB "4.7 k\Omega" at (330, 150) #amber
junction:NB at (560, 150) #emerald
capacitor:CB "68 \mu F" at (560, 320) #purple [type=polarized orientation=down]
ground:GB "0 V" at (560, 470) #slate

VB.positive -> RB.in #blue [ortho]
RB.out -> NB.node #amber [ortho]
NB.node -> CB.in #purple [ortho]
CB.out -> GB.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=recover; eyebrow=02 / Récupération; title=La sortie peut être relue; example-title=Ce qui revient; example-summary=Placement, couleurs, courbe et topologie survivent, tout comme fit=wires et l’absence d’étiquette du CNOT ajusté. -->

Le mode `full` inscrit déjà de nombreuses informations dans le balisage. Chaque groupe de nœud porte son identifiant, type, étiquette, ligne source et orientation, une translation et un jeton de couleur. Chaque groupe de fil porte ses extrémités, son réseau, son domaine de signal et sa largeur de bus. L’essentiel d’une déclaration figure donc déjà dans le SVG.

```ts
import { parseSchematicSvg } from '@schemd/core/decompile';

const { components, connections, source, lost } = parseSchematicSvg(svg);
```

Il s’agit d’un lecteur borné parcourant les attributs émis par le moteur de rendu, et non d’un parseur XML générique, car seules les sorties de ce compilateur doivent être prises en charge. Il rejette les sorties `default` ou `embedded-css`, dépourvues de crochets.

L’identifiant, le type, l’étiquette, les coordonnées, l’orientation et la couleur de chaque composant survivent. L’attribut `data-fit` restitue `fit=wires` ainsi que la position ajustée afin qu’une recompilation retrouve le même emplacement. Un composant sans étiquette revient sans étiquette : le CNOT de la figure est récupéré sous la forme `cnot:RQ at (440, 220) #purple [fit=wires]`. Chaque connexion conserve extrémités, courbe, couleur, marqueurs, largeur de bus et domaine de signal ; `data-wire-trunk` revient en `trunk: true`. Chaque réseau se dessinant en arbre dans tous les cas, le source récupéré recompile au même dessin. Les [références](/docs/1.12/references) de tension et de courant reviennent dans `annotations` avec leur grandeur, leurs bornes, leur étiquette, leur couleur, leur côté et leur style ou position.

Un [sous-circuit](/docs/1.12/subcircuits) ne survit pas en tant que bloc : le SVG ne contient que les composants aplatis (`U1_RT`, `U1_RB`, sans `divider:U1`), sans rien simuler. La courbe est déduite du chemin tracé : seul `bezier` émet `C`, tandis que `ortho` progresse par pas `H` et `V`.

```schemd bounds="880x440" title="What comes back"
prepare:RB0 "|0\rangle" at (120, 140) #emerald
prepare:RB1 "|1\rangle" at (120, 300) #cyan
cnot:RQ at (440, 220) #purple [fit=wires]
port:RO0 "q_0" at (760, 140) #emerald
port:RO1 "y" at (760, 300) #emerald

RB0.out -> RQ.in1 #amber [ortho]
RB1.out -> RQ.in2 #cyan [ortho]
RQ.out1 -> RO0.in #purple [ortho]
RQ.out2 -> RO1.in #purple [ortho marker-end=arrow]
```

<!-- /schemd-section -->

<!-- schemd-section: id=lost; eyebrow=03 / Honnêteté; title=Ce qui ne revient pas est nommé explicitement; example-title=Une variante qui ne revient pas; example-summary=Les deux portent `data-node-kind="diode"` dans le balisage. -->

La récupération est partielle et signale exactement ce qui manque. Les options de famille comme `type=` ou `variant=` ne sont inscrites nulle part dans des attributs exploitables et ne subsistent que sous forme de texte dans `aria-label`. Une diode récupérée redevient donc une diode standard même si elle avait été déclarée en Schottky.

```ts
recovery.lost;
// [{ code: 'component-variant', detail: 'Family options such as type= …' }, …]
```

Il n’y a volontairement aucun drapeau `fidelity: 'exact'` à côté de cette liste : tout document contenant un composant perd quelque chose, et un indicateur à valeur unique n’apporterait rien. La liste indique exactement ce qui a été perdu.

Les entrées mal formées suivent la même discipline : tout groupe auquel il manque une donnée toujours écrite par le mode `full` est ignoré. Inventer une étiquette, une ligne source ou une courbe sur un balisage retouché après compilation injecterait une déclaration fictive dans le source récupéré, ce qui vaut moins que d’admettre l’impossibilité de relire le groupe.

Le résultat constitue un compte rendu fidèle de la topologie, du placement et des couleurs, sans promettre de reproduire les octets d’origine. Les tests du compilateur verrouillent cette garantie honnête : le source récupéré recompile à la même topologie et au même placement, et forme un point fixe de récupération.

```schemd bounds="820x360" title="A variant that does not come back"
diode:DS1 "1N4007" at (250, 180) #blue
diode:DS2 "schottky" right-of DS1 by 200 #rose [type=schottky]

DS1.cathode -> DS2.anode #purple [line]
```

<!-- /schemd-section -->

<!-- schemd-section: id=formatting; eyebrow=04 / Formatage; title=Émettez du DSL canonique et patchez la source en sécurité; example-title=Coordonnées d’ébauche matérialisées; example-summary=Un circuit dont les placements d’ébauche peuvent être figés en coordonnées explicites ou modifiés via des éditions typées. -->

Lorsque vous disposez déjà d’un `SchematicDocument` validé (plutôt que de le reconstruire depuis un SVG), **1.6.0** ajoute `@schemd/core/format` (`2,934 B` gzip) pour sérialiser canoniquement les déclarations, figer les placements d’ébauche ou relatifs et appliquer des retouches ciblées sans remplacement de chaînes fragile :

```ts
import { compileSchematic } from '@schemd/core';
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource
} from '@schemd/core/format';

const compiled = compileSchematic(source, { bounds: 'auto', title: 'Bias network' });
const canonical = formatSchematicDocument(compiled.document);
const frozen = materializePlacements(source, compiled.placements, { includeRelative: true });
const patched = patchSchematicSource(frozen, [
	{ op: 'set-option', id: 'RB1', key: 'label-pos', value: 'right' }
]);
```

`materializePlacements` laisse intacts les coordonnées `at (x, y)` explicites, les commentaires et la mise en forme tout en remplaçant les positions omises (et éventuellement relatives) par leurs coordonnées résolues. `patchSchematicSource` prend en charge `add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection` et `remove-connection`. L’[étape Format de l’inspecteur](/inspector/1.6.0) et `POST /api/format` exposent ces trois opérations.

```schemd title="Materialized draft coordinates"
power:VCC "3.3 V" at (260, 80) #rose [type=vcc label-pos=top]
resistor:RB1 "47 k\Omega" at (260, 210) #blue [orientation=down label-pos=right]
junction:VB at (260, 330) #cyan [labels=none]
resistor:RB2 "10 k\Omega" at (260, 460) #amber [orientation=down label-pos=right]
ground:GB at (260, 580) #blue [labels=none]
port:BIAS "V_\text{bias}" at (480, 330) #emerald [label-pos=right]

VCC.in -> RB1.in #purple [ortho]
RB1.out -> VB.node #purple [ortho]
VB.node -> RB2.in #cyan [ortho]
RB2.out -> GB.in #slate [ortho]
VB.node -> BIAS.in #emerald [ortho marker-end=arrow]
```

<!-- /schemd-section -->
