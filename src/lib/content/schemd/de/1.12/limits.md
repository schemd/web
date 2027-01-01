<!-- schemd-doc: id=limits; label=Ressourcenbudgets; title=Fremden Quelltext sicher kompilieren; summary=Legen Sie ein Budget pro Kompilierung fest, damit ein zu großes Dokument bereits an der überschreitenden Deklaration abgewiesen wird und nicht erst nach der Leitungsführung.; category=Sicher betreiben; order=95 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Diese Beispiele demonstrieren Budgets, keine Konnektivität. -->

Ein Dokument darf so viele Bauteile und Verbindungen deklarieren, wie es platzieren kann. Version 0.4 hat die Obergrenzen von 512 Bauteilen und 2.048 Verbindungen entfernt. Der Compiler arbeitet in beiden Größen linear, und vierundsechzigtausend Bauteile werden in etwa einer Sekunde kompiliert.

Diese Voreinstellung eignet sich für Quelltext unter Kontrolle der Host-Anwendung. Sie ist jedoch ungeeignet für Quelltext fremder Herkunft, etwa aus einem Markdown-Codeblock in einem Kommentar oder einem Feld in einem CMS. Solcher Quelltext sollte mit einem Budget kompiliert werden.

<!-- schemd-section: id=budget; eyebrow=01 / Budgets; title=Übergroße Dokumente vor der Leitungsführung abweisen; example-title=Eine kompakte Zeichnung innerhalb eines engen Budgets -->

```ts
compileSchematic(source, {
	...fence,
	limits: { components: 400, connections: 1_500, sourceCharacters: 64_000 }
});
// SchematicSyntaxError: Line 401: Schematic exceeds the 400 component limit.
```

Die Zurückweisung erfolgt bereits beim Parsen, genau an der Deklaration, welche die Obergrenze überschreitet. Bis dahin wurde weder Geometrie geprüft noch eine Leitung geführt oder Markup erzeugt. Genau darin liegt der Zweck eines Budgets: Es macht die Ablehnung kostengünstig.

```schemd bounds="720x300" title="A short figure inside a tight budget"
port:KEY "key" at (80, 150) #emerald
resistor:RS "22 k\Omega" at (300, 150) #amber
port:GPIO "GPIO 7" at (620, 150) #emerald

KEY.out -> RS.in #purple [ortho]
RS.out -> GPIO.in #emerald [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=fields; eyebrow=02 / Felder; title=Jedes Feld ist optional; example-title=Ein Korridor mit Budget -->

Jedes Feld ist optional, und ein ausgelassenes Feld behält seinen Standardwert. Ohne Angabe kompiliert der Compiler daher exakt so wie vor Einführung dieser Option. `sourceCharacters` begrenzt auch den Umfang, zu dem [Teilschaltungen](/docs/1.12/subcircuits) aufgelöst werden. Eine Instanz ist eine Kurzform für die von ihr vertretenen Deklarationen, und verschachtelte Instanzen könnten andernfalls ein kurzes Dokument unbegrenzt anwachsen lassen. `Infinity` gibt ausdrücklich keine Begrenzung an und ist der Standardwert für die beiden Zähler.

| Feld               | Standardwert | Begrenzt                                                    |
| ------------------ | ------------ | ----------------------------------------------------------- |
| `components`       | unbegrenzt   | Bauteildeklarationen                                        |
| `connections`      | unbegrenzt   | gerichtete Verbindungen                                     |
| `sourceCharacters` | 16.777.216   | gelesene UTF-16-Zeichen sowie Auflösung von Teilschaltungen |
| `wireCrossings`    | 32.768       | orthogonale Kreuzungen, bevor das Routing abbricht          |
| `svgOutputBytes`   | 268.435.456  | UTF-8-Bytes des erzeugten Markups                           |
| `placementDepth`   | 64           | längste Kette relativer Platzierungen                       |
| `routingAttempts`  | 12           | Aushandlungsrunden, bevor ein Konflikt fatal wird           |
| `maxAnnotations`   | 512          | Referenzen nach der Expansion der Teilschaltungen           |

`routingAttempts` ist das einzige Budget, dessen Aufwand bei fehlschlagenden Dokumenten anfällt. Ein Diagramm, dessen Netze im ersten Durchlauf geführt werden, verhandelt niemals und verursacht hier keine Zusatzkosten. Ein nicht routbares Diagramm hingegen durchläuft jede einzelne Runde, bevor die Diagnose eintrifft. Für fremden Quelltext sollte dieser Wert niedrig gehalten oder auf `1` gesetzt werden, um Kontakt von vornherein zu untersagen und jede Aushandlung auszuschließen.

Die übrigen Standardwerte begrenzen die Speicherbelegung, nicht die Größe des Diagramms. Sie liegen weit oberhalb jeder lesbaren Zeichnung und dienen daher als Sicherheitsnetz gegen ausufernde Eingaben. Eine Host-Anwendung, die eine eigene Richtlinie durchsetzen möchte, sollte eigene Werte festlegen.

```schemd bounds="800x370" title="A corridor with a budget"
port:PIN2 "P" at (70, 110) #emerald
capacitor:CK "C" at (330, 110) #cyan [orientation=down]
component:PACK "pack" at (330, 260) #slate [width=170 height=70]
port:POUT "Q" at (700, 110) #emerald

