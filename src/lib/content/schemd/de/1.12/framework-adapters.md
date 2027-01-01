<!-- schemd-doc: id=framework-adapters; label=UI-Frameworks; title=Halten Sie den Compiler an einer vertrauenswürdigen Servergrenze; summary=Rendern Sie eine einzelne deterministische SVG-Zeichenkette in Svelte, React, Vue, Angular oder einer Build-Pipeline.; category=Werkzeugketten verbinden; order=80 -->

<!-- schemd-section: id=server-boundary; eyebrow=01 / Host-Anwendung; title=Kompilieren Sie außerhalb des reaktiven Komponentenzustands; example-title=Framework-neutraler Quelltext -->

Der Vertrag passt in einen Satz: Nehmen Sie den Quelltext und einen validierten Codeblock-Kopf, rufen Sie `compileSchematic` auf und binden Sie das vertrauenswürdige Ergebnis ein. Eine Host-Anwendung sollte niemals eine DOM-Implementierung importieren und niemals neu kompilieren, nur weil sich ein unabhängiger Teil des Oberflächenzustands geändert hat. Der Compiler ist eine reine Funktion von Quelltext und Codeblock-Kopf. Wenn Sie ihn auch so behandeln, bleibt die Komponente leichtgewichtig.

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

In Svelte wird das SVG allein aus Quelltext und Codeblock-Kopf abgeleitet, während React auf denselben beiden Werten memoisiert, sodass ein erneutes Rendern bei unveränderten Eingaben keinerlei Kosten verursacht. Vue und Angular übergeben die Zeichenkette über ihre Schnittstelle für vertrauenswürdiges HTML. Diese Schnittstelle ist ausschließlich für die Ausgabe des Compilers vorgesehen. Beliebiges Benutzer-HTML darf sie niemals passieren.

<!-- /schemd-section -->
