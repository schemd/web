<!-- schemd-doc: id=roadmap; label=Hoja de ruta; title=Qué publicó 1.12 y qué sigue pendiente; summary=Capacidades listas para publicar, comprobaciones de verificación, orden de publicación y límites externos al compilador.; category=Contribuir; order=110 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Las ilustraciones de la hoja de ruta esbozan formas, no un circuito completo. -->

<!-- schemd-section: id=complete; eyebrow=01 / Versión; title=1.12 · Símbolos corregidos y círculos de transistor opcionales; example-title=Cross-domain 1.12 specimen -->

1.12 corrige los símbolos eléctricos, digitales, cuánticos y UML, añade `enclosure=none` en transistores (`TRANSISTOR_ENCLOSURES` y `TransistorEnclosure`), mantiene los subíndices y superíndices de las referencias lejos de sus flechas y alinea las rutas de `snapshotSchematic` con el modo de etiquetas. El contrato de versión portable cubre `115` tipos y `21` vectores.

Con 1.11, los cables se encuentran en el centro de un [punto de prueba](/docs/1.12/nets#test-points) desde cualquier lado, y su texto se sitúa arriba y a la derecha, como en una unión. Una conexión escrita dos veces produce ahora el mismo dibujo en cualquier orden de sus líneas. El lenguaje y el contrato de versión portable (`115` tipos, `21` vectores) siguen como en 1.10.

1.10 añade [referencias de tensión y corriente](/docs/1.12/references) con sentido en el compilador, la gramática, el formateador, los diagnósticos, el decompilador y el contrato de versión portable (`115` tipos, `21` vectores). Un documento sin referencias se compila en los mismos bytes que con 1.9.0.

1.9 añade inductores fijos IEC 60617-04-03-01 (`inductor [standard=iec]` y `standard="iec"` a nivel de hoja, con `valuesByType` restringiendo `type=coupled|transformer` a `ieee`) y el tipo aditivo `transformer` de cuatro terminales (`core=iron|air`, `dots=none|same|opposite`, devanados aislados `primary-in`/`primary-out` y `secondary-in`/`secondary-out`) en el compilador, el esquema, la gramática, el formateador, los diagnósticos, el decompilador y el contrato de versión portable (`115` tipos, `19` vectores).

Con core 1.8.0 puedes comprobar las conexiones y medir la hoja antes de decidir si quieres dibujarla.

1.7 añade el estándar de dibujo IEC 60617 a nivel de hoja y por componente (`standard="iec"` en resistencias y puertas lógicas clásicas, atributos de cabecera en cualquier orden, `SchematicDocument.standard` serializable y preservación de anulaciones IEEE en `@schemd/core/format`), nuevos glifos para `switch` (`spst-closed`, `pushbutton` con émbolo en T, `pushbutton-nc`), salida `<svg>` desnuda (`standalone`), `<desc>` personalizado (`description`) y renderizado `palette` compatible con CSP con atributos nativos `text-anchor` y rellenos explícitos en `gateLabel`. También corrige rutas ortogonales que se autocruzan (`#30`) con validación espacial `Buckets`, elimina claves de cadena en la rejilla de cruces para acelerar un 30% JavaScriptCore (`#31`), alinea las alturas verticales de pasivos y diodos, corrige la clasificación `component-out-of-bounds` en `@schemd/core/diagnostics` y decodifica `&#39;` en una sola pasada en `@schemd/core/decompile`. Los paquetes complementarios `@schemd/layout@0.1.1`, `@schemd/json@0.1.1` y `@schemd/mcp@0.1.1` ya están publicados en npm junto a `1.7.0`.

1.6 añade tres subrutas opcionales: `@schemd/core/grammar` (EBNF, GBNF, esquema JSON IR y el descriptor de 96 órdenes matemáticas), `@schemd/core/diagnostics` (36 subcódigos estructurados, sugerencias, `checkLabelOverlaps` y `auditSchematic`) y `@schemd/core/format` (`formatSchematicDocument`, `materializePlacements` y `patchSchematicSource`), con +0 bytes minificados en los paquetes `Compiler`, `Package` y `Schema`, cero sobrecoste en la ruta de compilación, una corrección en tiempo lineal de la expresión regular `subcircuit` y 270/270 SVG del corpus idénticos byte por byte (`dist/`: 41 archivos, 232,291 bytes; paquete npm: 86,310 bytes comprimidos / 246,297 bytes descomprimidos / 44 archivos y 16 entradas públicas verificadas). El parche 1.6.1 mantiene cada byte idéntico a 1.6.0 eliminando cuellos de botella cuadráticos con indexación espacial 2D `Buckets` y mapas de extremos (hasta 37.5× más rápido en casos de estrés), añadiendo un disparo exacto en L de un giro en el trazador, reduciendo todas las métricas de paquetes raíz, esquema y subrutas opcionales en minificado, gzip-9 y brotli-11, desacoplando `@schemd/core/netlist` del fragmento de disposición y consolidando los fragmentos internos en `_core.js` (`dist/`: 39 archivos, 225,231 bytes, −3.0%; paquete npm: 84,726 bytes comprimidos / 239,237 bytes descomprimidos / 42 archivos).

1.5 añade control declarativo de visibilidad (`labels=both|value|id|none` en el bloque o en el componente) y ubicación lateral (`label-pos=auto|top|bottom|left|right`) en todos los tipos no UML, amplía la matemática integrada de 23 a 96 órdenes (las 49 letras griegas, 35 símbolos adicionales de ingeniería y física, envoltorios rectos `\text`/`\mathrm`/`\rm`, escapes de espaciado y 38 avances compactos de Arial), y sustituye los recorridos cuadráticos y cúbicos de trazado en una sola red, Dijkstra de lazos y uniones en T por pasadas O(E log E) (25.0× más rápido en un peine de 512 derivaciones y 9.1× en una malla de 16×16), reduciendo `dist/` de 209,354 a 202,278 bytes (−3.4%). Todo documento que omita las nuevas opciones de etiquetas se compila a los mismos bytes que con 1.4.0. El parche 1.5.1 mantiene cada byte idéntico a 1.5.0 acelerando la compilación en caliente entre 1.15× y 1.57×, reduciendo `dist/` a 192,448 bytes (32 archivos) y omitiendo `CHANGELOG.md` del paquete de npm para bajar el tamaño descomprimido de 309,870 a 205,303 bytes (−33.7%, 35 archivos).

1.4, publicada el 1 de diciembre de 2026, permitió omitir los límites del lienzo (`bounds="auto"` o `bounds` omitido) y las coordenadas de los componentes, colocados de forma determinista a partir de los cables. La compilación y el trazado fueron entre 2× y 5× más rápidos, `dist/` se redujo más de un 53% y `@schemd/core/schema` un 75.5%.

1.3 especificó lo que acepta cada tipo de componente mediante datos. `@schemd/core/schema` proporciona las opciones de cada tipo, con sus tipos de datos, intervalos y valores predeterminados, y `describeComponentPorts` enumera los terminales de un componente con cualquier conjunto de opciones. Una prueba del compilador verifica el esquema frente al analizador para cada tipo y opción, por lo que no puede desactualizarse. 1.3.1 corrigió los símbolos de polaridad de baterías y fuentes para que coincidan con sus terminales.

1.2 hizo opcional la etiqueta entre comillas. Una unión, un punto de prueba o una puerta cuyo símbolo ya indica lo que es pueden declararse sin ella y muestran solo su designador. Todos los documentos de 1.1 se compilaban con los mismos bytes y el cambio añadió 35 bytes a la ruta de compilación. La solicitud procedía del conversor de CircuiTikZ que se está desarrollando en [schemd/circuitikz](https://github.com/schemd/circuitikz), que no dispone de una etiqueta para un componente que el TeX dejó sin etiquetar.

1.1 añadió [`fit=wires`](/docs/1.12/fit), que alinea las líneas de una puerta de varios cúbits o los pines de un bloque con los cables que llegan a ellos, y alineaciones que colocan un [terminal](/docs/1.12/placement#terminals) a la altura de otro componente. Ejecutar la búsqueda de distribución con componentes ajustados también encontró dos defectos y ambos se corrigieron. Una conexión repetida entre extremos de uniones hacía fallar el compilador, y el terminal de la línea inferior de una puerta de varias líneas apuntaba hacia arriba, por lo que un cable hacia él pasaba por los terminales superiores.

1.0 reconstruyó el núcleo del compilador manteniendo el mismo lenguaje y la misma API. Cada red se traza una vez sobre una retícula de enteros y crece como un árbol, y los conflictos se eliminan mediante negociación con PathFinder. Los cables declarados hacia una unión se encuentran en ella y un cable que cruza su propia red recibe un punto. Toda la geometría utiliza enteros exactos en milésimas de unidad y el texto se mide según los avances de Arial. Cada terminal de un bloque digital tiene su propia posición y `diagnoseSchematic` informa a la vez de todos los problemas de un documento, con sus columnas.

Las versiones anteriores siguen formando parte del mismo compilador: los subcircuitos y la sintaxis trunk de 0.8, `snapshotSchematic` y `parseSchematicSvg` de 0.6, la colocación relativa de 0.5 y la eliminación en 0.4 de los límites globales de componentes y conexiones. También se conservan la geometría de giros de un cuarto de vuelta, las primitivas tipadas, la semántica de redes, las comprobaciones de colisión, la inspección de listas de conexiones, las reglas estructurales de diseño, las descripciones accesibles, las pruebas aleatorias deterministas y los mapas de origen.

`^1.12.0` es la versión que debe instalarse. En la línea 1.0, 1.0.1 es el código de 1.0.0 con un número nuevo, porque se etiquetó antes de integrar las correcciones previstas; 1.0.2 contiene esas correcciones.

```schemd bounds="980x420" title="Cross-domain 1.12 specimen" labels="value" standard="iec"
source:PU12 "V_\text{pulse}" at (90, 120) #cyan [type=voltage-pulse labels=both]
inductor:LX12 "10\,\mu\text{H}" at (280, 120) #amber [label-pos=top]
transformer:TX12 "1:1" at (470, 120) #rose [core=iron dots=same labels=both]
hadamard:HQ12 "\hbar" at (670, 120) #purple [label-pos=bottom]
component:BOX12 "fixture" at (860, 290) #blue [width=150 height=80]
voltage "v_1" across TX12.primary-in -> TX12.primary-out #rose
current "i_L" along LX12.in -> LX12.out #amber [side=bottom]
```

<!-- /schemd-section -->

<!-- schemd-section: id=verification; eyebrow=02 / Comprobación; title=Publique core antes de que el sitio web lo utilice; example-title=Release signal -->

La comprobación de publicación ejecuta la comprobación de tipos y mantiene al 100% la cobertura de sentencias, ramas, funciones y líneas en 1,456 pruebas repartidas en 44 suites. Ejecuta pruebas de propiedades con entradas aleatorias acotadas y una búsqueda de propiedades con semilla sobre disposiciones aleatorias, que somete cada dibujo a las reglas que un delineante comprueba visualmente. Deben detectarse los 257 mutantes específicos, un corpus de 271 documentos debe coincidir con su línea base y deben superarse diez comprobaciones de Playwright en Chromium. Seis de ellas comparan un dibujo con una imagen de referencia idéntica píxel a píxel. Las otras cuatro abarcan los nombres accesibles ARIA, el renderizado autónomo sin hoja de estilos, los inductores y transformadores IEC, y las referencias de tensión y corriente. Las pruebas de límites del paquete instalado en las 16 entradas públicas, los presupuestos gzip y brotli-11 y los límites de latencia y escalabilidad completan la comprobación. Un generador de pruebas de contrato altera documentos reales del mismo modo que un editor a mitad de una pulsación. Después comprueba que `compileSchematic` solo lance `SchematicSyntaxError`, que `diagnoseSchematic` nunca lance excepciones y que ambos coincidan.

Estas comprobaciones demuestran las propiedades que verifican. No demuestran que un circuito sea eléctricamente seguro, correcto en el tiempo, certificado conforme a una norma o fabricable.

El orden de publicación es fijo y está automatizado. El envío de una etiqueta publica `@schemd/core` en npm y crea la publicación de GitHub a partir de la sección de esa versión en `CHANGELOG.md`, de modo que el texto se escribe una vez. El flujo de publicación rechaza una etiqueta cuya versión no tenga una entrada en el registro de cambios y lo comprueba antes de que nada llegue a npm. Después, una tarea programada del sitio web adopta la versión. Actualiza conjuntamente la dependencia y el archivo de bloqueo, regenera la instantánea de versiones a partir del documento de metadatos del propio npm, ejecuta todas las comprobaciones web y abre una solicitud de cambios. Nada se integra por sí solo, ya que una versión del compilador puede cambiar la geometría renderizada y esa es la parte que la integración continua no puede juzgar.

El orden importa porque un `dist/` enlazado solo demuestra integración local. Nunca demuestra que funcionen el archivo publicado y su mapa de exportaciones. Solo lo demuestra una instalación desde el registro y, por ese motivo, la tarea instala y nunca enlaza.

```schemd bounds="700x300" title="Release signal"
logic:HI12 "1" at (100, 120) #emerald [type=high]
testpoint:TAG12 "tag v1.12.0" at (340, 120) #cyan
load:BZ12 "buzzer" at (590, 120) #emerald [type=buzzer]

HI12.out -> TAG12.node #purple [digital line]
TAG12.node -> BZ12.in #emerald [digital line]
```

Algunos límites se mantienen deliberadamente. La rotación se limita a cuartos de vuelta. El texto se mide para una sola pila de fuentes sin motor tipográfico y se coloca sin tener en cuenta a sus vecinos. Varios cables con flecha que convergen en un pin pueden llegar desde los cuatro lados, y dos cables de una misma red pueden compartir ocasionalmente un tramo. Un componente ajustado se coloca antes de ajustarse. Los subcircuitos se aplanan en un único modelo y nunca se convierten en subhojas. Las reglas de diseño son estructurales, sin SPICE, temporización ni verificación formal. El trazado es determinista y negociado, pero acotado y sin garantía de ser óptimo, y una conversión entre una señal escalar y un bus se rechaza, sin inferirla. Deben leerse las páginas de [limitaciones](/docs/1.12/overview#limitations) y [presupuestos de recursos](/docs/1.12/limits) antes de tratar código no confiable como carga de trabajo de un servidor.

<!-- /schemd-section -->
