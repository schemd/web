<!-- schemd-doc: id=subcircuits; label=Teilschaltungen; title=Schreiben Sie einen Block einmal und platzieren Sie ihn beliebig oft; summary=Definieren Sie wiederverwendbare Teilschaltungen mit Parametern und herausgeführten Anschlüssen, verschachteln Sie sie und behalten Sie die genaue Absenkung im Blick.; category=Diagramme erstellen; order=27 -->

<!-- schemd-section: id=blocks; eyebrow=01 / Blöcke; title=Definieren Sie einen Block und platzieren Sie Kopien davon; example-title=Zwei LC-Stufen; example-summary=Eine Definition, zweimal mit unterschiedlichen Werten platziert und über die herausgeführten Anschlüsse verdrahtet. -->

Reale Schaltpläne enthalten Wiederholungen. Ein Filter besteht aus zwei identischen Stufen, und eine Leiterplatte trägt oft vier identische Abblocknetzwerke. Wird jede Kopie von Hand ausgeschrieben, landet eine Korrektur leicht in einer Kopie und wird in den übrigen übersehen.

Eine Teilschaltung ist ein Block, der einmal geschrieben wird:

```text
subcircuit NAME [parameters] {
  …ordinary declarations…
  expose TERMINAL = PART.port
}
```

Anschließend wird er so oft wie nötig über seinen Namen platziert:

```text
NAME:ID at (x, y) [name=value]
```

Innerhalb der geschweiften Klammern gilt dieselbe Sprache wie überall sonst: Bauteile, Verbindungen, relative Platzierung und Kommentare. Mit `at (x, y)` angegebene Koordinaten beziehen sich auf den eigenen Ursprung des Blocks, und die Position der Instanz verschiebt den gesamten Block. Eine Instanz besitzt weder eine eigene Beschriftung noch eine eigene Farbe, da sie eine Platzierung und kein Bauteil darstellt.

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

Außerhalb des Blocks werden `L` und `C` niemals direkt angesprochen. Die Leitung führt zu `F1.out`, einem von der Definition herausgeführten Anschluss, und der Compiler löst ihn zu dem benannten inneren Anschluss auf. Dadurch lässt sich das Innere eines Blocks umbauen, ohne eine einzige Verbindung anzufassen, die ihn verwendet. Der Knotenpunkt `N` trägt keine Beschriftung, sodass jede Kopie nur ihr Bauteilkennzeichen anzeigt, `F1_N` oder `F2_N`.

<!-- /schemd-section -->

<!-- schemd-section: id=parameters; eyebrow=02 / Parameter; title=Variieren Sie jede Kopie über Parameter; example-title=Abgesicherte Lampengruppe; example-summary=Ein Block aus Sicherung und Lampe, drei Farben und drei Sicherungsnennströme. -->

Der Kopf eines Blocks deklariert die Parameter, die eine Instanz setzen darf. Jeder Parameter besitzt entweder einen Standardwert wie `fuse="1 A"` oder steht ohne Wert. Ein Parameter ohne Standardwert ist verpflichtend: Jede Instanz muss ihn angeben, andernfalls schlägt die Kompilierung fehl und benennt sowohl die Instanz als auch den Parameter.

Innerhalb des Blocks wird `{{name}}` an beliebiger Stelle einer Zeile durch den Wert der Instanz ersetzt, sei es in einer Beschriftung, einer Farbe oder einer Option. Die doppelten geschweiften Klammern sind bewusst gewählt, damit eine mathematische Beschriftung wie `V_{out}` niemals mit einem Parameter verwechselt wird.

```text
load:L "{{name}}" right-of F by 70 #{{tone}} [type=lamp]
```

Werte folgen den Regeln für Verbindungsoptionen. `tone=amber` benötigt keine Anführungszeichen, jeder Wert mit einem Leerzeichen hingegen schon. Ein unbekannter Parameter führt zu einem Kompilierungsfehler in der verursachenden Zeile. Dasselbe gilt für einen doppelt gesetzten Parameter sowie für einen `{{placeholder}}`, der im Kopf nie deklariert wurde.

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

Die drei Sicherungen unterscheiden sich, weil die drei Lampen unterschiedliche Ströme aufnehmen. Genau diese Art von Unterschied sollte über Parameter abgebildet werden: Die Struktur ist gemeinsam, die Werte variieren.

<!-- /schemd-section -->

