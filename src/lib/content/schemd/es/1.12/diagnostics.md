<!-- schemd-doc: id=diagnostics; label=Diagnósticos; title=Vea todos los problemas a la vez; summary=diagnoseSchematic informa de todos los problemas de un documento en una llamada, cada uno con su línea, intervalo de columnas y código estable.; category=Crear diagramas; order=47 -->

<!-- schemd-section: id=all-at-once; eyebrow=01 / Informe; title=Todos los problemas, en el orden del código fuente; example-title=The corrected high-pass filter; example-summary=El documento siguiente, una vez corregidos ambos diagnósticos. -->

`compileSchematic` se detiene en el primer problema, porque un compilador que ha encontrado un error no puede dibujar el documento. Un editor necesita todos los errores a la vez, cada uno señalando los caracteres exactos que debe subrayar. `diagnoseSchematic` proporciona esa información.

```ts
import { diagnoseSchematic, parseSchematicFence } from '@schemd/core';

const fence = parseSchematicFence('schemd bounds="760x420" title="Filter"')!;
const diagnostics = diagnoseSchematic(source, fence);
// [{ code, message, line, column, endColumn, severity }, …]
```

Solo lanza una excepción si los argumentos no constituyen un documento. Para cualquier error dentro del documento devuelve una lista en el orden del código fuente, y una lista vacía significa que el documento se compila. Con este código:

```text
source:VAC "V_{ac}" at (90, 170) #blue [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan [rating=50V]
resistor:R4 "10 k\Omega" below C9 by 80 #amber [orientation=down]
```

se devuelven ambos problemas juntos, cada uno con las columnas del token incorrecto:

```text
2:37–55  option     Option rating is not supported.
3:32–34  placement  R4 is placed relative to C9, which the document never declares.
                    Declare C9 anywhere in the document, or place R4 with at (x, y).
```

Las columnas empiezan en uno y `endColumn` es exclusivo. Por tanto, `line.slice(column - 1, endColumn - 1)` es exactamente el texto incorrecto. En la línea 2 es el final de la declaración, `#cyan [rating=50V]`, donde está la opción incorrecta, y en la línea 3 es `C9`. Cada mensaje explica cómo corregir lo que informa, además de indicar el problema.

```schemd bounds="760x600" title="The corrected high-pass filter"
source:VAC "V_{ac}" at (90, 170) #emerald [type=voltage-ac]
capacitor:C4 "680 nF" at (300, 170) #cyan
resistor:R4 "10 k\Omega" below C4 by 80 #amber [orientation=down]
ground:G4 "0 V" below R4 by 20 aligned-x with R4 #slate

VAC.positive -> C4.in #purple [ortho]
C4.out -> R4.in #purple [ortho]
R4.out -> G4.in #slate [ortho]
VAC.negative -> G4.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=codes; eyebrow=02 / Códigos; title=Un código estable para cada tipo de problema; example-title=A sound document; example-summary=Las declaraciones, las referencias y la topología son válidas, por lo que se ejecutan la colocación, la geometría y el trazado. -->

Cada diagnóstico incluye un `code` que permite a una aplicación seleccionar su comportamiento sin analizar el texto. `SCHEMATIC_DIAGNOSTIC_CODES` enumera los códigos en el orden en que los encuentra el compilador:

| Código      | Se genera por                                                                              |
| ----------- | ------------------------------------------------------------------------------------------ |
| `syntax`    | una línea que no es una declaración, una conexión ni sintaxis de bloque                    |
| `option`    | una opción desconocida, duplicada o de tipo incorrecto para el tipo indicado               |
| `limit`     | un documento que supera uno de sus [presupuestos de recursos](/docs/1.12/limits)           |
| `reference` | una conexión a un componente o terminal que no existe                                      |
| `topology`  | redes en conflicto en un terminal o un ancho de bus que no coincide                        |
| `placement` | una relación sin referencia, un ciclo, una distancia negativa o una cadena demasiado larga |
| `geometry`  | un componente fuera de los límites, cuerpos solapados o un ajuste imposible                |
| `routing`   | un cable que el trazador no pudo colocar, con indicaciones de qué mover                    |

Dos reglas mantienen la precisión de la lista. En primer lugar, una declaración que falla no genera errores en cascada. Su ID se reserva, de modo que un tipo mal escrito en una línea no reaparece como un componente desconocido en todas las líneas que se conectan a él. En segundo lugar, la geometría y el trazado solo se ejecutan en un documento cuyas declaraciones sean válidas. Dibujar un documento con una declaración incorrecta mostraría algo que el autor nunca escribió.

Las referencias reciben un tratamiento distinto. El nombre de un terminal depende del tipo de su componente y nunca de su posición. Por tanto, una colocación relativa incorrecta no oculta un terminal mal escrito en otra parte y se siguen comprobando todas las conexiones.

```schemd bounds="760x440" title="A sound document"
port:ACK2 at (100, 120) #emerald
xnor:G9 "XNOR" right-of ACK2 by 160 #purple [inputs=2]
port:SAME right-of G9 by 160 #emerald
clock:STB "CLK_EN" below G9 by 110 aligned-x with G9 #amber

