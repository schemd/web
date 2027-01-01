<!-- schemd-doc: id=netlist; label=API Netlist; title=Inspectez le circuit derrière le dessin; summary=Extrayez nœuds, réseaux et arêtes d’un document validé et vérifiez sept règles de conception.; category=Concevoir des schémas; order=45 -->

La plupart des outils de diagrammes en texte s’arrêtent à l’image. schemd va plus loin, car l’analyseur résout déjà la topologie des réseaux et la mise en page énumère déjà les bornes : le même source qui produit le dessin peut aussi être inspecté. `buildNetlist` renvoie cette connectivité et `verifyNetlist` applique les règles de conception. `inspectSchematic` exécute les deux en un seul appel. Toutes trois sont des fonctions pures, sans rendu, sans calcul géométrique et sans E/S.

<!-- schemd-section: id=model; eyebrow=01 / Modèle; title=Ce que le compilateur sait déjà; example-title=Alimentation, résistance chauffante et retour -->

Une netlist comporte trois parties. `nodes` liste les composants déclarés avec leurs noms de bornes stables. `nets` regroupe les ensembles de bornes reliées par le document ; chaque réseau porte son nom d’auteur lorsqu’il existe, les domaines de signaux et largeurs de bus observés, ainsi que les lignes source qui y ont contribué. `edges` conserve les connexions déclarées elles-mêmes afin qu’un diagnostic désigne la ligne responsable.

Les bornes qui partagent un nœud forment un seul réseau, exactement comme le voit le moteur de rendu. La façon dont le réseau est tracé ne change rien ici : chaque réseau multi-bornes est tracé en [arbre](/docs/1.12/nets), et un fil croisant son propre réseau reçoit un point, mais chaque point de ce conducteur reste le même nœud. Les réseaux, arêtes et résultats de règles dépendent donc uniquement des déclarations. Un composant sans étiquette apparaît avec un champ `label` vide.

```schemd bounds="900x400" title="Supply, heater and return"
source:VH2 "12 V" at (110, 150) #emerald [type=voltage-dc]
load:HT2 "heater" at (390, 150) #amber [type=lamp]
ground:HR2 "return" at (680, 150) #slate

VH2.positive -> HT2.in #purple [line]
HT2.out -> HR2.in #slate [line]
VH2.negative -> HR2.in #slate [ortho]
```

```ts
import { inspectSchematic, parseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="900x400" title="Heater"')!;
const { netlist, diagnostics } = inspectSchematic(parseSchematic(source, fence));

netlist.nodes[0].ports; // ['negative', 'positive']
netlist.nets.length; // 2
diagnostics; // []
```

<!-- /schemd-section -->

<!-- schemd-section: id=rules; eyebrow=02 / Règles; title=Sept vérifications, chacune dotée d’un code stable; example-title=Un rail en court-circuit -->

Un diagnostic porte un code exploitable en assertion, une sévérité et les sujets concernés, ainsi que le numéro de ligne dès qu’une déclaration est responsable. Les diagnostics sont triés par sévérité, puis ligne, puis code, afin de rester stables dans un test d’instantané ou un journal CI.

| Code                      | Sévérité  | Échoue lorsque                                                                         |
| ------------------------- | --------- | -------------------------------------------------------------------------------------- |
| `shorted-supply`          | `error`   | Deux rails d’alimentation (positif de source, rail d’alim ou masse) partagent un nœud. |
| `width-mismatch`          | `error`   | Un réseau porte des connexions déclarant des largeurs de bus différentes.              |
| `domain-mismatch`         | `error`   | Un réseau mélange des domaines de signaux, par exemple quantique et numérique.         |
| `unconnected-component`   | `warning` | Un composant déclaré ne participe à aucune connexion.                                  |
| `duplicate-connection`    | `warning` | La même paire de bornes est reliée plus d’une fois.                                    |
| `multiple-drivers`        | `warning` | Deux sorties numériques pilotent le même réseau.                                       |
| `disconnected-subcircuit` | `info`    | Le diagramme contient plusieurs groupes connexes indépendants.                         |

Le schéma ci-dessous relie directement l’alimentation à la masse via un nom de réseau commun. Il se dessine car la géométrie est valide, mais échoue à la vérification :

<!-- schemd-expect: shorted-supply -->

```schemd bounds="900x400" title="A shorted rail"
source:VH2 "12 V" at (110, 150) #emerald [type=voltage-dc]
load:HT2 "heater" at (390, 150) #blue [type=lamp]
ground:HR2 "return" at (680, 150) #slate

VH2.positive -> HT2.in #purple [line net=v48]
HT2.out -> HR2.in #slate [line net=v48]
```

```text
error  shorted-supply  line 5  Net v48 ties supply rails VH2, HR2 together.
```

<!-- /schemd-section -->

<!-- schemd-section: id=discipline; eyebrow=03 / Discipline; title=Pourquoi les règles restent ciblées; example-title=Deux sorties sur un même nœud -->

Un vérificateur qui multiplie les fausses alertes est pire que l’absence de vérificateur : chaque règle est donc volontairement prudente.

Une borne `negative` de source partageant un nœud avec la masse est le chemin de retour de presque tout circuit. Seuls deux rails sur un même réseau forment un court-circuit, jamais un rail et son retour. Deux bornes analogiques reliées ensemble relèvent d’une topologie ordinaire sans conflit ; `multiple-drivers` ne s’applique donc qu’aux domaines numériques. Des broches inutilisées sur un composant sont normales également : seul un composant totalement non relié mérite un avertissement.

Le schéma ci-dessous crée un conflit car son domaine le déclare numérique :

<!-- schemd-expect: multiple-drivers -->

```schemd bounds="900x460" title="Two outputs, one node"
port:IRQA "IRQ_A" at (110, 150) #rose
port:IRQB "INT_B" at (110, 330) #violet
nor:G7N "NOR" at (470, 240) #cyan

IRQA.out -> G7N.in1 #purple [digital]
IRQB.out -> G7N.in1 #purple [digital]
```

```text
warning  multiple-drivers  line 5  Net $1 is driven by IRQA.out, IRQB.out.
```

`SCHEMATIC_RULES` publie chaque code avec sa sévérité et un résumé en une ligne. Un hôte peut ainsi afficher ce tableau, filtrer par sévérité ou bloquer un build sur les erreurs uniquement, sans jamais coder de chaînes en dur.

<!-- /schemd-section -->