PIN2.out -> CK.in #purple [ortho]
CK.out -> POUT.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=contract; eyebrow=03 / Vertrag; title=Was der Compiler bei einem Budget garantiert; example-title=Versorgung und Messleitung auf einem Blatt -->

Ein Budget wird einmal pro Kompilierung aufgelöst und sowohl an den Parser als auch an den Renderer übergeben. Ein Accessor kann also nicht dem einen Durchlauf einen großzügigen und dem anderen einen strengen Wert liefern, wodurch das Dokument gegen keinen von beiden zuverlässig geprüft wäre.

Ein Budget wird nicht auf die Standardwerte begrenzt. Eine Host-Anwendung, die `svgOutputBytes` erhöht, hat bewusst entschieden, diese Speicherbelegung zuzulassen, und der Compiler respektiert diese Entscheidung.

Ein falsch geschriebener Feldname führt zu einem Fehler. `limits: { component: 4 }` wirft `Unknown compiler limit component.` Ein Limit, von dem eine Host-Anwendung glaubt, es gesetzt zu haben, das aber gar nicht greift, ist schlimmer als gar kein Limit.

`SCHEMATIC_LIMITS` liefert die Standardwerte. Die beiden unbegrenzten Zähler haben den Wert `Infinity`, den `JSON.stringify` als `null` serialisiert; eine API, die diese Werte ausgibt, benötigt daher eine Replacer-Funktion.

```schemd bounds="780x380" title="Power and sense on one sheet"
port:IN3 "input" at (90, 180) #cyan
port:OUT3 "output" at (670, 180) #emerald
port:PB3 "probe'" at (390, 300) #rose [orientation=up]
port:PT3 "monitor" at (390, 80) #rose [orientation=down]

IN3.out -> OUT3.in #purple [ortho net=POWER]
PT3.out -> PB3.out #rose [ortho net=SENSE]
```

<!-- /schemd-section -->

<!-- schemd-section: id=timeout; eyebrow=04 / Zeit; title=Ein Budget ist kein Timeout; example-title=Wenige Zeilen, echter Routing-Aufwand -->

Jedes der oben genannten Felder begrenzt eine Größe, keines davon jedoch die Laufzeit. Auch ein kleines Dokument kann beim Routing rechenintensiv sein. Jedes Netz erfordert eine Gittersuche, und der Aufwand dieser Suche entsteht durch Engpässe, wenn mehrere Netze um dieselben Kanäle konkurrieren. Die Anzahl der Deklarationen sagt darüber nur wenig aus.

Ein Budget sollte daher stets mit einer Frist kombiniert werden, die außerhalb des Kompilierungs-Workers durchgesetzt wird. Führen Sie den synchronen Compiler in einem Worker aus, den die Host-Anwendung bei Zeitüberschreitung beenden kann. Ein `AbortSignal` oder `Promise.race` um einen Aufruf im selben Thread kann ihn nicht unterbrechen. Eine Warteschlange kann zwar die Wartezeit begrenzen, laufende Berechnungen erfordern jedoch weiterhin einen abbrechbaren Worker. `wireCrossings` begrenzt insbesondere den Kreuzungsdurchlauf. Es kommt einer Aufwandsgrenze im Compiler am nächsten, ersetzt aber keinen Timeout.

```schemd bounds="740x330" title="Few lines, real routing work"
port:MI "M_1" at (80, 120) #emerald
port:MO "M_0'" at (640, 260) #cyan
port:NI "N" at (80, 260) #amber
port:NO "N'" at (640, 120) #amber

MI.out -> MO.in #purple [ortho]
NI.out -> NO.in #amber [ortho]
```

<!-- /schemd-section -->
