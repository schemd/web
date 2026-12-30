<!-- schemd-doc: id=subcircuits; label=Sous-circuits; title=Écrivez un bloc une fois et placez-le autant de fois que nécessaire; summary=Définissez des sous-circuits réutilisables avec paramètres et bornes exposées, imbriquez-les et sachez exactement ce qu’ils produisent.; category=Concevoir des schémas; order=27 -->

<!-- schemd-section: id=blocks; eyebrow=01 / Blocs; title=Définissez un bloc, puis placez-en des copies; example-title=Deux étages LC; example-summary=Une seule définition placée deux fois avec des valeurs différentes, câblée via les bornes exposées. -->

Les schémas réels se répètent : un filtre compte deux étages identiques, une carte quatre réseaux de découplage identiques. Recopiés à la main, les correctifs finissent souvent sur un seul exemplaire.

Un sous-circuit est un bloc écrit une seule fois :

```text
subcircuit NAME [parameters] {
  …ordinary declarations…
  expose TERMINAL = PART.port
}
```

Il se place ensuite par son nom aussi souvent que souhaité :

```text
NAME:ID at (x, y) [name=value]
```

Entre accolades s’applique exactement le même langage qu’ailleurs : composants, connexions, placement relatif et commentaires. Les coordonnées `at (x, y)` sont relatives à l’origine propre du bloc, et la position de l’instance déplace tout le bloc. Une instance ne porte ni étiquette ni couleur propre, car elle représente un placement et non un composant.

```schemd bounds="900x540" title="Two LC stages"
subcircuit lc [l="22 \mu H" c="100 nF"] {
  inductor:L "{{l}}" at (0, 0) #rose
  junction:N right-of L by 50 #purple
  capacitor:C "{{c}}" below N by 50 aligned-x with N #cyan [orientation=down]
  L.out -> N.node #amber [ortho]
  N.node -> C.in #cyan [ortho]
  expose in = L.in
  expose out = N.node
  expose gnd = C.out
}

source:SW "V_{sw}" at (90, 160) #blue [type=voltage-pulse]
lc:F1 at (260, 160)
lc:F2 at (540, 160) [l="4.7 \mu H" c="47 nF"]
port:VF "V_{f}" at (820, 160) #emerald
ground:GND "0 V" at (420, 450) #blue

SW.positive -> F1.in #blue [ortho]
F1.out -> F2.in #cyan [ortho]
F2.out -> VF.in #emerald [ortho]
SW.negative -> GND.in #blue [ortho]
F1.gnd -> GND.in #blue [ortho]
F2.gnd -> GND.in #blue [ortho]
```

Hors du bloc, `L` et `C` ne sont jamais adressés directement : le fil se raccorde à `F1.out`, une borne exposée que le compilateur relie à la borne interne correspondante. L’intérieur d’un bloc peut donc être réorganisé sans toucher aux connexions externes. La jonction `N` étant sans étiquette, chaque copie n’affiche que son repère, `F1_N` ou `F2_N`.

<!-- /schemd-section -->

<!-- schemd-section: id=parameters; eyebrow=02 / Paramètres; title=Faites varier chaque copie grâce aux paramètres; example-title=Rampe de lampes protégées par fusibles; example-summary=Un seul bloc fusible-lampe, trois couleurs et trois calibres de fusible. -->

L’en-tête d’un bloc déclare les paramètres qu’une instance peut définir. Chaque paramètre possède soit une valeur par défaut comme `fuse="1 A"`, soit aucun défaut ; un paramètre nu est obligatoire et doit être fourni par chaque instance sous peine d’erreur nommant l’instance et le paramètre.

Dans le bloc, `{{name}}` est remplacé par la valeur de l’instance n’importe où sur la ligne : étiquette, couleur ou option. Les doubles accolades évitent toute confusion avec une étiquette mathématique telle que `V_{out}`.

```text
load:L "{{name}}" right-of F by 70 #{{tone}} [type=lamp]
```

Les valeurs suivent les règles des options de connexion : `tone=amber` ne requiert pas de guillemets, tandis que toute valeur contenant un espace en exige. Un paramètre inconnu, fourni en double ou un `{{placeholder}}` absent de l’en-tête déclenche une erreur sur la ligne concernée.

```schemd bounds="760x500" title="Fused lamp bank"
subcircuit lamp [name tone fuse="2 A"] {
  protection:F "{{fuse}}" at (0, 0) #blue [type=fuse]
  load:L "{{name}}" right-of F by 70 #{{tone}} [type=lamp]
  F.out -> L.in #{{tone}} [ortho]
  expose a = F.in
  expose k = L.out
}

port:V12 "12 V" at (90, 100) #blue
lamp:K1 at (260, 100) [name=panel tone=amber fuse="2 A"]
lamp:K2 at (260, 220) [name=deck tone=cyan]
lamp:K3 at (260, 340) [name=warning tone=rose fuse="500 mA"]
ground:GND "0 V" at (660, 420) #slate

V12.out -> K1.a #purple [ortho]
V12.out -> K2.a #purple [ortho]
V12.out -> K3.a #purple [ortho]
K1.k -> GND.in #cyan [ortho]
K2.k -> GND.in #cyan [ortho]
K3.k -> GND.in #cyan [ortho]
```

Les trois fusibles diffèrent car les trois lampes consomment des courants différents : exactement le cas d’usage d’un paramètre où la structure est partagée et les valeurs varient.

