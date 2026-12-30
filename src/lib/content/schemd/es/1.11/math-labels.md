<!-- schemd-doc: id=math-labels; label=Etiquetas matemáticas; title=Conserve la precisión de las etiquetas técnicas; summary=Controle la visibilidad y ubicación de las etiquetas y componga 96 órdenes matemáticas integradas con texto recto y espaciado sin medir texto en el navegador.; category=Crear diagramas; order=30 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->
<!-- Estos ejemplos muestran la tipografía y ubicación de las etiquetas. -->

<!-- schemd-section: id=scripts; eyebrow=01 / Texto; title=Componga subíndices, superíndices y símbolos sin desplazar la línea base; example-title=Math that stays upright -->

Las etiquetas de schemd admiten notación técnica sin un entorno TeX. Los grupos de `_` y `^` pueden anidarse. En 1.5.0, la tabla integrada de símbolos crece de 23 a 96 órdenes: las 49 órdenes griegas (25 minúsculas incluida `\varsigma` y 24 mayúsculas, omitiendo `U+03A2` sin asignar, generadas mediante desplazamientos de puntos de código Unicode) más 35 órdenes adicionales de ingeniería, física, cuántica y lógica, entre ellas `\varepsilon`, `\varphi`, `\ohm`, `\div`, `\mp`, `\circ`, `\degree`, `\leq`, `\geq`, `\ne`, `\approx`, `\propto`, `\equiv`, `\sim`, `\otimes`, `\dagger`, `\angle`, `\parallel`, `\perp`, `\partial`, `\nabla`, `\sum`, `\int`, `\prod`, `\neg`, `\land`, `\lor`, `\hbar`, `\ell`, `\to`, `\leftarrow`, `\leftrightarrow`, `\Rightarrow`, `\dots` y `\ldots`.

Los envoltorios de texto recto (`\text{...}`, `\mathrm{...}` y `\rm{...}`) eliminan el nombre de la orden tanto en línea como justo después de `_` o `^` (por ejemplo `V_\text{in}` y `R_{\mathrm{th}}`). Los escapes de espaciado matemático (`\,`, `\;`, `\:`, y `\ `) se expanden a espacios. Cada `tspan` generado incluye una corrección explícita de la línea base. El texto posterior a un subíndice o superíndice anidado vuelve a la línea base de su nivel superior. El giro se aplica al vector y la etiqueta permanece derecha fuera de ese grupo.

```schemd bounds="940x340" title="Math that stays upright"
source:V9 "V_\text{in}\,\varepsilon" at (110, 150) #cyan [type=current-dc]
resistor:R9 "4.7\,\text{k}\ohm" at (350, 150) #amber [orientation=down]
qgate:Q9 "R_{\mathrm{th}}" at (590, 150) #purple [parameter="\hbar\omega" phase="e^{-i\varphi t}"]
port:O9 "\langle\psi\otimes\phi\rangle" at (820, 150) #emerald
```

La anchura se calcula mediante una tabla, sin consultar el navegador ni cargar una fuente. El compilador incluye los avances de Arial, compartidos por Helvetica, Liberation Sans y Arimo, y declara esa familia como predeterminada en el SVG. En 1.5.0, la tabla compacta de avances de símbolos pasa de 19 a 38 glifos anchos y estrechos almacenados como desplazamientos ASCII de un byte (`charCode - 24`). `textLength` comprime el texto solo cuando rebasa su espacio; las etiquetas cortas conservan su anchura natural. Una etiqueta larga amplía los límites del componente antes de comprobar la posición. Así se evita `getBBox()`, una llamada que la representación en servidor no puede efectuar. Si el CSS de una página impone al SVG una fuente más ancha, las etiquetas pueden superar el espacio calculado.

<!-- /schemd-section -->

<!-- schemd-section: id=label-control; eyebrow=02 / Etiquetas; title=Controle la visibilidad y la ubicación por hoja o componente; example-title=Selective visibility and side anchors -->

Sigue siendo posible omitir la etiqueta para que el componente muestre solo su designador. En 1.5.0 también puede definirse `labels` en el bloque (`schemd ... labels="value"`, o `labels` en las opciones del compilador) y anular `labels` y `label-pos` en cualquier componente no UML:

- `labels=both|value|id|none` decide si se dibujan el designador y el valor, solo el valor, solo el designador o ninguno.
- `label-pos=auto|top|bottom|left|right` mantiene la división predeterminada (`auto`) o sitúa los textos visibles arriba, abajo, alineados a la izquierda (`text-anchor:end`) o a la derecha (`text-anchor:start`).

Los tipos UML rechazan ambas opciones. Las tuplas de valores en tiempo de ejecución (`SCHEMATIC_LABEL_MODES`, `SCHEMATIC_LABEL_POSITIONS`) y los tipos de TypeScript (`SchematicLabelMode`, `SchematicLabelPosition`) se exportan desde `@schemd/core` y `@schemd/core/types`, y `@schemd/core/schema` incluye ambas opciones en todos los tipos no UML. Los textos ocultos omiten la medición de anchura, no reservan margen de obstáculo para el trazador, reducen las hojas con `bounds="auto"` y no emiten elementos `<text>`.

```schemd title="Selective visibility and side anchors" labels="value"
resistor:RL1 "4.7\,\text{k}\ohm" at (140, 150) #emerald [labels=both label-pos=top]
capacitor:CL1 "33\,nF" at (360, 150) #cyan [label-pos=bottom]
inductor:LL1 "10\,\mu H" at (590, 150) #purple [labels=id label-pos=left]
diode:DL1 "1N914" at (800, 150) #rose [labels=none]
```

<!-- /schemd-section -->

<!-- schemd-section: id=quantum; eyebrow=03 / Cuántica; title=Use filas para definir puertas personalizadas; example-title=A custom gate that carries its matrix -->

`qgate` permite declarar una puerta personalizada y comparte la estructura de `hadamard`: longitudes de conexión, radio de las esquinas, tratamiento del foco y terminales. Las filas `parameter`, `phase` y `matrix` aumentan el cuerpo en cantidades fijas. Por ello, un operador personalizado puede incluir su definición dentro de la misma representación.

```schemd bounds="860x320" title="A custom gate that carries its matrix"
prepare:PH "|1\rangle" at (80, 130) #blue
rz:RZ9 "R_z" at (270, 130) #cyan [parameter="\theta"]
qgate:UH "U^\dagger" at (480, 130) #purple [parameter="\lambda,\,\varphi" matrix="[p,q;r,s]"]
measure:MH "M_{Z0}" at (700, 130) #emerald

PH.out -> RZ9.in #amber [quantum line]
RZ9.out -> UH.in #amber [quantum line]
UH.out -> MH.in #purple [quantum line]
```

<!-- /schemd-section -->
