<!-- schemd-doc: id=diagnostics; label=Diagnostics; title=Voyez tous les problèmes en une seule passe; summary=diagnoseSchematic signale tous les problèmes d’un document en un seul appel, chacun avec sa ligne, sa plage de colonnes et un code stable.; category=Concevoir des schémas; order=47 -->

<!-- schemd-section: id=all-at-once; eyebrow=01 / Rapport; title=Chaque problème, dans l’ordre source; example-title=Le filtre passe-haut corrigé; example-summary=Le document ci-dessous une fois les deux diagnostics résolus. -->

`compileSchematic` s’arrête au premier problème, car un compilateur qui relève une erreur ne peut dessiner le document. Un éditeur a besoin de toutes les erreurs d’un coup, chacune pointant vers les caractères exacts à souligner : c’est le rôle de `diagnoseSchematic`.

```ts
import { diagnoseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="760x420" title="Filter"')!;
const diagnostics = diagnoseSchematic(source, fence);
// [{ code, message, line, column, endColumn, severity }, …]
```

Elle ne lève d’exception que pour des arguments qui ne sont pas un document. Pour toute anomalie interne au document, elle renvoie une liste dans l’ordre source, et une liste vide garantit que le document compile. Pour le source suivant :

```text
source:VAC "V_{ac}" at (90, 170) #blue [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan [rating=50V]
resistor:R4 "10 k\Omega" below C9 by 80 #amber [orientation=down]
```

les deux problèmes reviennent ensemble, chacun avec les colonnes du jeton fautif :

```text
2:37–55  option     Option rating is not supported.
3:32–34  placement  R4 is placed relative to C9, which the document never declares.
                    Declare C9 anywhere in the document, or place R4 with at (x, y).
```

Les colonnes sont en base 1 et `endColumn` est exclusif : `line.slice(column - 1, endColumn - 1)` correspond donc exactement au texte incriminé. Sur la ligne 2, il s’agit de la fin de déclaration `#cyan [rating=50V]` contenant l’option invalide, et sur la ligne 3 de `C9`. Chaque message précise comment corriger ce qu’il signale en plus d’expliquer l’erreur.

```schemd bounds="760x600" title="The corrected high-pass filter"
source:VAC "V_{ac}" at (90, 170) #emerald [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan
resistor:R4 "10 k\Omega" below C4 by 80 #amber [orientation=down]
ground:G4 "0 V" below R4 by 20 aligned-x with R4 #slate

VAC.positive -> C4.in #purple [ortho]
C4.out -> R4.in #purple [ortho]
R4.out -> G4.in #slate [ortho]
VAC.negative -> G4.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=codes; eyebrow=02 / Codes; title=Un code stable pour chaque catégorie d’erreur; example-title=Un document sain; example-summary=Déclarations, références et topologie réussissent, autorisant le placement, la géométrie et le routage. -->

Chaque diagnostic porte un `code` permettant à un hôte de réagir sans analyser la prose. `SCHEMATIC_DIAGNOSTIC_CODES` les énumère dans l’ordre où le compilateur les rencontre :

| Code        | Déclenché par                                                                     |
| ----------- | --------------------------------------------------------------------------------- |
| `syntax`    | une ligne qui n’est ni déclaration, ni connexion, ni syntaxe de bloc              |
| `option`    | une option inconnue, dupliquée ou mal typée pour le type nommé                    |
| `limit`     | un document dépassant l’un de ses [budgets de ressources](/docs/1.12/limits)      |
| `reference` | une connexion vers un composant ou une borne inexistante                          |
| `topology`  | des réseaux en conflit sur une borne, ou des largeurs de bus incompatibles        |
| `placement` | une relation vers un composant absent, un cycle, une distance négative ou chaîne  |
| `geometry`  | un composant hors cadre, des corps qui se chevauchent ou un ajustement impossible |
| `routing`   | un fil que le routeur n’a pu placer, avec indication de ce qu’il faut déplacer    |

Deux règles préservent la pertinence de la liste. D’abord, une déclaration en échec ne provoque pas de cascade : son identifiant est mis de côté afin qu’un type mal saisi ne réapparaisse pas en composant inconnu sur chaque fil qui s’y raccorde. Ensuite, géométrie et routage ne tournent que si les déclarations sont saines, pour ne jamais dessiner un circuit que l’auteur n’a pas écrit.

Les références sont traitées à part : le nom d’une borne dépend du type du composant, jamais de sa position. Un placement relatif brisé ne masque donc pas une borne mal orthographiée ailleurs, et chaque connexion reste vérifiée.

```schemd bounds="760x440" title="A sound document"
port:ACK2 at (100, 120) #emerald
xnor:G9 "XNOR" right-of ACK2 by 160 #purple [inputs=2]
port:SAME right-of G9 by 160 #emerald
clock:STB "CLK_EN" below G9 by 110 aligned-x with G9 #amber

