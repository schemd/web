<!-- schemd-doc: id=output-modes; label=Modos de salida; title=Elija el modo SVG que necesita; summary=La salida estática, el CSS de tema integrado y los enlaces semánticos completos comparten la misma geometría.; category=Publicar resultados; order=60 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Estos ejemplos muestran el marcado emitido. -->

<!-- schemd-section: id=modes; eyebrow=01 / Salida; title=Separe la geometría de los datos de interacción; example-title=Same geometry in every mode -->

| Modo           | Añade                                                              | Uso previsto                                               |
| -------------- | ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `default`      | Solo SVG estático accesible                                        | Artículos, exportaciones para correo y recursos inmutables |
| `embedded-css` | Clases aisladas de tema y estado                                   | Documentos adaptables con tema                             |
| `full`         | Datos para nodos, terminales, cables, líneas de origen y topología | Correspondencias y simulaciones del editor                 |

Todos los modos comparten el documento analizado, la distribución, las rutas y el viewBox. Solo cambian el estilo y los metadatos. La posición del dibujo se conserva. El SVG sin procesar del editor es la cadena exacta mostrada en la vista de representación; no se reconstruye una instantánea del DOM.

Con los enlaces de cables activos, cada cable de señal incluye su topología resuelta en `data-net-id`. Una red con nombre conserva el elegido por el autor, mientras que una red anónima usa una identidad estable `$N`. El mapa de origen de la compilación expone el mismo valor como `SchematicWireSource.netId`. Los conectores UML que solo expresan una relación omiten ese campo. Cada punto de unión dibujado por el trazador lleva la clase `schematic-junction`. El contenedor puede así distinguir las uniones de los terminales, tanto donde una rama parte de una red como donde un cable cruza su propia red.

Una conexión escrita con `trunk` conserva `data-wire-trunk`, y un componente declarado con `fit=wires` conserva `data-fit="wires"`. El descompilador puede recuperar ambos datos. Un componente sin etiqueta omite su texto y, en modo `full`, emite `data-node-label` vacío. La raíz `<svg>` declara `Arial, Helvetica, 'Liberation Sans', Arimo, sans-serif` como familia de fuentes predeterminada para la que se calculó la anchura del texto.

```schemd bounds="760x320" title="Same geometry in every mode"
source:PK "12 V" at (90, 130) #emerald [type=battery]
switch:KS "key" at (300, 130) #amber [type=pushbutton]
load:MS "motor" at (540, 130) #emerald [type=motor]

PK.positive -> KS.in #purple [line]
KS.out -> MS.in #emerald [line]
```

El modo `full` conserva identificadores locales al diagrama y proporciona objetivos accesibles para los terminales. La salida excluye scripts, fuentes externas, imágenes ráster, URL de datos y `foreignObject`.

<!-- /schemd-section -->

<!-- schemd-section: id=optimization; eyebrow=02 / Bytes; title=Reutilice símbolos canónicos; example-title=Repeated Zener diodes -->

Los componentes idénticos comparten una definición `<symbol>`. La orientación solo requiere girar cada instancia. Una puerta o bloque [ajustado](/docs/1.12/fit) comparte su definición con componentes cuyos terminales ocupan las mismas posiciones, porque su forma depende de los cables. Las familias ausentes de un diagrama no añaden bytes. Por ello, un dibujo grande compuesto por pocos componentes distintos conserva un tamaño reducido.

```schemd bounds="820x300" title="Repeated Zener diodes"
diode:ZA at (130, 120) #slate [type=zener]
diode:ZB at (370, 120) #rose [type=zener orientation=down]
diode:ZC at (580, 120) #rose [type=zener orientation=left]
```

Los tres diodos Zener comparten un símbolo y omiten sus etiquetas. Cada instancia requiere una referencia, un giro y su designador.

<!-- /schemd-section -->

<!-- schemd-section: id=standalone-csp; eyebrow=03 / CSP e independiente; title=Entregue SVG desnudo sin hojas de estilo ni estilos en línea; example-title=Self-contained meter and switch check -->

Desde 1.7.0, tres opciones de renderizado permiten usar la salida en modo `default` directamente en entornos con políticas CSP estrictas (`style-src 'none'`), clientes de correo, editores CMS y flujos de imágenes estáticas:

- **`standalone: true`** omite el contenedor `<figure class="schematic-frame">` y `<figcaption>` para que la cadena devuelta comience en `<svg` y termine en `</svg>`, contabilizando los bytes UTF-8 del título una sola vez.
- **`description`** (hasta 2.048 unidades UTF-16 antes del escape XML) sustituye el texto predeterminado `"N components and M connections."` dentro de `<desc>` y participa en la firma JSON de `idPrefix` para evitar colisiones de nombres accesibles ARIA entre diagramas en línea.
- **`palette: 'light' | 'dark' | Readonly<Record<string, string>>`** (con preajustes exportados en `SCHEMATIC_PALETTES`) resuelve los seis tokens semánticos (`amber`, `blue`, `cyan`, `emerald`, `purple`, `slate`), el alias `rose` respaldado por preajustes y las entradas opcionales `ink` y `surface` en atributos SVG `color="#..."` y un `<rect fill="...">` de fondo opcional. Las etiquetas laterales emiten atributos nativos `text-anchor="start"` / `text-anchor="end"` en lugar de `style=`, y las marcas internas (`gateLabel`) incluyen `fill="currentColor" stroke="none"` explícitos para mantenerse legibles sin hoja de estilos externa.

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

<!-- schemd-section: id=without-svg; eyebrow=04 / API; title=Compilar sin dibujar -->

Usa `render: false` cuando una prueba necesite el documento con las rutas, el tamaño de la hoja o la lista de conexiones. Este ejemplo comprueba las dos redes de una rama en serie. Puedes dibujar el mismo documento más tarde.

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

`render` es una opción booleana del compilador. Se mantienen el análisis, la colocación, el trazado, el mapa del código fuente y la validación de las opciones de salida. Solo se omite la generación del SVG. El resultado tiene `svg === ""` y `metrics.svgBytes === 0`. El límite de bytes del SVG se aplica al generar el dibujo. Pasa el documento a `renderSchematic` solo con opciones de dibujo. Pasar `render` a esa función produce un error incluso si vale `true`.

<!-- /schemd-section -->
