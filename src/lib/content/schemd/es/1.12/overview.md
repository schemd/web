<!-- schemd-doc: id=overview; label=Inicio rápido; title=Primeros pasos con schemd 1.12.0; summary=Compile diagramas de ingeniería de varios dominios en SVG con trazado de conexiones, determinista y accesible, con referencias de tensión y corriente, símbolos IEC 60617, renderizado diferido y salida compatible con CSP.; category=Primeros pasos; order=10 -->

Símbolos eléctricos, digitales, cuánticos y UML corregidos, círculos de transistor opcionales con `enclosure=none` y subíndices o superíndices de referencias separados de sus flechas. [Vea las novedades de 1.12.0](/docs/1.12/overview#symbols-1-12).

<!-- schemd-section: id=first-file; draws=js; title=Ejecute primero un archivo; example-title=Divisor de tensión -->

Instale el compilador, guarde esto como `draw.mjs` y ejecútelo con Node.js 24 o posterior. Escribe `divider.svg`, que se abre en cualquier navegador.

```sh
npm i @schemd/core
```

```js
// draw.mjs
import { writeFileSync } from 'node:fs';
import { compileSchematic } from '@schemd/core';

const source = `source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "4.7 kΩ" at (250, 80) #amber
resistor:R2 "1 kΩ" at (410, 160) #cyan [orientation=down label-pos=right]
ground:G1 at (250, 300) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> R2.in #cyan [ortho net=vout]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]`;

const { svg } = compileSchematic(source, {
	title: 'Voltage divider',
	bounds: 'auto',
	standalone: true,
	palette: 'light'
});
writeFileSync('divider.svg', svg);
```

```sh
node draw.mjs
```

Cada línea declara un componente o un cable. Cambie `4.7 kΩ`, ejecútelo de nuevo y el dibujo se actualiza. Si una línea no se puede dibujar, el error indica esa línea y no se escribe ningún archivo.

<!-- /schemd-section -->

<!-- schemd-section: id=install; eyebrow=01 / Instalación; title=Compile en el servidor; example-title=Microphone preamplifier; example-summary=Un condensador de acoplamiento, una resistencia de polarización y un amplificador no inversor con una ganancia aproximada de 46. -->

El compilador se instala desde npm y recibe una cadena. No necesita DOM ni archivos de fuentes, por lo que se ejecuta durante una compilación o dentro de un controlador de solicitudes. También puede llamarse desde un worker del navegador o una prueba.

```ts
import { compileSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="1000x640" title="Microphone preamplifier"')!;
const { svg, document, metrics, sourceMap, routing } = compileSchematic(source, fence);
```

Una pasada devuelve varios resultados. `svg` es el dibujo y `document` es el modelo validado que lo sustenta. `metrics` registra el coste de la compilación, `sourceMap` vincula cada componente y cable con la línea que lo declaró y `routing` informa del trabajo que requirió el trazador. El modelo nunca se reconstruye analizando de nuevo el SVG.

Esta figura representa un preamplificador de micrófono. Un condensador bloquea el nivel de continua del micrófono, una resistencia de 100 kΩ mantiene la entrada del amplificador a tierra y el amplificador eleva la señal al nivel de línea. Como el circuito se declara mediante su topología, es posible razonar sobre él. Una etapa no inversora tiene una ganancia de

$$
A_v = 1 + \frac{R_F}{R_G}
$$

y con $R_F = 100\,\text{k}\Omega$ y $R_G = 2.2\,\text{k}\Omega$ es aproximadamente 46, o 33 dB. Esto resulta adecuado para un micrófono dinámico, cuya salida es de unos pocos milivoltios.

```schemd bounds="1000x640" title="Microphone preamplifier"
source:MIC "mic" at (90, 250) #emerald [type=voltage-ac orientation=up]
capacitor:CIN "4.7 \mu F" at (240, 110) #cyan
junction:NB at (380, 110) #cyan
resistor:RB "100 k\Omega" at (380, 280) #amber [orientation=down]
amplifier:PRE "preamp" at (560, 130) #purple [type=opamp]
resistor:RF "100 k\Omega" at (560, 320) #amber
junction:NF at (440, 320) #purple
resistor:RG "2.2 k\Omega" at (440, 440) #amber [orientation=down]
port:OUT "line out" at (900, 130) #emerald
ground:AG at (240, 560) #slate

MIC.positive -> CIN.in #blue [ortho]
CIN.out -> NB.node #purple [ortho]
NB.node -> PRE.positive #purple [ortho]
NB.node -> RB.in #purple [ortho]
PRE.out -> RF.out #purple [ortho]
RF.in -> NF.node #amber [ortho]
NF.node -> PRE.negative #purple [ortho]
NF.node -> RG.in #purple [ortho]
PRE.out -> OUT.in #emerald [ortho marker-end=arrow]
RB.out -> AG.in #slate [ortho]
RG.out -> AG.in #slate [ortho]
MIC.negative -> AG.in #slate [ortho]
```

Las dos uniones, `NB` y `NF`, no llevan etiquetas, por lo que cada una muestra solo su nombre. Todos los cables que llegan a ellas entran directamente en el punto, porque un componente de unión es el lugar que su autor eligió para conectarlos.

<!-- /schemd-section -->

<!-- schemd-section: id=migrate; release=true; eyebrow=02 / Migración; title=Pase al esquema de 1.3; example-title=Two-pole RC ladder; example-summary=Dos secciones RC en serie; las uniones y la tierra no llevan etiqueta. -->

1.3.0 no añadió sintaxis ni cambió ningún dibujo. El parche 1.3.1 descrito más abajo corrige los símbolos de polaridad de las fuentes. En 1.3.0, todos los documentos de 1.2 se compilaban con los mismos bytes: el corpus de 270 documentos del compilador era idéntico byte por byte al de 1.2.0 y la ruta de compilación conservaba su tamaño.

Lo que añade 1.3 es una descripción del lenguaje para las herramientas. `@schemd/core/schema` enumera todos los tipos de componentes con sus opciones, y para cada opción indica su tipo, los valores o el intervalo que acepta y su valor predeterminado:

```ts
import { SCHEMATIC_COMPONENT_SCHEMAS, describeComponentPorts } from '@schemd/core/schema';

SCHEMATIC_COMPONENT_SCHEMAS.mux.options.find((option) => option.name === 'inputs');
// { name: 'inputs', type: 'integer', min: 1, max: 32, default: 2, defaultsByType: { demux: 1 } }

describeComponentPorts('mux', { type: 'demux' });
// ['in1', 'out1', 'out2', 'select', 'enable']
```

Un editor puede enumerar lo que acepta un tipo sin copiar una tabla a mano, y la lista no puede desactualizarse, porque una prueba del compilador la verifica frente al analizador para cada tipo y opción. Los puertos dependen de las opciones, por lo que `describeComponentPorts` consulta al propio analizador. El esquema es una entrada independiente, de modo que una aplicación que solo compila nunca lo carga. La [referencia de componentes](/docs/1.12/component-reference#schema) amplía esta información.

Si se migra desde 1.1, siguen siendo aplicables las [notas de 1.2](/docs/1.2/overview#migrate): un componente puede declararse sin etiqueta y, en ese caso, muestra solo su designador.

```schemd bounds="980x480" title="Two-pole RC ladder"
port:VIN "V_{in}" at (90, 120) #emerald
resistor:R1 "1 k\Omega" at (250, 120) #amber
junction:N1 at (400, 120) #cyan
capacitor:C1 "33 nF" at (400, 260) #cyan [orientation=down]
resistor:R2 "10 k\Omega" at (560, 120) #amber
junction:N2 at (710, 120) #cyan
capacitor:C2 "10 nF" at (710, 260) #cyan [orientation=down]
port:VOUT "V_{out}" at (880, 120) #emerald
ground:G1 at (560, 400) #slate

VIN.out -> R1.in #purple [ortho]
R1.out -> N1.node #purple [ortho]
N1.node -> C1.in #cyan [ortho]
N1.node -> R2.in #cyan [ortho]
R2.out -> N2.node #purple [ortho]
N2.node -> C2.in #cyan [ortho]
N2.node -> VOUT.in #emerald [ortho marker-end=arrow]
C1.out -> G1.in #slate [ortho]
C2.out -> G1.in #slate [ortho]
```

Ambas uniones y la tierra se declaran sin etiquetas. Los valores que importan, las dos resistencias y las dos capacitancias, son las únicas etiquetas de la hoja.

<!-- /schemd-section -->

<!-- schemd-section: id=draft-and-auto; release=true; title=1.4: hojas medidas y colocación inicial; example-title=Drafted RC low-pass filter; example-summary=No se escriben ni los límites del lienzo ni las coordenadas; el compilador coloca cada componente a partir de sus cables y mide la hoja alrededor. -->

La versión 1.4.0 elimina dos tipos de repetición al esbozar un circuito. El primero es el lienzo. Cuando se omite `bounds` en un bloque (`schemd title="..."`) o en las opciones, o se escribe `bounds="auto"`, los cables se trazan sobre un lienzo abierto y `compileSchematic` devuelve `sheet: { x, y, width, height }`, medida con un margen de 24 unidades alrededor de cada componente, etiqueta, traza y etiqueta de cable.

El segundo es la posición de cada componente: una declaración puede omitir `at (x, y)`, por ejemplo `resistor:R1 "10 k\Omega" #amber`, y una pasada determinista en anchura coloca entonces cada uno de esos componentes a partir de sus cables, en orden de aparición. Los componentes situados por el autor se quedan donde están. Cada coordenada derivada se informa en `placements`.

```schemd title="Drafted RC low-pass filter"
source:VS "5 V" #purple [type=voltage-dc]
resistor:RS "10 k\Omega" #amber
capacitor:CS "330 nF" #cyan [orientation=down]
ground:GS #blue

VS.positive -> RS.in #purple [ortho]
RS.out -> CS.in #purple [ortho]
CS.out -> GS.in #slate [ortho]
VS.negative -> GS.in #slate [ortho]
```

Un documento que declara `bounds` y coordenadas explícitos se compila a los mismos bytes que con 1.3.1. Las cifras de velocidad y tamaño de 1.5.0 están en la página de [Rendimiento](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=labels-and-math; release=true; title=1.5: etiquetas declarativas y matemática ampliada; example-title=Divided reference with selective labels; example-summary=labels="value" en el bloque oculta los designadores predeterminados en toda la hoja; cada componente puede anular la visibilidad y el lado junto con la notación matemática ampliada. -->

La versión 1.5.0 permite elegir qué textos dibuja un componente no UML y en qué lado se sitúan. Definir `labels="value"` en un bloque `schemd` (o `labels: 'value'` en las opciones del compilador) se aplica a toda la hoja, entre `both`, `value`, `id` y `none`. Cada componente no UML puede anular ese valor predeterminado con `[labels=...]` y mover su texto visible con `[label-pos=auto|top|bottom|left|right]`. Los tipos UML rechazan ambas opciones, y `@schemd/core/schema` las incluye en todos los esquemas no UML. Las etiquetas ocultas omiten la medición de texto, no reservan espacio de obstáculo para el trazador, ajustan más las hojas con `bounds="auto"` y no emiten elementos `<text>`.

Las etiquetas matemáticas integradas también crecen de 23 a 96 órdenes sin entorno TeX externo: las 49 órdenes griegas, 35 símbolos adicionales de ingeniería, física y cuántica, envoltorios de texto recto (`\text{...}`, `\mathrm{...}`, `\rm{...}`) en línea o justo después de `_` y `^`, y escapes de espaciado (`\,`, `\;`, `\:`, `\ `). La página de [Etiquetas matemáticas](/docs/1.12/math-labels) detalla el conjunto completo.

```schemd title="Divided reference with selective labels" labels="value"
source:VIN "V_\text{in}" at (90, 190) #purple [type=voltage-dc label-pos=left]
resistor:R1 "15\,\text{k}\ohm" at (290, 120) #amber [labels=both]
junction:MID at (480, 120) #cyan [labels=none]
resistor:R2 "12\,\text{k}\ohm" at (480, 260) #amber [orientation=down label-pos=right]
port:VOUT "V_{\mathrm{out}}" at (680, 120) #emerald [label-pos=right]
ground:GND "0\,V" at (290, 380) #blue [labels=none]

VIN.positive -> R1.in #purple [ortho]
R1.out -> MID.node #amber [ortho]
MID.node -> R2.in #purple [ortho]
MID.node -> VOUT.in #emerald [ortho marker-end=arrow]
R2.out -> GND.in #slate [ortho]
VIN.negative -> GND.in #slate [ortho]
```

Aquí `R1` vuelve a activar `labels=both`, la unión y la tierra ocultan todo el texto con `labels=none`, `R2` desplaza su valor de resistencia a la derecha, y `V_\text{in}` y `V_{\mathrm{out}}` componen subíndices rectos con espaciado y `\ohm`.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-5-1; release=true; title=1.5.1: trazado más rápido y paquete npm un tercio más pequeño -->

La versión **1.5.1** es un parche de rendimiento, salida de compilación y empaquetado sobre 1.5.0. La gramática, las API públicas, los bytes SVG emitidos, los informes de trazado, los mapas de origen y los esquemas no cambian, por lo que todo documento de 1.5.0 se compila igual y este parche comparte la documentación de 1.5.

- **Trazado y disposición más rápidos:** La compilación en caliente es entre 1.15× y 1.57× más rápida frente a 1.5.0 (por ejemplo, una malla de 10,000 componentes baja de 115.12 ms a 73.38 ms y el trazado denso 16×16 de 2.23 ms a 1.64 ms) mediante una retícula empaquetada `Uint16Array`, una ruta rápida para redes de un solo cable en `routeUnit`, inicialización diferida de ejes, reutilización de búferes de consulta espacial, unificación de cubetas de obstáculos, filtrado vertical dentro de `sweep` y cachés de una ranura en el renderizador.
- **Directorio `dist/` más compacto:** Los esquemas y códigos de reglas derivados de los registros y las anotaciones explícitas de retorno eliminan otros 5 archivos `.d.ts` internos, reduciendo `dist/` de 202,278 a 192,448 bytes (de 37 a 32 archivos, −4.9%).
- **Instalación de npm un tercio menor:** `CHANGELOG.md` (94,795 bytes) permanece en la raíz del repositorio para las publicaciones de GitHub y este sitio, y deja de incluirse en el archivo de npm. El tamaño publicado baja de 309,870 a 205,303 bytes descomprimidos (−33.7%, de 41 a 35 archivos) y de 109.9 kB a 73,691 bytes comprimidos (−33.0%).

Las cifras completas de paquetes y medianas en caliente figuran en la página de [Rendimiento](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=machine-subpaths; release=true; title=1.6: gramática opcional, diagnósticos estructurados y formateo canónico; example-title=Audited Sallen-Key low-pass stage; example-summary=Un filtro activo cuya ubicación de etiquetas y formato canónico se auditan sin añadir un solo byte al paquete del compilador. -->

La versión **1.6.0** mantiene los paquetes minificados del compilador raíz, del paquete completo y del esquema en **+0 B** (junto con una corrección en tiempo lineal de la expresión regular de cabecera `subcircuit` en `src/parser.ts` que conserva intactos la sintaxis y los SVG del corpus), y exporta tres subrutas independientes para herramientas y flujos automatizados:

- **`@schemd/core/grammar`** (`3,725 B` gzip / `3,235 B` brotli-11): exporta `SCHEMATIC_LANGUAGE_DESCRIPTOR`, `SCHEMATIC_MATH_COMMANDS` (las 96 órdenes verificadas frente a `parseMathLabel`), esquemas de cabecera, colocación y conexión, `buildSchemdEbnf()`, `buildSchemdGbnf()` (para decodificación restringida) y `buildSchemdJsonSchema()` (JSON IR Draft 2020-12). Puede explorar o descargar los cuatro artefactos en [`/grammar`](/grammar).
- **`@schemd/core/diagnostics`** (`4,145 B` gzip / `3,656 B` brotli-11): exporta `SCHEMATIC_DIAGNOSTIC_SUBCODES` (36 subcódigos tipados), `classifyDiagnostic()`, `diagnoseSchematicStructured()`, `checkLabelOverlaps()` en geometría pura (`label-label`, `label-component` y `label-wire` con `suggestedLabelPos`) y `auditSchematic()`.
- **`@schemd/core/format`** (`2,934 B` gzip / `2,640 B` brotli-11): exporta `formatSchematicDocument()`, `formatComponentDeclaration()`, `formatConnectionDeclaration()`, `materializePlacements()` (fija posiciones iniciales o relativas en coordenadas `at (x, y)` explícitas) y `patchSchematicSource()` (ediciones semánticas puntuales sin expresiones regulares frágiles).

```schemd title="Audited Sallen-Key low-pass stage" labels="value"
port:VIN "V_\text{in}" at (80, 160) #cyan [label-pos=left]
resistor:R1 "10\,\text{k}\ohm" at (240, 160) #amber [labels=both]
junction:JA at (380, 160) #cyan [labels=none]
resistor:R2 "10\,\text{k}\ohm" at (520, 160) #amber [labels=both]
junction:JB at (660, 160) #cyan [labels=none]
capacitor:C2 "10\,\text{nF}" at (660, 310) #cyan [orientation=down label-pos=right]
amplifier:U1 "unity" at (820, 180) #purple [type=opamp labels=id]
capacitor:C1 "22\,\text{nF}" at (520, 60) #teal [label-pos=top]
port:VOUT "V_\text{out}" at (990, 180) #emerald [label-pos=right]
ground:GND at (660, 440) #blue [labels=none]

VIN.out -> R1.in #rose [ortho]
R1.out -> JA.node #rose [ortho]
JA.node -> R2.in #cyan [ortho]
R2.out -> JB.node #rose [ortho]
JB.node -> U1.positive #cyan [ortho]
JB.node -> C2.in #cyan [ortho]
C2.out -> GND.in #slate [ortho]
JA.node -> C1.in #teal [ortho]
U1.out -> C1.out #teal [ortho]
U1.out -> U1.negative #purple [ortho]
U1.out -> VOUT.in #emerald [ortho marker-end=arrow]
```

Consulte [Interfaces de máquina](/docs/1.12/machine-interfaces) para ver el uso completo de las API, los endpoints HTTP (`/api/grammar`, `/api/verify`, `/api/format`) y los documentos de descubrimiento para agentes (`/llms.txt`, `/llms-full.txt`, `/SKILL.md`).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-6-1; release=true; title=1.6.1: indexación espacial, trazado en L y paquetes más pequeños -->

La versión **1.6.1** es un parche de rendimiento, deduplicación de registros y consolidación de fragmentos sobre 1.6.0. La gramática, las API públicas, los bytes SVG emitidos, los informes de trazado, los mapas de origen y los esquemas no cambian, por lo que todo documento de 1.6.0 se compila igual (`270/270` documentos del corpus y `380/380` hashes de paridad ampliada coinciden byte por byte) y este parche comparte la documentación de 1.6.

- **Pasadas cuadráticas eliminadas:** La indexación espacial 2D `Buckets` sustituye las comprobaciones `O(F²)` de cuerdas y `sweep()` en `src/layout.ts`, los recorridos lineales en `src/draft.ts` y las comparaciones por pares en `checkLabelOverlaps`, mientras que `fitComponents` preindexa conexiones por extremo y `auditSchematic` ejecuta una sola pasada de análisis cuando el documento es válido (`bezier200` 37.5×, `labelOverlaps1000` 33.4×, `line1000` 17.2×, `fit100` 4.06×, `draft300` 2.98×, `audit-dense16` 2.24×).
- **Trazado ortogonal más rápido:** `src/route.ts` añade un disparo exacto en L de un giro (`end === 3 - dir`) unificado con la ruta recta mediante `shoot()` y avance incremental sobre la retícula (`dense-16x16-routing` 1.32×, `simple-rc` 1.22×, `maximum-512-components` 1.15× en `benchmark.mjs`; en caliente `bus12` 1.57×, `bus32` 1.32×, `grid10k` 1.25×).
- **Paquetes, subrutas y archivo npm más compactos:** Todas las métricas de los paquetes raíz, del esquema y de las subrutas opcionales bajan respecto a 1.6.0 en minificado, gzip-9 y brotli-11 (`grammar` −21.3%, `format` −14.9%, `diagnostics` −9.1%, `schema` −5.2% minificado), `@schemd/core/netlist` deja de importar el fragmento de disposición y la consolidación jerárquica en Rolldown agrupa los módulos internos del compilador en `_core.js` (`dist/`: `225,231 B` / 39 archivos, −3.0%; paquete npm: `84,726 B` comprimidos / `239,237 B` descomprimidos / 42 archivos).

Las cifras completas de paquetes y medianas en caliente figuran en la página de [Rendimiento](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=iec-and-csp; release=true; title=1.7: estándares IEC 60617, glifos de interruptores y SVG autónomo para CSP; example-title=IEC interlock with push-button and closed switch; example-summary=Un esquema IEC 60617 a nivel de hoja que combina resistencias rectangulares, un pulsador normalmente cerrado, un interruptor SPST cerrado y una anulación IEEE explícita. -->

La versión **1.7.0** incorpora convenciones internacionales de dibujo y exportaciones autónomas compatibles con CSP estrictas manteniendo cero dependencias en ejecución:

- **Estándares de dibujo a nivel de hoja y por componente (`standard="ieee|iec"`):** Establezca `standard="iec"` en la cabecera Markdown (los atributos se aceptan en cualquier orden y se rechazan duplicados) o pase `{ standard: 'iec' }` a `compileSchematic` / `parseSchematic`. Cada `resistor` se dibuja con un cuerpo rectangular IEC de 52×20 en sus seis variantes (`fixed`, `variable`, `rheostat`, `potentiometer`, `thermistor`, `ldr`) y cada puerta lógica clásica adopta notación IEC 60617 conservando las anulaciones explícitas `standard=ieee` a través de `@schemd/core/format` y fronteras de Web Worker (`structuredClone`).
- **Glifos diferenciados para interruptores y pulsadores:** `switch` incorpora `type=spst-closed` (palanca cerrada contra tope) y `type=pushbutton-nc` (émbolo horizontal normalmente cerrado bajo los contactos), y actualiza `type=pushbutton` a un émbolo en T normalmente abierto sobre los contactos sin mover ninguna coordenada de terminal.
- **Salida `<svg>` desnuda, `<desc>` personalizado y `palette` para CSP:** Pase `standalone: true` para omitir `<figure>`/`<figcaption>`, `description` (hasta 2.048 unidades UTF-16 antes del escape XML) para sustituir `<desc>`, y `palette: 'light' | 'dark' | Record<string, string>` (`SCHEMATIC_PALETTES`) para emitir atributos de presentación `color="#..."` y `text-anchor` nativos sin etiquetas `<style>` ni atributos `style=` bajo `style-src 'none'`.
- **Correcciones de fiabilidad y rendimiento:** Elimina autocruces ortogonales (`#30`) con validación espacial `Buckets` en rutas serpentinas largas, sustituye claves de texto por mapas enteros para acelerar un 30% la rejilla de cruces en JavaScriptCore (`#31`), alinea las alturas verticales de pasivos y diodos, corrige la clasificación `component-out-of-bounds` en `@schemd/core/diagnostics` y decodifica `&#39;` en una sola pasada en `@schemd/core/decompile`.

```schemd bounds="auto" title="IEC interlock with push-button and closed switch" standard="iec"
source:VS "24 V" at (80, 170) #cyan [type=voltage-dc]
switch:ESTOP "Halt" at (240, 100) #rose [type=pushbutton-nc]
switch:RUN "Start" at (420, 100) #emerald [type=pushbutton]
switch:LOCK "Door" at (600, 100) #amber [type=spst-closed]
resistor:RL "4.7 k\Omega" at (780, 100) #amber
resistor:RIEEE "10 k\Omega" at (780, 260) #cyan [standard=ieee]
ground:GND at (780, 390) #slate [label-pos=bottom]

VS.positive -> ESTOP.in #purple [ortho]
ESTOP.out -> RUN.in #emerald [ortho]
RUN.out -> LOCK.in #emerald [ortho]
LOCK.out -> RL.in #amber [ortho]
RL.out -> RIEEE.in #amber [ortho]
RIEEE.out -> GND.in #cyan [ortho]
VS.negative -> GND.in #slate [ortho]
```

Consulte [Modos de salida](/docs/1.12/output-modes#standalone-csp) para `standalone`, `palette` y `description`, o explore toda la familia de paquetes (`@schemd/layout`, `@schemd/json`, `@schemd/mcp`, `@schemd/circuitikz`) en [Paquetes](/packages).

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-7-1; release=true; title=1.7.1: trazado A* más ligero y paquete de compilador más pequeño -->

La versión **1.7.1** es un parche puro de rendimiento y tamaño sobre 1.7.0. La gramática, las API públicas, los bytes SVG emitidos y las declaraciones TypeScript no cambian (`270/270` documentos del corpus y `30,000/30,000` disposiciones aleatorias coinciden byte por byte con 1.7.0), por lo que comparte la documentación de la línea 1.7.

- **Trazador A\* optimizado:** El descenso de Floyd con comparaciones perezosas por `f` reduce las comparaciones en la cola de prioridad, un atajo `hotSt` ampliado evita operaciones de cola cuando un sucesor ya es la siguiente opción y se elimina un reintento de búsqueda redundante.
- **Mejor tree-shaking y compilador más pequeño:** Las anotaciones `/* @__PURE__ */` en `COMPONENT_KINDS`, `QUANTUM_GATE_KINDS` y `SCHEMATIC_LIMITS` permiten que las aplicaciones que solo importan `compileSchematic` omitan registros sin usar. Frente a 1.7.0, el paquete del compilador se reduce en 534 bytes minificados (`126,695 B`), 147 bytes gzip (`48,963 B`, 189 B bajo el presupuesto) y 79 bytes brotli-11 (`42,888 B`).
- **Renderizador y analizador más ligeros:** El renderizador omite la recopilación de marcadores en diagramas sin cables y el analizador evita una segunda búsqueda en el mapa al leer opciones de componentes.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-1; release=true; title=1.8.1: contrato portátil de publicación, paridad gramatical y paquete menor -->

Para comprobar la compatibilidad de otra implementación con **1.8.1**, descarga [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json) y su [suma de verificación SHA-256](https://github.com/schemd/core/releases/download/v1.8.1/schemd-contract.json.sha256). El contrato incluye 114 tipos de componentes, 277 ejemplos de terminales (220 con alias) y 14 casos de prueba que cubren la conectividad y las ocho categorías de diagnóstico.

- En Markdown, `SCHEMATIC_FENCE_SCHEMA` ya indica el límite de 512 caracteres que el analizador aplica a `title`.
- En JSON IR, `buildSchemdJsonSchema()` sigue limitando `title` a 256 caracteres.

El tamaño del paquete npm descomprimido bajó de 248.177 a 240.524 bytes. Se mantienen los 16 puntos de entrada públicos.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-8-2; release=true; title=1.8.2: análisis, consultas espaciales y comprobaciones de disposición más rápidos -->

La versión **1.8.2** es una actualización de rendimiento sobre 1.8.1. La salida SVG, los diagnósticos, los 16 puntos de entrada públicos y los presupuestos de tamaño no cambian.

- **Escaneo de líneas bajo demanda en `src/parser.ts`:** Evita `split('\n')` cuando no aparece `subcircuit` y crea objetos `SourceLine` solo en las rutas que necesitan rangos, conexiones o ubicaciones relativas.
- **Ruta rápida de una celda en `src/route.ts`:** `Buckets.query` omite el sellado de época, la deduplicación y la ordenación cuando la consulta cae en una sola celda.
- **Ayudantes más ligeros de disposición y mapa de código fuente:** `insideBox` agiliza los `junction` con `labels='none'`, los obstáculos de pines sin conectar evitan `inflate(spanOf(...))` y `compileSchematic` omite la comprobación redundante mediante `buildSourceMap`.

En `darwin-arm64` (Node `v26.13.1`, medianas A/B intercaladas frente a `1.8.1` con SVG idénticos byte a byte), `vertical-stack-8000` baja de 9.943 ms a 8.260 ms (16.9% más rápido), `maximum-512` de 0.700 ms a 0.636 ms (9.1% más rápido), `dense-16x16` de 1.783 ms a 1.694 ms (5.0% más rápido) y `serpentine` de 2.116 ms a 2.094 ms (1.1% más rápido). Las cifras completas están en [Rendimiento](/docs/1.12/performance).

<!-- /schemd-section -->

<!-- schemd-section: id=inductors-and-transformer; release=true; title=1.9: Inductores fijos IEC 60617 y transformador de cuatro terminales; example-title=Filtro IEC aislado con transformador de dos devanados; example-summary=El estándar IEC 60617 a nivel de hoja dibuja el inductor fijo L1 como una barra rellena, L2 mantiene una anulación explícita IEEE y el transformador T1 aísla el primario del secundario. -->

La versión **1.9.0** añade inductores fijos IEC 60617 y un tipo `transformer` dedicado de dos devanados y cuatro terminales, manteniendo sin cambios las declaraciones heredadas de dos terminales `inductor [type=coupled|transformer]`:

- **Inductores fijos IEC 60617-04-03-01 (`inductor [standard=iec]`):** Establecer `standard="iec"` en el bloque (o `standard=iec` en un `inductor` fijo) dibuja un cuerpo rectangular relleno de 52×16 en las cuatro orientaciones, coherente con `resistor [standard=iec]` en `bounds="auto"`, renderizado `palette` compatible con CSP, `@schemd/core/format` y `@schemd/core/decompile`. Las anulaciones explícitas `[standard=ieee]` se conservan en hojas IEC. Los inductores acoplados y de transformador heredados (`type=coupled|transformer`) rechazan `standard=iec` al analizar y exponen esa restricción mediante `valuesByType` en `SCHEMATIC_COMPONENT_SCHEMAS.inductor`.
- **Tipo aditivo `transformer` de cuatro terminales:** Expone los terminales canónicos `primary-in`, `primary-out`, `secondary-in` y `secondary-out` con `core=iron|air` (predeterminado `iron`) y `dots=none|same|opposite` (predeterminado `none`) en todas las orientaciones. Los devanados primario y secundario permanecen aislados galvánicamente en `buildNetlist`, `verifyNetlist` y `describeSchematic`.
- **Contrato de versión portable v1.9.0:** Descargue [schemd-contract.json](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json) y su [suma de verificación SHA-256](https://github.com/schemd/core/releases/download/v1.9.0/schemd-contract.json.sha256) con 115 tipos de componentes y 19 vectores de conformidad.

```schemd bounds="auto" title="Isolated IEC filter with two-winding transformer" standard="iec"
source:VS "12 V" at (80, 180) #cyan [type=voltage-ac]
inductor:L1 "10 \mu H" at (260, 120) #purple
transformer:T1 "1:2" at (480, 180) #cyan [core=iron dots=same]
inductor:L2 "4.7 \mu H" at (700, 120) #amber [standard=ieee]
resistor:RL "1 k\Omega" at (860, 180) #emerald [orientation=down]
ground:G1 at (260, 310) #slate [label-pos=bottom]
ground:G2 at (700, 310) #slate [label-pos=bottom]

VS.positive -> L1.in #rose [ortho]
L1.out -> T1.primary-in #rose [ortho]
T1.primary-out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]
T1.secondary-in -> L2.in #cyan [ortho]
L2.out -> RL.in #amber [ortho]
RL.out -> G2.in #emerald [ortho]
T1.secondary-out -> G2.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=voltage-and-current; release=true; title=1.10: polaridad de la tensión y sentido de la corriente; example-title=Condensador que se carga a través de una resistencia; example-summary=Las dos marcas rojas fijan los signos que usa la ecuación de carga. -->

La versión **1.10.0** añade dos declaraciones. `voltage across A.port -> B.port` marca el primer terminal como positivo, y `current along A.port -> B.port` apunta hacia el segundo. Ninguna de las dos modifica la lista de conexiones ni el trazado, por lo que un documento de 1.9 se compila en los mismos bytes.

```schemd bounds="auto" title="Capacitor that charges through a resistor"
source:VS "5 V" at (90, 190) #cyan [type=voltage-dc orientation=up label-pos=left]
switch:S1 "t = 0" at (240, 90) #slate [type=spst]
resistor:R1 "10 k\Omega" at (410, 90) #amber
capacitor:C1 "100 \mu F" at (570, 190) #cyan [orientation=down label-pos=left]
ground:G1 at (330, 330) #slate [labels=none]

VS.positive -> S1.in #purple [ortho]
S1.out -> R1.in #purple [ortho]
R1.out -> C1.in #cyan [ortho]
C1.out -> G1.in #slate [ortho]
VS.negative -> G1.in #slate [ortho]

voltage "v_C" across C1.in -> C1.out #rose [side=right]
current "i_C" along R1.out -> C1.in #rose [pos=before]
```

En este circuito, las dos marcas fijan los signos de $i_C = C\,\mathrm{d}v_C/\mathrm{d}t$. [Tensiones y corrientes](/docs/1.12/references) explica las opciones y los errores.

- El compilador busca un lugar donde la marca no cubra ningún componente, cable ni texto. `checkLabelOverlaps` enumera las marcas que todavía cubren algo.
- `patchSchematicSource` elimina las corrientes de una conexión junto con esa conexión.
- `@schemd/core/diagnostics` tiene 41 subcódigos, cinco más que antes. `limits.maxAnnotations` permite 512 referencias por defecto.
- `SCHEMATIC_GRAMMAR_VERSION` es ahora 2, y `@schemd/json` 0.2.0 conserva las referencias entre JSON y schemd.
- El [contrato de la versión](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json) abarca 115 tipos de componente y 21 vectores de conformidad. Su [suma SHA-256](https://github.com/schemd/core/releases/download/v1.10.0/schemd-contract.json.sha256) se publica con él.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-10-1; release=true; title=1.10.1: un paquete npm más pequeño -->

La versión **1.10.1** reduce el tamaño del paquete npm. La gramática, las funciones y los tipos públicos y los dibujos son los mismos que en 1.10.0, por lo que este parche comparte la documentación de 1.10.

- El paquete descomprimido pasa de `260,277 B` a `246,729 B`, y la descarga de `92,780 B` a `89,312 B`.
- El README de npm es más corto. Sus ejemplos más largos y las notas de migración están ahora en la [guía de autoría](https://github.com/schemd/core/blob/main/docs/guide.md).
- [`schemd-core` 0.3.1](/docs/rust/0.3/getting-started), el compilador para Rust, sigue esta versión y dibuja las referencias de tensión y corriente.
- El [contrato de la versión](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json) solo se diferencia del de 1.10.0 en el número de versión. Su [suma SHA-256](https://github.com/schemd/core/releases/download/v1.10.1/schemd-contract.json.sha256) se publica con él.

<!-- /schemd-section -->

<!-- schemd-section: id=test-points; release=true; title=1.11: los cables se encuentran en un punto de prueba -->

La versión **1.11.0** cambia la forma de dibujar un punto de prueba. La gramática es la misma que en 1.10, y también la lista de conexiones de cada documento. Un dibujo guardado que tenga un punto de prueba con cables puede verse distinto, así que compare esos dibujos al actualizar.

- Los cables declarados hacia un punto de prueba se encuentran en su centro desde cualquier lado. En versiones anteriores su `node` tenía un terminal hacia la izquierda, y un cable hacia un componente situado a la derecha tenía que dar la vuelta. [Puntos de prueba](/docs/1.12/nets#test-points) muestra un ejemplo.
- El designador y la etiqueta se sitúan arriba y a la derecha del círculo, como en una unión. `label-pos=top` vuelve a colocar ambos encima del círculo.
- Un componente colocado junto a un punto de prueba mantiene su separación respecto a este texto y, por tanto, puede quedar más lejos que antes. En una hoja con `bounds` fijos, un texto que sobrepasaría el borde derecho es un error, y el mensaje indica una posición válida.
- Cuatro cables tienen un lado propio en un punto de prueba, y un quinto se conecta a su red junto al círculo. Cinco cables que terminan allí con punta de flecha son un error, como en una unión.
- Algunos documentos que antes fallaban ahora se compilan. Unos pocos muy densos ya no tienen recorrido posible.
- Cuando una conexión se escribe dos veces, el orden de las dos líneas ya no cambia el dibujo.
- [`schemd-core` 0.4.0](/docs/rust/0.4/differences#upgrade), el compilador para Rust, sigue esta versión.
- El [contrato de la versión](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json) solo se diferencia del de 1.10.1 en el número de versión. Su [suma SHA-256](https://github.com/schemd/core/releases/download/v1.11.0/schemd-contract.json.sha256) se publica con él.

<!-- /schemd-section -->

<!-- schemd-section: id=patch-1-11-1; release=true; title=1.11.1: compilación más rápida y un paquete más pequeño -->

La versión **1.11.1** compila y dibuja más rápido. La gramática, las funciones públicas y los dibujos son los mismos que en 1.11.0, por lo que este parche comparte la documentación de 1.11.

- El análisis, el trazado y la salida SVG tardan menos. Las mediciones del propio proyecto dan 1.3 veces la velocidad de 1.11.0 en una hoja de 512 componentes y 1.72 veces al dibujar de forma repetida un circuito con referencias.
- El paquete descomprimido pasa de `247,041 B` a `245,250 B`. [Rendimiento](/docs/1.12/performance#budgets) indica el tamaño de cada paquete.
- [`schemd-core` 0.4.1](/docs/rust/0.4/getting-started) para Rust se hizo para 1.11.0. Ningún dibujo ha cambiado, así que sigue coincidiendo.
- El [contrato de la versión](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json) solo se diferencia del de 1.11.0 en el número de versión. Su [suma SHA-256](https://github.com/schemd/core/releases/download/v1.11.1/schemd-contract.json.sha256) se publica con él.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols-1-12; release=true; title=1.12: símbolos corregidos, círculos de transistor opcionales y etiquetas de referencia despejadas -->

La versión **1.12.0** corrige los símbolos de las cuatro familias, añade `enclosure=none` a los transistores y mantiene los subíndices y superíndices de las etiquetas de referencia separados de sus flechas. Los pines, alias, recorridos de cables y listas de conexiones se mantienen, aunque los SVG guardados cambian.

- Use `enclosure=none` en cualquiera de los ocho tipos de transistor para omitir su círculo. `enclosure=circle` sigue siendo el valor predeterminado y se exportan `TRANSISTOR_ENCLOSURES` y `TransistorEnclosure`.
- Los ocho tipos de transistor muestran la polaridad correcta: BJT e IGBT llevan la flecha en el emisor, los JFET en la puerta y los MOSFET muestran un canal segmentado con el sustrato unido a la fuente.
- Se han corregido los símbolos eléctricos de termistores, potenciómetros, LED, fotodiodos, LDR, fuentes de corriente alterna, interruptores, relés, SCR, varactores, TRIAC y condensadores polarizados.
- Las marcas de puertas lógicas IEC permanecen derechas al girar la puerta, el texto dentro de puertas, bloques y medidores ya no recibe contorno en CSS incrustado, el terminal `enable` de los búferes triestado conecta con el símbolo y los búferes Schmitt muestran histéresis.
- Las líneas cuánticas se detienen en los símbolos huecos (`prepare`, control negativo, `delay`, `cphase` con `P` y cajas `controlled` más anchas), y `delay`/`barrier` de un solo cable conservan su altura con `fit=wires`.
- Las cajas de despliegue UML (`node`, `device`, `execution`) tienen tres caras conectadas dentro de sus límites, `package` coloca su pestaña arriba a la izquierda, los iconos de `component`/`artifact` no tocan el título y `partition` deja espacio para el nombre.
- Los subíndices sobre una flecha de `voltage` o `current` y los superíndices debajo se desplazan para librar la punta de flecha, y `checkLabelOverlaps` / `side=auto` detectan cables en ese hueco.
- `snapshotSchematic` coincide ahora con los cables trazados en cualquier modo de etiquetas.
- [`schemd-core` 0.5.0](/docs/rust/0.5/differences#upgrade), el compilador para Rust, sigue esta versión.
- El [contrato de la versión](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json) añade la opción `enclosure` en transistores con 115 tipos y 21 vectores de conformidad. Su [suma SHA-256](https://github.com/schemd/core/releases/download/v1.12.0/schemd-contract.json.sha256) se publica con él.

<!-- /schemd-section -->

<!-- schemd-section: id=limitations; eyebrow=03 / Límites; title=Lea esto antes de confiar en una compilación sin errores; example-title=Enable across an address bus; example-summary=Una línea de habilitación cruza tres líneas de dirección mediante puentes; un enlace de la red de direcciones las une con puntos. -->

Un documento que se compila es un dibujo que el compilador ha podido colocar y trazar. Esto no afirma que el circuito funcione. Una herramienta de este tipo puede fallar al dibujar con seguridad algo incorrecto, por lo que esta sección especifica hasta dónde llega esa seguridad.

- `verifyNetlist` solo realiza comprobaciones estructurales. Aplica reglas fijas a un modelo plano de las conexiones y no demuestra nada sobre el comportamiento analógico, la temporización, la impedancia ni la validez cuántica. Un resultado sin avisos significa que no se activó ninguna regla.
- El trazado es heurístico y acotado. Cada red se traza una vez sobre una retícula de canales, en un orden determinado por la geometría y nunca por el orden de declaración. Los conflictos restantes se negocian después durante un número limitado de rondas. Por ello, en los casos habituales los cables quedan donde los situaría un delineante, aunque no se demuestra que sea la solución óptima. Se rechaza un documento demasiado denso para la retícula y el error identifica el cable que no pudo colocarse.
- Una etiqueta ocupa el anclaje fijo de su componente y no tiene en cuenta a sus vecinos. En una hoja densa puede solaparse con otro componente o un cable, por lo que los componentes deben separarse al menos el ancho de una etiqueta; `@schemd/core/diagnostics` exporta `checkLabelOverlaps` para detectar esas colisiones en geometría pura y sugerir un `label-pos` libre.
- Varios cables con flecha que convergen en un pin pueden llegar desde los cuatro lados. Una punta de flecha nunca termina en una unión, por lo que cada conexión con flecha conserva su propio recorrido hasta el pin.
- Dos cables de una misma red pueden compartir ocasionalmente un tramo. Una búsqueda aleatoria amplia encontró este caso dos veces en 8,000 disposiciones y el dibujo seguía conectando lo que debía.
- Un componente `fit=wires` se coloca antes de ajustarse. La colocación relativa lo mide a partir de su forma sin ajustar, por lo que sus vecinos necesitan espacio para que crezca.
- El modelo subyacente es plano. Los subcircuitos se expanden en componentes ordinarios antes de que cualquier otra operación lea el documento, y la lista de conexiones, el SVG y el descompilador ven ese dibujo aplanado. No hay subhojas ni puertos entre páginas. Tampoco se ofrece simulación.
- `describeSchematic` informa sobre la conectividad y no asigna ningún arquetipo. Indica lo que demuestra la lista de conexiones, no la función del circuito.
- Las cifras de rendimiento publicadas son medianas en caliente obtenidas en una máquina. `bun run benchmark` proporciona las cifras para otro hardware.

```schemd bounds="860x500" title="Enable across an address bus"
port:A0 "A_0" at (100, 150) #purple
port:A0O "A_0'" at (740, 150) #emerald
port:A1 "A_1" at (100, 240) #emerald
port:A1O "A_1'" at (740, 240) #emerald
port:A2 "A_2" at (100, 330) #emerald
port:A2O "A_2'" at (740, 330) #emerald
port:LINK "bus" at (300, 75) #emerald [orientation=down]
port:LINKO "bus'" at (300, 420) #emerald [orientation=up]
port:EN "EN" at (530, 75) #rose [orientation=down]
port:ENO "EN'" at (530, 420) #rose [orientation=up]

A0.out -> A0O.in #purple [ortho net=ADDR]
A1.out -> A1O.in #purple [ortho net=ADDR]
A2.out -> A2O.in #purple [ortho net=ADDR]
LINK.out -> LINKO.out #purple [ortho net=ADDR]
EN.out -> ENO.out #rose [ortho net=ENABLE]
```

La línea de habilitación pertenece a otra red, por lo que cruza cada línea de dirección mediante un puente. El enlace, en cambio, pertenece a la propia red de direcciones. Sus cruces son un conductor que se encuentra consigo mismo, y cada uno se marca con un punto.

<!-- /schemd-section -->