ACK2.out -> G9.in1 #purple [ortho digital]
STB.out -> G9.in2 #cyan [ortho digital]
G9.out1 -> SAME.in #emerald [ortho digital]
```

<!-- /schemd-section -->

<!-- schemd-section: id=editors; eyebrow=03 / Éditeurs; title=Soulignez directement là où l’erreur a été saisie; example-title=En direct dans l’aire de jeu; example-summary=L’aire de jeu souligne exactement ces colonnes au fil de la frappe. -->

Une erreur levée porte les mêmes champs. `SchematicSyntaxError` expose `line`, `column`, `endColumn` et `code`, permettant à un hôte qui compile directement de souligner le problème sans appeler l’API de diagnostics :

```ts
try {
	compileSchematic(source, fence);
} catch (error) {
	if (error instanceof SchematicSyntaxError) {
		underline(error.line, error.column, error.endColumn, error.message);
	}
}
```

Une ligne réécrite par un paramètre de [sous-circuit](/docs/1.12/subcircuits) ne porte pas de colonne afin de ne pas pointer sur un texte que l’auteur n’a pas tapé ; sa ligne continue de désigner la déclaration.

L’[aire de jeu](/playground/1.3.0) procède ainsi pendant la saisie : elle souligne chaque plage signalée et liste les problèmes à côté du code, tout en conservant à l’écran le dernier schéma valide en estompé jusqu’à correction.

```schemd bounds="760x340" title="Live in the playground"
port:AUD "A" at (100, 150) #rose
capacitor:CC9 "47 \mu F" right-of AUD by 150 #slate [type=polarized]
load:SPK "speaker" right-of CC9 by 150 #emerald [type=speaker]

AUD.out -> CC9.in #amber [ortho]
CC9.out -> SPK.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=structured; eyebrow=04 / Structuré; title=Sous-codes, indices de réparation et audit de chevauchements d’étiquettes; example-title=Étiquettes dégagées après audit; example-summary=Déplacer l’étiquette d’un condensateur shunt vers la droite évite de croiser les pistes voisines. -->

Depuis **1.6.0**, les hôtes qui réparent les schémas par programme peuvent importer `@schemd/core/diagnostics` sans alourdir le bundle de compilation d’un seul octet. Ce sous-chemin classe chaque diagnostic parmi 41 sous-codes stables (`SCHEMATIC_DIAGNOSTIC_SUBCODES`), extrait des données `data` typées (identifiants fautifs, distances ou `validPorts`), joint un indice de correction `hint` et audite les collisions géométriques d’étiquettes sans rendre de SVG :

```ts
import {
	auditSchematic,
	checkLabelOverlaps,
	diagnoseSchematicStructured
} from '@schemd/core/diagnostics';

const audit = auditSchematic(source, { bounds: 'auto', title: 'RC notch' });
if (!audit.ok) {
	// audit.diagnostics: [{ code, subcode, message, line, column, endColumn, data, hint }]
} else {
	// audit.labelOverlaps: [{ kind, subject, target, suggestedLabelPos }]
}
```

`checkLabelOverlaps` contrôle les intersections `label-label`, `label-component` et `label-wire` avec les mêmes métriques Arial compactées et les mêmes pistes routées que le moteur de rendu. Lorsqu’une étiquette non UML entre en collision, `suggestedLabelPos` renvoie le premier côté libre (`top`, `bottom`, `left` ou `right`) évitant corps et fils voisins. `POST /api/verify` et l’[inspecteur](/inspector/1.6.0) exécutent directement ces vérifications.

La version 1.10 a ajouté les cinq sous-codes des [références de tension et de courant](/docs/1.12/references#errors). `checkLabelOverlaps` signale avec le rôle `annotation` une référence qui couvre quelque chose.

```schemd title="Clear labels after audit" labels="value"
port:IN6 "V_\text{in}" at (90, 140) #cyan [label-pos=left]
resistor:RA6 "8.2\,\text{k}\ohm" at (260, 140) #amber [label-pos=top]
junction:JN6 at (420, 140) #cyan [labels=none]
capacitor:CA6 "47\,\text{nF}" at (420, 280) #cyan [orientation=down label-pos=right]
port:OUT6 "V_\text{out}" at (590, 140) #emerald [label-pos=right]
ground:GN6 at (420, 410) #blue [labels=none]

IN6.out -> RA6.in #purple [ortho]
RA6.out -> JN6.node #purple [ortho]
JN6.node -> CA6.in #cyan [ortho]
JN6.node -> OUT6.in #emerald [ortho marker-end=arrow]
CA6.out -> GN6.in #slate [ortho]
```

<!-- /schemd-section -->
