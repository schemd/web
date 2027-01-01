<!-- schemd-doc: id=component-reference; label=API des composants; title=Utilisez chaque primitive 1.12 avec précision; summary=Familles complètes, variantes, options, bornes sémantiques et orientations canoniques.; category=Concevoir des schémas; order=40 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- A reference shows each primitive in isolation; wiring every example would obscure the symbol it demonstrates. -->

Chaque famille orientée utilise par défaut `orientation=right`. Un nœud identique dans toutes les directions, comme `junction`, rejette cette option. Les alias restent acceptés, mais les noms de ces tableaux sont les noms canoniques émis par le compilateur : chaque alias est normalisé avant toute passe aval, et les hôtes doivent s’appuyer sur ces noms. Chaque type accepte une déclaration sans étiquette, n’affichant alors que son repère. Depuis la 1.5.0, tout type non UML accepte également `labels=both|value|id|none` et `label-pos=auto|top|bottom|left|right`, déclarés dans `SCHEMATIC_COMPONENT_SCHEMAS` et exportés via `SCHEMATIC_LABEL_MODES` et `SCHEMATIC_LABEL_POSITIONS` ; les types UML rejettent ces deux options. Chaque type dispose en outre de sa [fiche technique](/components) sur ce site, générée directement depuis sa description dans le compilateur.

<!-- schemd-section: id=electrical; eyebrow=01 / Électrique; title=Sources, connectivité, commutation et appareils de mesure; example-title=Commande de ventilateur par relais -->

| Type                    | Variantes de `type`                                                                                                | Bornes stables                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `source`                | `voltage-dc`, `voltage-ac`, `voltage-pulse`, `current-dc`, `current-ac`, `battery`, `vcvs`, `vccs`, `ccvs`, `cccs` | `negative`, `positive` ; les sources liées ajoutent `control-positive`, `control-negative`    |
| `junction`, `testpoint` | aucun                                                                                                              | `node`                                                                                        |
| `connector`             | aucun                                                                                                              | `in`, `out`                                                                                   |
| `power`                 | `vcc`, `vdd`, `vss`, `positive`, `negative`                                                                        | `in`                                                                                          |
| `switch`                | `spst`, `spdt`, `pushbutton`, `relay`                                                                              | `in`, `out` ; SPDT : `common`, `normally-open`, `normally-closed` ; relais : `coil1`, `coil2` |
| `protection`            | `fuse`, `breaker`                                                                                                  | `in`, `out`                                                                                   |
| `amplifier`             | `opamp`, `comparator`, `instrumentation`                                                                           | `positive`, `negative`, `out`, `v+`, `v-`                                                     |
| `resonator`             | `crystal`, `ceramic`                                                                                               | `in`, `out`                                                                                   |
| `meter`                 | `voltmeter`, `ammeter`                                                                                             | `in`, `out`                                                                                   |
| `load`                  | `lamp`, `motor`, `speaker`, `buzzer`                                                                               | `in`, `out`                                                                                   |

