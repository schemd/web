<!-- schemd-doc: id=markdown-adapters; label=Markdown-Pipelines; title=Kompilieren Sie nur kanonische schemd-Codeblöcke; summary=Überlassen Sie das Parsen von Fließtext dem Host und kompilieren Sie begrenzte schemd-Blöcke mit exakten Diagnosen.; category=Werkzeugketten verbinden; order=90 -->

<!-- schemd-section: id=fences; eyebrow=01 / Markdown; title=Parsen Sie die Info-Zeichenkette vor dem Blockinhalt; example-title=Testbeispiel für den Markdown-Adapter -->

Die Info-Zeichenkette wird an `parseSchematicFence` übergeben, bevor der Blockinhalt überhaupt angerührt wird. Gibt die Funktion `undefined` zurück, gehört der Block zu einem anderen Format und geht direkt zurück an den Host-Parser. Andernfalls wird der Inhalt kompiliert und im Fehlerfall `SchematicSyntaxError.line` gemeldet. Wer ein fehlerhaftes Beispiel stillschweigend abfängt, liefert es am Ende einfach mit aus.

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

Diese Website kompiliert jeden versionierten Codeblock in ihrer eigenen Testsuite. Genau das verhindert, dass Dokumentationsbeispiele zu bloßer Dekoration werden. Jede Dokumentationslinie behält ihre eigenen Beispiele. Neuere Syntax wird niemals nachträglich in eine ältere Linie aufgenommen, weshalb nur die Seiten der Linien 1.2 und 1.3 Beschriftungen weglassen.

<!-- /schemd-section -->
