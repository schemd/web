<!-- schemd-doc: id=machine-interfaces; label=Interfaces de máquina; title=Conecte agentes, analizadores y generadores; summary=Exportación opcional de gramática (EBNF, GBNF, JSON IR Schema), 41 subcódigos de diagnóstico, auditoría de etiquetas, formateo canónico, endpoints HTTP y paquetes complementarios.; category=Conectar herramientas; order=85 -->

`@schemd/core` 1.6.0 publica tres subrutas dedicadas para analizadores, decodificadores restringidos, bucles de corrección automática y generadores de código. Como cada una reside en su propia exportación, las aplicaciones que solo llaman a `compileSchematic` no añaden ningún byte a su paquete.

<!-- schemd-section: id=grammar-subpath; eyebrow=01 / Gramática; title=Exporte EBNF, GBNF y JSON Schema formales; example-title=Constrained-decoding Bell pair; example-summary=Un estado de Bell de dos cúbits cuya sintaxis, puertos, símbolo matemático y atributos de bloque se derivan directamente de @schemd/core/grammar. -->

`@schemd/core/grammar` deriva cada artefacto directamente de las tablas del compilador, de modo que las instrucciones y gramáticas generadas no pueden desactualizarse respecto al analizador:

```ts
import {
	SCHEMATIC_LANGUAGE_DESCRIPTOR,
	SCHEMATIC_MATH_COMMANDS,
	buildSchemdEbnf,
	buildSchemdGbnf,
	buildSchemdJsonSchema
} from '@schemd/core/grammar';

const ebnf = buildSchemdEbnf(); // ISO-style grammar reference
const gbnf = buildSchemdGbnf(); // llama.cpp / constrained decoding grammar
const schema = buildSchemdJsonSchema(); // Draft 2020-12 JSON IR schema
const mathCount = Object.keys(SCHEMATIC_MATH_COMMANDS).length; // 96
```

`SCHEMATIC_LANGUAGE_DESCRIPTOR` agrupa los atributos de bloque (`SCHEMATIC_FENCE_SCHEMA`), formas de colocación (`SCHEMATIC_PLACEMENT_SCHEMA`), opciones de conexión (`SCHEMATIC_CONNECTION_SCHEMA`), colores semánticos, límites de recursos, cabeceras de subcircuitos, las 96 órdenes matemáticas (envoltorios `\text`, `\mathrm`, `\rm` y escapes de espaciado) y todos los esquemas de componentes en un único objeto serializable como JSON.

Explore o descargue cada artefacto en la página de [Gramática formal](/grammar) o solicite los formatos sin procesar en `GET /api/grammar?format=ebnf|gbnf|json-schema|descriptor`.

```schemd title="Constrained-decoding Bell pair"
prepare:Q0 "|0\rangle" at (100, 120) #emerald
prepare:Q1 "|0\rangle" at (100, 260) #blue
hadamard:H0 "H" at (260, 120) #purple
cnot:CX0 at (440, 190) #cyan [fit=wires]
measure:M0 "bit_0" at (640, 120) #emerald
measure:M1 "bit_1" at (640, 260) #emerald

Q0.out -> H0.in #emerald [quantum ortho]
H0.out -> CX0.in1 #purple [quantum ortho]
Q1.out -> CX0.in2 #blue [quantum ortho]
CX0.out1 -> M0.in #cyan [quantum ortho]
CX0.out2 -> M1.in #cyan [quantum ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=diagnostics-subpath; eyebrow=02 / Diagnósticos; title=Audite errores y solapamientos estructuralmente; example-title=Non-overlapping shunt regulator; example-summary=Las elecciones explícitas de label-pos mantienen cada etiqueta fuera de cuerpos vecinos y trazas ortogonales. -->

`@schemd/core/diagnostics` envuelve los errores y la geometría del compilador en registros deterministas y procesables por máquina:

- `SCHEMATIC_DIAGNOSTIC_SUBCODES` enumera los 41 subcódigos granulares (`invalid-port`, `overlap`, `wire-no-route`, `bus-width-mismatch`, `placement-cycle`, …).
- `classifyDiagnostic(input, components)` enriquece un error con `subcode`, `data` tipados (como `validPorts` o identificadores) y un `hint` opcional.
- `diagnoseSchematicStructured(source, options)` devuelve todos los diagnósticos estructurados en una llamada sin lanzar excepciones.
- `checkLabelOverlaps(document, fence)` detecta colisiones `label-label`, `label-component` y `label-wire` con anchuras compactas de Arial y sugiere un `suggestedLabelPos` libre.
- `auditSchematic(source, options)` ejecuta diagnósticos estructurados, disposición, trazado, reglas de lista de conexiones y detección de solapamientos en una sola llamada.

```ts
import { auditSchematic } from '@schemd/core/diagnostics';

