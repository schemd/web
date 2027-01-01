<!-- schemd-doc: id=output-modes; label=Ausgabemodi; title=Den schlanksten präzisen SVG-Modus wählen; summary=Statische Ausgabe, eingebettetes Theme-CSS und vollständige semantische Hooks teilen sich dieselbe Geometrie.; category=Ausgabe bereitstellen; order=60 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Diese Beispiele demonstrieren das erzeugte Markup, keine Konnektivität. -->

<!-- schemd-section: id=modes; eyebrow=01 / Ausgabe; title=Geometrie von Interaktionsdaten trennen; example-title=Identische Geometrie in jedem Modus -->

| Modus          | Fügt hinzu                                                             | Geeignet für                                              |
| -------------- | ---------------------------------------------------------------------- | --------------------------------------------------------- |
| `default`      | ausschließlich barrierefreies statisches SVG                           | Artikel, E-Mail-taugliche Exporte, unveränderliche Assets |
| `embedded-css` | isolierte Theme- und Zustandsklassen                                   | responsive Dokumente mit Theme-Unterstützung              |
| `full`         | Datenattribute für Knoten, Ports, Leitungen, Quellzeilen und Topologie | Zuordnung und Simulationen im Playground                  |

Alle Modi teilen sich dasselbe geparste Dokument, dasselbe Layout, denselben Satz an Leitungsführungen und dieselbe ViewBox. Lediglich Stilangaben und Metadaten unterscheiden sich. Die Zeichnung verschiebt sich niemals. Das Roh-SVG im Playground ist exakt die Zeichenkette, die in der Render-Ansicht dargestellt wird; daraus wird kein separater DOM-Schnappschuss rekonstruiert.

Bei aktivierten Leitungs-Hooks erhält jede Signalleitung ihre aufgelöste Topologie im Attribut `data-net-id`. Ein benanntes Netz behält den vom Autor vergebenen Namen, während ein unbenanntes Netz eine stabile Kennung `$N` erhält. Die Source-Map der Kompilierung stellt denselben Wert als `SchematicWireSource.netId` bereit; UML-Verbinder, die lediglich eine Beziehung tragen, lassen dieses Feld weg. Jeder vom Router gezeichnete Verbindungspunkt trägt die Klasse `schematic-junction`, sodass eine Host-Anwendung Verbindungen getrennt von Anschlüssen gestalten kann. Dies umfasst sowohl den Punkt, an dem ein Abzweig die Leiterbahn seines Netzes verlässt, als auch den Punkt, an dem eine Leitung ihr eigenes Netz kreuzt.

Eine mit `trunk` deklarierte Verbindung trägt weiterhin `data-wire-trunk`, und ein mit `fit=wires` deklariertes Bauteil trägt `data-fit="wires"`, sodass der Decompiler beides wieder auslesen kann. Ein ohne Beschriftung deklariertes Bauteil gibt keinen Beschriftungstext aus, und im Modus `full` bleibt sein `data-node-label` leer. Das Wurzelelement `<svg>` benennt den vermessenen Schriftarten-Stack `Arial, Helvetica, 'Liberation Sans', Arimo, sans-serif` als Standard.

```schemd bounds="760x320" title="Same geometry in every mode"
source:PK "12 V" at (90, 130) #emerald [type=battery]
switch:KS "key" at (300, 130) #amber [type=pushbutton]
load:MS "motor" at (540, 130) #emerald [type=motor]

PK.positive -> KS.in #purple [line]
KS.out -> MS.in #emerald [line]
```

Der Modus `full` verwendet diagrammlokale IDs und stellt barrierefreie Port-Ziele bereit. Skripte und externe Schriftarten werden niemals eingebettet – ebenso wenig Rasterbilder, Daten-URLs oder `foreignObject`.

<!-- /schemd-section -->

<!-- schemd-section: id=optimization; eyebrow=02 / Bytes; title=Kanonische Symbole wiederverwenden; example-title=Mehrfach verwendete Zener-Dioden -->

Identische Bauteile teilen sich eine einzige `<symbol>`-Definition. Eine geänderte Ausrichtung kostet lediglich eine Drehung der Instanz. Ein [angepasstes](/docs/1.12/fit) Gatter oder ein angepasster Block teilt seine Definition nur mit Bauteilen, deren Anschlüsse an denselben Positionen liegen, da seine Form von seinen Leitungen abhängt. Eine Bauteilfamilie, die in einem Diagramm nicht vorkommt, verursacht null zusätzliche Bytes. Daher bleibt eine große Zeichnung aus wenigen unterschiedlichen Bauteilen kompakt.

```schemd bounds="820x300" title="Repeated Zener diodes"
diode:ZA at (130, 120) #slate [type=zener]
diode:ZB at (370, 120) #rose [type=zener orientation=down]
diode:ZC at (580, 120) #rose [type=zener orientation=left]
```