ACK2.out -> G9.in1 #purple [ortho digital]
STB.out -> G9.in2 #cyan [ortho digital]
G9.out1 -> SAME.in #emerald [ortho digital]
```

<!-- /schemd-section -->

<!-- schemd-section: id=editors; eyebrow=03 / Editores; title=Subraye el texto donde se escribió; example-title=Live in the playground; example-summary=El área de pruebas subraya exactamente estas columnas mientras se escribe. -->

Un error lanzado incluye los mismos campos. `SchematicSyntaxError` tiene `line`, `column`, `endColumn` y `code`, por lo que una aplicación que compila directamente puede subrayar el problema recibido sin llamar a la API de diagnósticos:

```ts
try {
	compileSchematic(source, fence);
} catch (error) {
	if (error instanceof SchematicSyntaxError) {
		underline(error.line, error.column, error.endColumn, error.message);
	}
}
```

Una línea reescrita por un parámetro de [subcircuito](/docs/1.12/subcircuits) no incluye columna, ya que sus columnas apuntarían a texto que el autor nunca escribió. Su línea sigue apuntando a la declaración.

El [área de pruebas](/playground/1.3.0) hace precisamente esto mientras se escribe. Subraya cada intervalo informado y enumera los problemas junto al código fuente. Hasta que el documento vuelve a ser válido, permanece en pantalla el último dibujo que se compiló, atenuado.

```schemd bounds="760x340" title="Live in the playground"
port:AUD "A" at (100, 150) #rose
capacitor:CC9 "47 \mu F" right-of AUD by 150 #slate [type=polarized]
load:SPK "speaker" right-of CC9 by 150 #emerald [type=speaker]

AUD.out -> CC9.in #amber [ortho]
CC9.out -> SPK.in #purple [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=structured; eyebrow=04 / Estructurados; title=Subcódigos, sugerencias y auditoría de etiquetas; example-title=Clear labels after audit; example-summary=Desplazar a la derecha la etiqueta de valor del condensador evita cruzar trazas adyacentes. -->

Desde **1.6.0**, las aplicaciones que corrigen diagramas de forma automática pueden importar `@schemd/core/diagnostics` sin añadir un solo byte al paquete de compilación. Clasifica cada diagnóstico en uno de 41 subcódigos estables (`SCHEMATIC_DIAGNOSTIC_SUBCODES`), extrae `data` tipados (como identificadores, distancias o `validPorts`), adjunta una sugerencia `hint` y audita colisiones de etiquetas en geometría pura sin renderizar SVG:

```ts
import {
	auditSchematic,
	checkLabelOverlaps,
	diagnoseSchematicStructured
} from '@schemd/core/diagnostics';

const audit = auditSchematic(source, { bounds: 'auto', title: 'RC notch' });
if (!audit.ok) {
	// audit.diagnostics: [{ code, subcode, message, line, column, endColumn, data, hint }]
} else {
	// audit.labelOverlaps: [{ kind, subject, target, suggestedLabelPos }]
}
```

`checkLabelOverlaps` comprueba intersecciones `label-label`, `label-component` y `label-wire` con las mismas métricas compactas de Arial y la geometría de trazas que usa el renderizador. Cuando una etiqueta no UML colisiona, `suggestedLabelPos` indica el primer lado libre (`top`, `bottom`, `left` o `right`). Tanto `POST /api/verify` como el [inspector](/inspector/1.6.0) ejecutan estas comprobaciones directamente.

La versión 1.10 añadió los cinco subcódigos de las [referencias de tensión y corriente](/docs/1.12/references#errors). `checkLabelOverlaps` notifica con el papel `annotation` una referencia que cubre algo.

```schemd title="Clear labels after audit" labels="value"
port:IN6 "V_\text{in}" at (90, 140) #cyan [label-pos=left]
resistor:RA6 "8.2\,\text{k}\ohm" at (260, 140) #amber [label-pos=top]
junction:JN6 at (420, 140) #cyan [labels=none]
capacitor:CA6 "47\,\text{nF}" at (420, 280) #cyan [orientation=down label-pos=right]
port:OUT6 "V_\text{out}" at (590, 140) #emerald [label-pos=right]
ground:GN6 at (420, 410) #blue [labels=none]

IN6.out -> RA6.in #purple [ortho]
RA6.out -> JN6.node #purple [ortho]
JN6.node -> CA6.in #cyan [ortho]
JN6.node -> OUT6.in #emerald [ortho marker-end=arrow]
CA6.out -> GN6.in #slate [ortho]
```

<!-- /schemd-section -->