<!-- /schemd-section -->

<!-- schemd-section: id=nesting; eyebrow=03 / Imbrication; title=Construisez des blocs à partir d’autres blocs; example-title=Filtre LC à deux pôles issu d’étages imbriqués; example-summary=Un bloc à deux pôles assemblé à partir de deux blocs mono-pôle avec transmission directe des paramètres. -->

Un bloc peut instancier d’autres blocs : un filtre LC à deux pôles s’écrit ainsi comme deux étages mono-pôle au lieu de quatre composants. Les paramètres se transmettent par substitution : `lc:A at (0, 0) [l="{{l}}" c="{{c1}}"]` passe les valeurs externes à l’instance interne. Une borne exposée peut aussi désigner une borne d’une instance imbriquée, que le compilateur suit jusqu’au niveau feuille.

```schemd bounds="960x540" title="Two-pole LC filter from nested stages"
subcircuit lc [l c] {
  inductor:L "{{l}}" at (0, 0) #purple
  junction:N right-of L by 50 #purple
  capacitor:C "{{c}}" below N by 50 aligned-x with N #cyan [orientation=down]
  L.out -> N.node #amber [ortho]
  N.node -> C.in #cyan [ortho]
  expose in = L.in
  expose out = N.node
  expose gnd = C.out
}

subcircuit pair [c1 c2 l="33 \mu H"] {
  lc:A at (0, 0) [l="{{l}}" c="{{c1}}"]
  lc:B at (290, 0) [l="{{l}}" c="{{c2}}"]
  A.out -> B.in #cyan [ortho]
  expose in = A.in
  expose out = B.out
  expose ga = A.gnd
  expose gb = B.gnd
}

source:PWM "V_{pwm}" at (90, 160) #blue [type=voltage-pulse]
pair:F at (250, 160) [c1="220 nF" c2="22 nF"]
port:VDC "V_{dc}" at (870, 160) #emerald
ground:GND "0 V" at (400, 450) #blue

PWM.positive -> F.in #amber [ortho]
F.out -> VDC.in #emerald [ortho]
PWM.negative -> GND.in #slate [ortho]
F.ga -> GND.in #slate [ortho]
F.gb -> GND.in #slate [ortho]
```

Un bloc qui s’inclut lui-même, directement ou par chaîne, est refusé avec la chaîne en cause : `Subcircuit a contains itself through a -> b -> a`.

<!-- /schemd-section -->

<!-- schemd-section: id=lowering; eyebrow=04 / Expansion; title=Sachez exactement en quoi un bloc se transforme; example-title=Résistances de rappel de configuration; example-summary=Deux copies d’un bloc de rappel qui se traduisent en composants nommés PD_RST_R et PD_BOOT_R. -->

Un sous-circuit n’est pas un nouveau type d’objet. Comme le [placement relatif](/docs/1.11/placement), il est abaissé en déclarations standards avant toute autre lecture du document. Validation, routage, netlist, rendu et carte source voient donc un document plat ordinaire. Voici les règles d’expansion exactes :

- Chaque identifiant interne reçoit le préfixe de l’instance suivi de `_`. `PD_RST` place `R` en `PD_RST_R`, et une imbrication ajoute un niveau (`F_A_L`). Ces identifiants apparaissent dans la netlist, `data-node-id` et les repères.
- Les positions sont décalées : chaque `at (x, y)` interne se translate de la position de l’instance, et chaque relation interne pointe sur les identifiants préfixés.
- Les lignes sont conservées : chaque déclaration copiée garde la ligne de sa définition afin que diagnostics et carte source pointent sur la ligne d’origine.
- Un bloc n’accède qu’à ses propres composants : chaque identifiant interne étant préfixé, aucune référence ne peut dépendre implicitement de l’extérieur.
- L’expansion est bornée par le même plafond [`sourceCharacters`](/docs/1.11/limits) que le source, empêchant une explosion exponentielle d’instances imbriquées.
- Un bloc jamais instancié est une erreur, tout comme un bloc masquant un type natif, une définition en double, un bloc non fermé, un `expose` hors bloc ou un conflit d’identifiant entre instance et composant.

```schemd bounds="780x520" title="Strap pull-downs"
subcircuit pulldown {
  resistor:R "56 k\Omega" at (0, 0) #blue [orientation=down]
  expose line = R.in
  expose rail = R.out
}

port:RSTN "RESET" at (90, 110) #cyan
port:BOOT "BOOT" at (90, 210) #violet
port:MCU_R "to MCU" at (680, 110) #cyan
port:MCU_B "to MCU" at (680, 210) #violet
pulldown:PD_RST at (330, 300)
pulldown:PD_BOOT at (480, 300)
ground:GND "0 V" at (400, 450) #slate

RSTN.out -> MCU_R.in #purple [ortho]
BOOT.out -> MCU_B.in #violet [ortho]
PD_RST.line -> MCU_R.in #purple [ortho]
PD_BOOT.line -> MCU_B.in #violet [ortho]
PD_RST.rail -> GND.in #slate [ortho]
PD_BOOT.rail -> GND.in #slate [ortho]
```

[`parseSchematicSvg`](/docs/1.11/reading-back) relit un sous-circuit compilé sous forme de ses composants aplatis : rien dans le SVG n’indique de quel bloc ils proviennent, et le décompilateur ne devine pas.

<!-- /schemd-section -->