Die drei Zener-Dioden teilen sich ein gemeinsames Symbol und tragen keine Beschriftungen, sodass jede Instanz lediglich eine Referenz, eine Drehung und ihr Bauteilkennzeichen beansprucht.

<!-- /schemd-section -->

<!-- schemd-section: id=standalone-csp; eyebrow=03 / CSP & Standalone; title=Reines SVG ohne Stylesheets oder Inline-Styles ausliefern; example-title=Eigenständige Messgerät- und Schalterprüfung -->

Seit Version 1.7.0 sorgen drei Render-Optionen dafür, dass die Ausgabe im Modus `default` direkt in strikten `style-src 'none'`-CSP-Umgebungen, E-Mail-Clients, CMS-Editoren und statischen Bild-Pipelines funktioniert:

- **`standalone: true`** lässt die äußeren Wrapper `<figure class="schematic-frame">` und `<figcaption>` weg, sodass die zurückgegebene Zeichenkette direkt mit `<svg` beginnt und mit `</svg>` endet – bei exakter einmaliger UTF-8-Byte-Abrechnung des Titels.
- **`description`** (bis zu 2.048 UTF-16-Codeeinheiten vor dem XML-Escaping) ersetzt den Standardtext `"N components and M connections."` innerhalb von `<desc>` und fließt in die JSON-Tupel-Signatur von `idPrefix` ein, sodass unterschiedliche Inline-Beschreibungen eindeutige ARIA-IDs erhalten.
- **`palette: 'light' | 'dark' | Readonly<Record<string, string>>`** (mit den als `SCHEMATIC_PALETTES` exportierten Voreinstellungen) löst die sechs semantischen Tokens (`amber`, `blue`, `cyan`, `emerald`, `purple`, `slate`), den über Voreinstellungen definierten Alias `rose` sowie optionale `ink`- und `surface`-Einträge in SVG-Präsentationsattribute `color="#..."` und ein optionales Hintergrund-`<rect fill="...">` auf. Seitlich verankerte Beschriftungen geben native Attribute `text-anchor="start"` bzw. `text-anchor="end"` statt Inline-`style=` aus, und interne Textmarkierungen (`gateLabel`) tragen explizites `fill="currentColor" stroke="none"`, damit Messgeräte, Multiplexer und digitale Blöcke auch ohne Host-Stylesheet lesbar bleiben.

```ts
import { compileSchematic } from '@schemd/core';

const { svg } = compileSchematic(source, {
	title: 'Self-contained meter and switch check',
	standalone: true,
	palette: 'light',
	description: '24 V supply feeding an ammeter through a normally-closed push-button.'
});
// Starts with <svg ...>, contains zero <style> tags and zero inline style= attributes.
```

```schemd bounds="auto" title="Self-contained meter and switch check" standard="iec"
source:BAT "24 V" at (80, 140) #cyan [type=battery]
switch:SW1 "Reset" at (250, 140) #rose [type=pushbutton-nc]
meter:AM1 "I_{load}" at (430, 140) #cyan [type=ammeter]
resistor:RL1 "270 \Omega" at (610, 140) #amber

BAT.positive -> SW1.in #purple [ortho]
SW1.out -> AM1.in #rose [ortho]
AM1.out -> RL1.in #cyan [ortho]
RL1.out -> BAT.negative #amber [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=without-svg; eyebrow=04 / API; title=Kompilieren ohne SVG-Ausgabe -->

Mit `render: false` erhält ein Test das Dokument samt Leitungswegen, die Blattgröße oder die Netzliste. Das Beispiel prüft die beiden Netze einer Reihenschaltung. Das gleiche Dokument lässt sich später zeichnen.

```ts
import { buildNetlist, compileSchematic, renderSchematic } from '@schemd/core';

const source = [
	'port:IN "IN" at (90, 120) #blue',
	'resistor:RS "220 ohm" at (300, 120) #amber',
	'port:OUT "OUT" at (510, 120) #emerald',
	'IN.out -> RS.in #blue [line]',
	'RS.out -> OUT.in #emerald [line]'
].join('\n');

const options = { title: 'Series branch', bounds: 'auto' } as const;
const result = compileSchematic(source, { ...options, render: false });
const { nets } = buildNetlist(result.document);
if (nets.length !== 2) throw new Error('Expected two nets');

const draw = () => renderSchematic(result.document, options);
```

`render` ist eine boolesche Compileroption. Der Compiler prüft weiterhin Eingabe und Ausgabeoptionen, platziert die Teile, berechnet die Leitungswege und erstellt die Zuordnung zum Quelltext. Nur die SVG-Ausgabe entfällt. Im Ergebnis gilt `svg === ""` und `metrics.svgBytes === 0`. Die SVG-Größenbegrenzung greift beim Schreiben der Zeichnung. Übergeben Sie das Dokument mit den Zeichenoptionen an `renderSchematic`. Die Option `render` führt bei dieser Funktion auch mit dem Wert `true` zu einem Fehler.

<!-- /schemd-section -->