<!-- schemd-section: id=nesting; eyebrow=03 / Verschachtelung; title=Bauen Sie Blöcke aus anderen Blöcken auf; example-title=Zweipoliges LC-Filter aus verschachtelten Stufen; example-summary=Ein zweipoliger Block aus zwei einpoligen Blöcken mit direkt durchgereichten Parametern. -->

Ein Block darf weitere Blöcke platzieren, sodass sich ein zweipoliges LC-Filter als zwei einpolige Stufen statt als vier einzelne Bauteile schreiben lässt. Parameter werden über Platzhalter durchgereicht. `lc:A at (0, 0) [l="{{l}}" c="{{c1}}"]` übergibt die Werte der äußeren Instanz an die innere. Ein herausgeführter Anschluss kann zudem einen Anschluss einer verschachtelten Instanz benennen, und der Compiler verfolgt ihn durch alle Ebenen hindurch.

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

Ein Block, der sich direkt oder über eine Kette anderer Blöcke selbst enthält, wird abgelehnt, und die Diagnose benennt den Zyklus: `Subcircuit a contains itself through a -> b -> a`.

<!-- /schemd-section -->

<!-- schemd-section: id=lowering; eyebrow=04 / Absenkung; title=Sehen Sie genau, worauf ein Block abgesenkt wird; example-title=Strap-Pull-downs; example-summary=Zwei Kopien eines Pull-down-Blocks, die auf die Bauteile PD_RST_R und PD_BOOT_R abgesenkt werden. -->

Eine Teilschaltung ist kein neuer Objekttyp. Wie die [relative Platzierung](/docs/1.11/placement) wird sie auf Deklarationen abgesenkt, die der Compiler bereits kennt, bevor irgendeine andere Phase das Dokument liest. Jeder nachfolgende Durchlauf sieht daher ein gewöhnliches flaches Dokument – von der Validierung und Leitungsführung über die Netzliste bis zum Renderer und zur Source Map. Es lohnt sich, die Regeln der Absenkung genau zu kennen, da sie unmittelbar die Ausgabe bestimmen.

- Jede innere ID erhält die Instanz-ID gefolgt vom Zeichen `_` als Präfix. `PD_RST` platziert `R` als `PD_RST_R`, und eine verschachtelte Instanz fügt eine weitere Ebene hinzu, wie bei `F_A_L`. Genau diese IDs erscheinen in der Netzliste, im Attribut `data-node-id` des SVG und als Bauteilkennzeichen.
- Positionen werden verschoben. Ein inneres `at (x, y)` verschiebt sich um die Position der Instanz, und eine innere Positionsbeziehung verweist auf die mit Präfix versehenen IDs.
- Zeilennummern bleiben erhalten. Eine kopierte Deklaration behält die Zeile der Definition bei, aus der sie stammt. Eine Diagnose zu einer Deklaration im Blockrumpf verweist auf diese Deklaration, und die Source Map ordnet jede Kopie von `R` genau jener einen Zeile zu, die es deklariert.
- Ein Block erreicht nur seine eigenen Bauteile. Jede ID innerhalb der geschweiften Klammern erhält ein Präfix, sodass ein Verweis nach außen ein nicht existierendes Bauteil anspricht. Blöcke können nicht stillschweigend von ihrer Umgebung abhängen.
- Die Expansion unterliegt einem Budget. Die expandierten Deklarationen zählen gegen dasselbe [`sourceCharacters`](/docs/1.11/limits)-Limit wie der Quelltext. Eine Instanz ist eine Kurzschreibweise für die Bauteile, für die sie steht, und ohne Obergrenze würden drei Ebenen mit je acht Instanzen aus vierzehn Zeilen 512 Bauteile erzeugen.
- Ein niemals platzierter Block ist ein Fehler. Dasselbe gilt für einen Block, der einen eingebauten Bauteiltyp verdeckt, für eine doppelte Definition, einen nicht geschlossenen Block, `expose` außerhalb eines Blocks sowie eine ID, die sich eine Instanz und ein Bauteil teilen.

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

[`parseSchematicSvg`](/docs/1.11/reading-back) liest eine kompilierte Teilschaltung wieder als ihre abgeflachten Bauteile ein. Im SVG ist nicht vermerkt, welche Bauteile aus welchem Block stammen, und der Decompiler rät dies nicht.

<!-- /schemd-section -->
