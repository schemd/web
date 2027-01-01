<!-- schemd-doc: id=responsive-svg; label=Responsives SVG; title=Skalieren Sie exakte Geometrie ohne Layout-Verschiebung; summary=Reservieren Sie das Seitenverhältnis, bewahren Sie die viewBox und halten Sie gedrehte Beschriftungen sowie Ports stabil.; category=Diagramme erstellen; order=50 -->

<!-- schemd-section: id=intrinsic-sizing; eyebrow=01 / Layout; title=Reservieren Sie die Zeichenfläche, bevor das SVG eintrifft; example-title=Responsiver RC-Hochpass -->

Der Compiler gibt explizite Werte für `width`, `height` und `viewBox` aus, sodass eine Seite den exakten Platz der Zeichnung bereits reservieren kann, bevor das SVG eintrifft. Der Container erhält dieselbe `aspect-ratio`, sodass sich nichts mehr verschiebt. Da die Abmessungen des Diagramms bereits vor dem Parsen feststehen, kennt die Seite seine Größe, noch bevor ein einziger Pfad gelesen wurde – genau hier zahlt sich diese Begrenzung aus.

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

Beschriftungen werden außerhalb der gedrehten Vektorgruppe ausgegeben. Text bleibt dadurch bei jeder Viewport-Größe aufrecht, und die interaktiven Port-Bereiche des Modus `full` bleiben exakt an ihren Anschlüssen ausgerichtet. Die Skalierung verändert nur die Größe; der Inhalt bleibt unverändert.

<!-- /schemd-section -->

<!-- schemd-section: id=containment; eyebrow=02 / Leistung; title=Begrenzen Sie aufwendiges Neuzeichnen im Host; example-title=Kompakte Tonschaltung -->

Eine lange Galerie profitiert von `content-visibility: auto` in Verbindung mit `contain-intrinsic-size` als Platzhalter. Ein SVG-`d`-Attribut sollte niemals animiert werden, um ein Panel zu bewegen; stattdessen sollte der Container transformiert oder ein- bzw. ausgeblendet werden. Eine Pfadanimation erzwingt in jedem Einzelbild neue Geometrieberechnungen für eine Bewegung, an der die Geometrie selbst gar nicht beteiligt ist.

```schemd bounds="700x280" title="Compact tone circuit"
logic:LO5 "0" at (90, 120) #blue [type=low]
buffer:IV5 "NOT" at (330, 120) #purple [type=schmitt-inverter]
load:SP5 "speaker" at (590, 120) #amber [type=speaker]

LO5.out -> IV5.in1 #cyan [digital line]
IV5.out1 -> SP5.in #emerald [line]
```

<!-- /schemd-section -->