À partir de **1.3.1**, la grande plaque d’une batterie marque `positive`. Les sources de tension (`voltage-dc`, `vcvs`, `ccvs`) placent `+` sur `positive` et `−` sur `negative` ; les flèches de source de courant (`current-dc`, `vccs`, `cccs`) pointent de `positive` vers `negative` selon la convention SPICE. Les alias de source sont `in = negative` et `out = positive`. Ces dessins sont corrigés dans toutes les orientations sans modifier les coordonnées des bornes ni les connexions. Les [notes de migration](/docs/1.3/overview#patch-1-3-1) expliquent comment actualiser les SVG enregistrés.

```schemd bounds="1040x430" title="Relay fan drive"
connector:J7 "48 V" at (90, 150) #slate
protection:FU7 "fuse" at (270, 150) #amber [type=fuse]
switch:K7 "relay" at (470, 150) #cyan [type=relay]
meter:V7 "V" at (670, 150) #purple [type=voltmeter]
load:M7 "fan" at (870, 150) #emerald [type=motor]
testpoint:TP7 at (470, 330) #cyan

J7.out -> FU7.in #purple [line]
FU7.out -> K7.in #blue [line]
K7.out -> V7.in #cyan [line]
V7.out -> M7.in #emerald [line marker-end=arrow]
K7.coil1 -> TP7.node #cyan [ortho]
```

Un relais réunit deux circuits dans un même symbole : `in` et `out` portent la charge tandis que `coil1` et `coil2` portent la bobine de commande. Ci-dessus, le relais commande le ventilateur et sa borne `coil1` est ramenée vers un point de test sans étiquette, son repère suffisant à le nommer. Depuis la version 1.11, son texte se place au-dessus et à droite du cercle, et les fils atteignent le centre [depuis n’importe quel côté](/docs/1.12/nets#test-points).

<!-- /schemd-section -->

<!-- schemd-section: id=passives-semiconductors; eyebrow=02 / Électrique; title=Passifs et variantes de semi-conducteurs; example-title=Cinq autres variantes -->

Les passifs partagent `in` et `out`, et les diodes exposent `anode` et `cathode`. Un transistor se commande par `base` (BJT) ou `gate` (FET/IGBT) ; ses autres bornes sont `collector` et `emitter`, ou `drain` et `source`.

| Type          | Variantes                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `resistor`    | `fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`                                       |
| `capacitor`   | `fixed`, `variable`, `polarized`                                                                            |
| `inductor`    | `fixed` (`standard=ieee\|iec`), `coupled`, `transformer` (`standard=ieee` uniquement)                       |
| `transformer` | `core=iron\|air`, `dots=none\|same\|opposite`; `primary-in`, `primary-out`, `secondary-in`, `secondary-out` |
| `diode`       | `standard`, `schottky`, `zener`, `led`, `photodiode`, `varactor`, `scr`, `triac`                            |
| `transistor`  | `npn`, `pnp`, `nmos`, `pmos`, `njfet`, `pjfet`, `nigbt`, `pigbt`; `enclosure=circle\|none`                  |
| `port`        | `width=1..256` facultatif ; `in`, `out`                                                                     |
| `ground`      | `signal`, `earth`, `chassis` ; `in`                                                                         |

```schemd bounds="1040x430" title="Five further variants"
resistor:RH9 "trim" at (100, 150) #rose [type=rheostat]
capacitor:CV9 "tuning" at (290, 150) #cyan [type=variable orientation=down]
inductor:L9 "10 \mu H" at (480, 150) #purple [standard=iec]
transformer:T9 "2:1" at (670, 150) #cyan [core=iron dots=same]
transistor:QG9 "p-IGBT" at (860, 150) #emerald [type=pigbt orientation=up enclosure=none]
```

Une variante change le symbole mais jamais le contrat des bornes : un rhéostat et une résistance fixe se câblent tous deux de `in` à `out`, permettant de passer de l’un à l’autre en changeant un seul mot sans recâbler.

<!-- /schemd-section -->

<!-- schemd-section: id=digital; eyebrow=03 / Numérique; title=Logique, blocs séquentiels et bus explicites; example-title=Chemin de données d’un compteur de lots -->

Les portes classiques sont `and`, `or`, `not`, `nand`, `nor`, `xor` et `xnor`. Elles utilisent les bornes indexées `in1..inN` et `out1..outN`, et acceptent `standard=ieee|iec`.

| Type                 | Variantes de `type`                                                     | Bornes spéciales stables                                             |
| -------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `buffer`             | `plain`, `tristate`, `tristate-inverter`, `schmitt`, `schmitt-inverter` | `in1`, `out1` ; trois états ajoute `enable`                          |
| `logic`              | `high`, `low`, `unknown`, `high-z`                                      | `out`                                                                |
| `clock`              | aucun                                                                   | `out`                                                                |
| `flipflop`           | `sr-latch`, `d-latch`, `d`, `jk`, `t`                                   | `q`, `nq`, `preset` ; entrées propres à chaque variante (ci-dessous) |
| `mux`                | `mux`, `demux`                                                          | bornes de données indexées, `select`, `enable`                       |
| `encoder`, `decoder` | aucun                                                                   | entrées/sorties indexées                                             |
| `register`           | aucun                                                                   | `in`, `in2…`, `out`, `out2…`, `clock`, `enable`, `clear` ; `width`   |
| `counter`            | aucun                                                                   | sortie indexée, `clock`, `enable`, `clear`                           |
| `adder`              | `half`, `full`                                                          | entrées/sorties indexées                                             |
| `comparator`         | aucun                                                                   | `in1`, `in2`, `gt`, `eq`, `lt`                                       |
| `bus`                | `tap`, `splitter`, `joiner`                                             | `bus`, `tap`, ou branches indexées ; `width=2..256`                  |

Chaque borne d’un bloc numérique dispose de son propre emplacement : entrées de données à gauche, sorties à droite, `clock`, `enable` et `select` en bas, `preset` et `clear` en haut, chacune avec son amorce. Tous les blocs sauf `buffer`, `logic` et `clock` acceptent [`fit=wires`](/docs/1.12/fit) pour aligner leurs bornes gauches et droites sur leurs fils. Une bascule n’accepte que les entrées de sa variante :

| Variante   | Entrées  | En bas   | En haut           |
| ---------- | -------- | -------- | ----------------- |
| `d`        | `d`      | `clock`  | `preset`, `clear` |
| `t`        | `t`      | `clock`  | `preset`, `clear` |
| `jk`       | `j`, `k` | `clock`  | `preset`          |
| `sr-latch` | `s`, `r` | `enable` | `preset`          |
| `d-latch`  | `d`      | `clock`  | `preset`          |

`j` sur une bascule D est rejeté avec son numéro de ligne ; en 0.8, elle était dessinée par-dessus `d`.

```schemd bounds="1140x460" title="Batch counter datapath"
port:PULSE "pulses" at (80, 130) #emerald
buffer:SH7 "clean" at (280, 130) #cyan [type=schmitt]
counter:CT7 "count" at (500, 150) #amber
port:LIM "limit" at (80, 330) #amber
comparator:CM7 "N = limit" at (760, 250) #purple
port:DONE "batch ok" at (1040, 250) #emerald

PULSE.out -> SH7.in1 #blue [digital ortho]
SH7.out1 -> CT7.clock #amber [digital ortho]
CT7.out1 -> CM7.in1 #amber [digital ortho]
LIM.out -> CM7.in2 #amber [digital ortho]
CM7.eq -> DONE.in #emerald [digital ortho marker-end=arrow]
```

Un comparateur publie trois sorties (`gt`, `eq`, `lt`) là où un seul booléen masquerait le sens du franchissement. Ici, le signal de fin de lot suit `eq` et passe à l’état haut dès que le compteur atteint la limite.

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=04 / Quantique; title=Portes nommées, CNOT à deux pistes, opérateurs multi-pistes et résultats classiques; example-title=Phase contrôlée avec mesure -->

Les portes mono-qubit sont `hadamard`, `qgate`, `xgate`, `ygate`, `zgate`, `sgate`, `sdg`, `tgate`, `tdg`, `sx`, `phase`, `rx`, `ry`, `rz` et `ugate`. Elles utilisent `in` et `out`, et `qgate` accepte les lignes de détail `parameter`, `phase` et `matrix`.

| Type                                                                | Bornes stables et options                                                                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cnot`                                                              | rail contrôle `in1`, `out1` ; rail cible `in2`, `out2` ; anciens alias `in`, `out`, `control`, `target` conservés ; `fit=wires`                         |
| `measure`                                                           | `in`, `out`, `classical`                                                                                                                                |
| `reset`                                                             | `in`, `out`                                                                                                                                             |
| `prepare`                                                           | `out`                                                                                                                                                   |
| `control`                                                           | `in`, `out`, `control` ; `control=positive`, `negative` ou `classical`                                                                                  |
| `swap`, `cz`, `cphase`, `toffoli`, `controlled`, `barrier`, `delay` | `inN`, `outN`, `controlN`, `targetN` indexés ; `wires`, `controls`, `targets` bornés ; `fit=wires` ; la borne verticale du rail inférieur pointe en bas |
| `classical-bit`                                                     | `in`, `out`                                                                                                                                             |
| `classical-register`                                                | `in`, `out`, `width=2..256`                                                                                                                             |

`cnot` possède toujours exactement deux rails quantiques continus. Un circuit composé doit employer les bornes traversantes indexées ; `control` et `target` adressent les marqueurs pour compatibilité et métadonnées d’interaction. `initial` et `final` appartiennent aux diagrammes d’états et d’activités UML : un rail quantique commence par `prepare` et se termine par `measure`, ou par un `port` système s’il reste non mesuré.

```schemd bounds="1000x400" title="Controlled phase with readout"
prepare:P0 "|+\rangle" at (80, 120) #emerald
prepare:P1 "|1\rangle" at (80, 280) #cyan
cphase:CP7 "CP" at (400, 200) #purple [fit=wires]
measure:MX7 "M_x'" at (680, 120) #cyan
classical-bit:CB7 "c_0" at (880, 120) #emerald

P0.out -> CP7.in1 #amber [quantum ortho]
P1.out -> CP7.in2 #blue [quantum ortho]
CP7.out1 -> MX7.in #amber [quantum ortho]
MX7.classical -> CB7.in #cyan [classical line marker-end=arrow]
```

Les rails sont indexés et continus : `inN` entre, `outN` sort, et l’opérateur couvre l’ensemble. `measure` est le seul point où un rail quantique devient classique : sa borne `classical` alimente le bit classique tandis que `out` prolongerait le qubit.

`cnot` illustre le cas à deux pistes, souvent le plus mal écrit. Le contrôle entre par `in1` et ressort inchangé sur `out1` ; la cible entre par `in2` et ressort sur `out2`. Les rails sont espacés de 18 unités sauf avec [`fit=wires`](/docs/1.12/fit), qui les aligne directement sur les qubits comme ci-dessous.

```schemd bounds="920x360" title="Fitted CNOT, both qubits set"
prepare:HC "|1\rangle" at (100, 100) #emerald
prepare:HT "|1\rangle" at (100, 270) #cyan
cnot:CX at (460, 185) #purple [fit=wires]
port:HOC "ctrl" at (790, 100) #emerald
port:HOT "target out" at (790, 270) #emerald

HC.out -> CX.in1 #amber [quantum ortho]
HT.out -> CX.in2 #blue [quantum ortho]
CX.out1 -> HOC.in #amber [quantum ortho]
CX.out2 -> HOT.in #amber [quantum ortho marker-end=arrow]
```

<!-- /schemd-section -->

<!-- schemd-section: id=uml; eyebrow=05 / UML; title=Nœuds structurels, de déploiement, d’activité, d’état et d’interaction; example-title=Interaction de déploiement de la documentation -->

Le catalogue UML se divise en trois groupes :

- Types structurels : `class`, `interface`, `provided-interface`, `required-interface`, `enumeration`, `datatype`, `object`, `component`, `component-port`, `artifact`, `node`, `device`, `execution`, `system`, `package` et `note`.
- Types comportementaux : `actor`, `usecase`, `state`, `action`, `decision`, `merge`, `fork`, `join`, `activity-final`, `flow-final`, `object-node`, `send-signal`, `receive-signal` et `partition`.
- Types d’interaction et d’état : `lifeline`, `activation`, `destruction`, `fragment`, `interaction`, `gate`, `found`, `lost`, `choice`, `state-junction`, `history`, `entry`, `exit`, `terminate`, `region`, `initial` et `final`.

Les nœuds rectangulaires dimensionnés acceptent `width` et `height` bornés ; les nœuds de type classe acceptent aussi `stereotype`, `attributes` et `operations`. Leurs bornes sont `left`, `right`, `top` et `bottom`.

Les relations sont `association`, `dependency`, `generalization`, `realization`, `aggregation`, `composition`, `message`, `synchronous`, `asynchronous`, `return`, `control-flow`, `object-flow`, `assembly`, `delegation`, `transition`, `include` et `extend`.

```schemd bounds="1000x540" title="Documentation deploy interaction"
lifeline:CI7 "pipeline" at (220, 270) #emerald [width=170 height=400]
lifeline:PG7 "Pages host" at (620, 270) #blue [width=170 height=400]
artifact:ST7 "site/" at (880, 420) #emerald [width=170 height=80]

CI7.right90 -> PG7.left90 #purple [line synchronous label="deploy(1.3.0)"]
PG7.left180 -> CI7.right180 #amber [line return dashed label="200 OK"]
CI7.right270 -> PG7.left270 #cyan [line asynchronous label="invalidate cache"]
ST7.left -> PG7.right350 #purple [ortho dependency label="build output"]
```

Une ligne de vie (`lifeline`) expose `leftNN` et `rightNN`, qui placent une borne exactement à `NN` unités sous son bord supérieur : les trois messages se positionnent ainsi à trois hauteurs exactes et l’artefact de build rejoint l’hôte à 350 unités.

<!-- /schemd-section -->

<!-- schemd-section: id=schema; eyebrow=06 / Données; title=Lisez les mêmes faits sous forme de données -->

Chaque tableau de cette page peut aussi être lu directement depuis le compilateur. Depuis la 1.3, `@schemd/core/schema` exporte `SCHEMATIC_COMPONENT_SCHEMAS`, qui donne la famille et les options de chaque type ainsi que le type de chaque option :

| Type                | Ce qu’il précise                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `enum`              | les valeurs acceptées, la valeur par défaut et les restrictions par `type` (`valuesByType`) |
| `integer`, `number` | la plage, la valeur par défaut et tout défaut dépendant du `type` du composant              |
| `text`              | les longueurs minimale et maximale                                                          |
| `pins`              | le nombre maximal de broches par côté, le motif autorisé et les noms interdits              |
| `rows`              | le nombre maximal de lignes et la longueur maximale d’une ligne                             |

Un type exigeant au moins une option parmi plusieurs les liste dans `requiresOneOf` (comme `ic` pour ses quatre côtés). Les paires mutuellement exclusives figurent dans `conflicts` (comme `fit` et `orientation`).

Les bornes dépendant des options, elles ne sont jamais recopiées à la main : `describeComponentPorts(kind, options)` interroge l’analyseur, et toute option invalide lève la même `SchematicSyntaxError` qu’un document.

```ts
import { describeComponentPorts } from '@schemd/core/schema';

describeComponentPorts('switch', { type: 'spdt' });
// ['common', 'normally-open', 'normally-closed']
```

Le schéma ne peut jamais dériver : un test du compilateur sonde l’analyseur pour chaque type et chaque option afin de prouver que chaque valeur déclarée compile, que chaque dépassement échoue et que chaque valeur par défaut produit le même tracé que l’omission. Les [fiches techniques des composants](/components) de ce site sont générées à partir des mêmes données.

<!-- /schemd-section -->