const report = auditSchematic(source, { bounds: 'auto', title: 'Shunt regulator' });
if (report.ok) {
	console.log(report.rules.length, report.labelOverlaps.length);
} else {
	console.log(report.diagnostics.map((d) => [d.subcode, d.hint]));
}
```

```schemd title="Non-overlapping shunt regulator" labels="value"
source:VS6 "12\,V" at (100, 220) #blue [type=voltage-dc label-pos=left]
resistor:RS6 "820\,\ohm" at (280, 120) #amber [label-pos=top]
junction:JR6 at (450, 120) #cyan [labels=none]
diode:DZ6 "5.1\,V" at (450, 270) #rose [type=zener orientation=up label-pos=right]
port:VR6 "V_\text{reg}" at (640, 120) #emerald [label-pos=right]
ground:GR6 at (280, 390) #blue [labels=none]

VS6.positive -> RS6.in #amber [ortho]
RS6.out -> JR6.node #amber [ortho]
JR6.node -> DZ6.cathode #rose [ortho]
JR6.node -> VR6.in #emerald [ortho marker-end=arrow]
DZ6.anode -> GR6.in #slate [ortho]
VS6.negative -> GR6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=format-subpath; eyebrow=03 / Formato; title=Formatee, materialice y parchee el DSL; example-title=Patched emitter follower; example-summary=Una etapa seguidora formateada de forma canónica con coordenadas explícitas y posición de etiqueta por componente. -->

`@schemd/core/format` vuelve a convertir AST y listas de ediciones en texto `schemd` limpio y determinista:

```ts
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource
} from '@schemd/core/format';

const nextSource = patchSchematicSource(source, [
	{ op: 'move-component', id: 'RE6', x: 460, y: 310 },
	{ op: 'set-option', id: 'RE6', key: 'label-pos', value: 'right' }
]);
```

Siete operaciones tipadas (`add-component`, `remove-component`, `move-component`, `set-label`, `set-option`, `add-connection`, `remove-connection`) permiten a los bucles de corrección automática modificar una sola declaración cada vez conservando el resto del archivo y sus comentarios.

```schemd title="Patched emitter follower"
power:VP6 "5 V" at (460, 70) #rose [type=vcc label-pos=top]
port:VIN6 "V_\text{in}" at (120, 190) #blue [label-pos=left]
resistor:RB6 "15 k\Omega" at (280, 190) #amber [label-pos=top]
transistor:Q6 "BC547" at (460, 190) #purple [type=npn label-pos=right]
resistor:RE6 "1 k\Omega" at (460, 330) #amber [orientation=down label-pos=right]
port:VO6 "V_\text{out}" at (660, 260) #emerald [label-pos=right]
ground:GE6 at (460, 460) #blue [labels=none]

VP6.in -> Q6.collector #purple [ortho]
VIN6.out -> RB6.in #blue [ortho]
RB6.out -> Q6.base #amber [ortho]
Q6.emitter -> RE6.in #purple [ortho]
Q6.emitter -> VO6.in #emerald [ortho marker-end=arrow]
RE6.out -> GE6.in #slate [ortho]
```

<!-- /schemd-section -->

<!-- schemd-section: id=endpoints-and-companions; eyebrow=04 / Ecosistema; title=Endpoints HTTP, documentos para agentes y paquetes complementarios -->

Este sitio sirve interfaces de texto y JSON aptas para máquinas directamente desde la versión instalada de `@schemd/core`:

| Ruta                                       | Formato                           | Propósito                                                                                  |
| ------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------ |
| [`/grammar`](/grammar)                     | HTML                              | Explorador interactivo de EBNF, GBNF, JSON IR Schema y las 96 órdenes matemáticas          |
| [`/api/grammar`](/api/grammar?format=ebnf) | `text/plain` / `application/json` | Descargas directas mediante `?format=ebnf\|gbnf\|json-schema\|descriptor`                  |
| `POST /api/verify`                         | `application/json`                | Verificación acotada con reglas de diseño, `labelOverlaps` y `structuredDiagnostics`       |
| `POST /api/format`                         | `application/json`                | Transformaciones `canonical`, `materialize` y `patch` con límite de frecuencia y auditoría |
| [`/llms.txt`](/llms.txt)                   | `text/plain`                      | Índice compacto para rastreadores y asistentes LLM                                         |
| [`/llms-full.txt`](/llms-full.txt)         | `text/plain`                      | Referencia completa autónoma generada a partir de los metadatos activos del núcleo         |
| [`/SKILL.md`](/SKILL.md)                   | `text/markdown`                   | Habilidad lista para cargar en agentes con ejemplos verificados y bucle de reparación      |

Para la generación sin coordenadas y la integración con Model Context Protocol fuera del compilador mínimo, tres paquetes complementarios sin dependencias en tiempo de ejecución se apoyan en estas subrutas:

- **`@schemd/json`**: valida el JSON IR estructurado (`validateSchemdJson`), convierte en ambos sentidos (`jsonToSchemd`, `schemdToJson`) y compila JSON directamente (`compileSchemdJson`).
- **`@schemd/layout`**: disposición automática determinista sin coordenadas (`layoutSchematic`) con capas por camino más largo, rieles semánticos de alimentación y tierra, reducción de cruces por baricentro, espaciado exacto con Arial y corrección automática de `label-pos`.
- **`@schemd/mcp`**: servidor MCP JSON-RPC 2.0 independiente del entorno que expone 10 herramientas, 5 recursos de gramática/esquema/UI y 3 plantillas sobre stdio o transportes propios.

<!-- /schemd-section -->
