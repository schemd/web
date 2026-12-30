<!-- schemd-doc: id=references; label=Tensiones y corrientes; title=Marque tensiones y corrientes en un dibujo; summary=Añada la polaridad de una tensión y el sentido de una corriente a un esquema, elija el lugar de cada marca y consulte qué rechaza el compilador.; category=Crear diagramas; order=24 -->

<!-- schemd-expect-page: unconnected-component, disconnected-subcircuit -->

Un análisis empieza por elegir sentidos: esta tensión es positiva aquí, aquella corriente circula hacia allí. Desde 1.10, ambas decisiones pueden escribirse en el código fuente como referencias. Una referencia es una marca en el dibujo. No modifica la lista de conexiones ni el trazado.

```text
voltage "label" across A.port -> B.port #color [side=… style=…]
current "label" along A.port -> B.port #color [side=… pos=…]
```

Cada referencia ocupa una línea, junto a los componentes y las conexiones. La etiqueta y el color pueden omitirse, igual que las opciones. Una referencia sin etiqueta muestra solo su flecha o sus signos, y el color por defecto es `#slate`.

<!-- schemd-section: id=voltage; eyebrow=01 / Tensión; title=Indique el extremo positivo de una tensión; example-title=Divisor con sus tensiones y su corriente; example-summary=La flecha de cada tensión apunta a su terminal positivo, y la corriente apunta a lo largo del cable. -->

`voltage across A.port -> B.port` declara que el primer terminal es el positivo. La marca representa, por tanto, V(A) − V(B). Por defecto es una flecha cuya punta está en el terminal positivo; con `style=signs` se dibujan en su lugar un signo más y un signo menos.

```schemd bounds="auto" title="Divider with its voltages and current"
source:V1 "9 V" at (100, 200) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "2.2 k\Omega" at (290, 90) #amber
resistor:R2 "1 k\Omega" at (480, 200) #amber [orientation=down label-pos=left]
ground:G1 at (290, 350) #slate [labels=none]

V1.positive -> R1.in #purple [ortho]
R1.out -> R2.in #cyan [ortho]
R2.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]

voltage "V_1" across R1.in -> R1.out
voltage "V_2" across R2.in -> R2.out
current "I" along V1.positive -> R1.in
```

Los dos terminales pueden pertenecer a un mismo componente o a dos distintos, y no hace falta que un cable los una. Solo deben estar en puntos diferentes de la hoja.

Una referencia registra un convenio. No indica cómo está construida una fuente. En la figura siguiente, el signo más de `V_A` está en el polo negativo de la batería, de modo que la medida de `V_A` es −1,5 V. La batería y sus cables no cambian.

```schemd bounds="auto" title="Two conventions on one loop"
source:VB "1.5 V" at (120, 200) #blue [type=battery orientation=up label-pos=left]
load:LP "lamp" at (420, 200) #emerald [type=lamp orientation=down label-pos=right]

VB.positive -> LP.in #purple [ortho]
LP.out -> VB.negative #slate [ortho]

voltage "V_A" across VB.negative -> VB.positive #rose [side=right style=signs]
voltage "V_B" across LP.in -> LP.out #blue [side=left style=signs]
current "I_A" along LP.in -> VB.positive #rose
```

<!-- /schemd-section -->

<!-- schemd-section: id=current; eyebrow=02 / Corriente; title=Dirija una corriente por un cable o a través de un componente; example-title=Corrientes en un nodo; example-summary=Tres corrientes siguen cables y la cuarta atraviesa una resistencia. -->

`current along A.port -> B.port` apunta del primer terminal al segundo. Su camino debe existir en el circuito: los dos terminales están en un mismo componente o los une una sola conexión. Esa conexión puede estar declarada en el orden contrario.

```schemd bounds="auto" title="Currents at a node"
port:IN at (90, 160) #blue
junction:N1 at (330, 160) #cyan [labels=none]
resistor:RA "470 \Omega" at (560, 160) #amber
resistor:RB "1 k\Omega" at (330, 310) #amber [orientation=down label-pos=right]
port:OUT at (760, 160) #emerald
ground:G2 at (330, 440) #slate [labels=none]

IN.out -> N1.node #purple [ortho]
N1.node -> RA.in #cyan [ortho]
N1.node -> RB.in #cyan [ortho]
RA.out -> OUT.in #emerald [ortho]
RB.out -> G2.in #slate [ortho]

current "I_1" along IN.out -> N1.node
current "I_2" along N1.node -> RA.in
current "I_3" along N1.node -> RB.in [side=left]
current "I_4" along RA.in -> RA.out [side=top pos=after]
```

En `N1`, la ley de corrientes de Kirchhoff da

$$
I_1 = I_2 + I_3
$$

y el dibujo muestra ahora los signos que supone la ecuación. Si la solución devuelve un valor negativo, la corriente real circula en sentido contrario a la flecha.

Cuando dos conexiones unen los mismos terminales, el camino queda en duda y el compilador lo notifica. Conserve una sola conexión entre ellos o dirija la corriente a través de un componente.

<!-- /schemd-section -->

<!-- schemd-section: id=position; eyebrow=03 / Posición; title=Elija el lugar de la marca; example-title=Amplificador inversor con su corriente de entrada; example-summary=Una misma corriente circula por ambas resistencias, porque casi ninguna entra en el amplificador. -->

| Opción  | Corresponde a | Valores                                   | Por defecto |
| ------- | ------------- | ----------------------------------------- | ----------- |
| `side`  | ambas         | `auto`, `top`, `bottom`, `left` o `right` | `auto`      |
| `style` | `voltage`     | `arrow` o `signs`                         | `arrow`     |
| `pos`   | `current`     | `before`, `mid` o `after`                 | `mid`       |

`side` se refiere a la hoja, sea cual sea la orientación del componente. Una marca a lo largo de un camino horizontal acepta `top` o `bottom`, y una a lo largo de un camino vertical acepta `left` o `right`. `pos` desplaza una corriente a un cuarto, a la mitad o a tres cuartos de su camino.

```schemd bounds="auto" title="Inverting amplifier with its input current"
port:VI "V_{in}" at (80, 180) #blue
resistor:R1 "10 k\Omega" at (240, 180) #amber
junction:NX at (380, 180) #cyan [labels=none]
resistor:RF "100 k\Omega" at (560, 60) #amber
amplifier:U1 at (560, 200) #purple [type=opamp labels=none]
junction:NO at (720, 200) #purple [labels=none]
port:VO "V_{out}" at (860, 200) #emerald
ground:G3 at (440, 330) #slate [labels=none]

VI.out -> R1.in #rose [ortho]
R1.out -> NX.node #amber [ortho]
NX.node -> U1.negative #cyan [ortho]
NX.node -> RF.in #cyan [ortho]
RF.out -> NO.node #purple [ortho]
U1.out -> NO.node #purple [ortho]
NO.node -> VO.in #emerald [ortho]
U1.positive -> G3.in #slate [ortho]

current "I" along R1.in -> R1.out [side=bottom]
current "I" along RF.in -> RF.out [side=bottom]
voltage "V_{RF}" across RF.in -> RF.out [side=top]
```

Con `side=auto`, el compilador busca un lugar que no cubra ningún componente, cable ni texto. Se aleja del camino en pasos de 15 unidades, hasta 90, y prueba ambos lados en cada paso. Si todos los lugares cubren algo, utiliza el que menos cubre. Las referencias nunca se superponen entre sí.

[`checkLabelOverlaps`](/docs/1.11/diagnostics#structured) enumera lo que una marca todavía cubre, con el papel `annotation`. Un cable más largo o un `side` distinto suele resolverlo. En una hoja de tamaño fijo, una marca también puede alcanzar el borde, lo cual es un error. `bounds="auto"` le reserva espacio.

<!-- /schemd-section -->

<!-- schemd-section: id=blocks; eyebrow=04 / Bloques; title=Escriba referencias dentro de un subcircuito; example-title=Dos resistencias de medida de un mismo bloque; example-summary=Cada instancia da su propio número a la corriente y a la tensión. -->

Un [subcircuito](/docs/1.11/subcircuits) puede contener referencias, y cada instancia dibuja su propia copia. Los parámetros funcionan en sus etiquetas.

```schemd bounds="auto" title="Two sense resistors from one block"
subcircuit sense [n value="0.1 \Omega"] {
  resistor:RS "{{value}}" at (0, 0) #amber
  current "I_{{n}}" along RS.in -> RS.out [side=top]
  voltage "V_{{n}}" across RS.in -> RS.out [side=bottom style=signs]
  expose in = RS.in
  expose out = RS.out
}

port:P1 at (80, 110) #blue
port:P2 at (80, 300) #blue
sense:S1 at (260, 110) [n=1]
sense:S2 at (260, 300) [n=2 value="0.05 \Omega"]
port:Q1 at (440, 110) #emerald
port:Q2 at (440, 300) #emerald

P1.out -> S1.in #purple [ortho]
P2.out -> S2.in #purple [ortho]
S1.out -> Q1.in #emerald [ortho]
S2.out -> Q2.in #emerald [ortho]
```

Fuera del bloque, una referencia puede usar un terminal expuesto como `S1.in`. El compilador lo resuelve al componente interior.

<!-- /schemd-section -->

<!-- schemd-section: id=tools; eyebrow=05 / Herramientas; title=Lea y edite referencias desde código -->

El documento compilado enumera las referencias en el orden del código fuente, y el mapa de origen da la línea de cada una. Ninguna de las dos listas existe cuando el código no contiene referencias.

```ts
import { compileSchematic } from '@schemd/core';

const { document, sourceMap } = compileSchematic(source, fence);
document.annotations?.[0];
// { quantity: 'voltage', label: 'V_1', from: { componentId: 'R1', port: 'in' }, … }
sourceMap.annotations?.[0];
```

- [`formatSchematicDocument`](/docs/1.11/machine-interfaces) las escribe después de las conexiones, y [`parseSchematicSvg`](/docs/1.11/reading-back) las recupera de un dibujo generado en modo `full`.
- Cuando `patchSchematicSource` elimina una conexión, también elimina las corrientes que siguen esa conexión.
- `limits.maxAnnotations` fija cuántas referencias puede contener un documento. El valor por defecto es 512, contado tras expandir los subcircuitos.
- [`@schemd/json`](/docs/json/latest/document-format#annotations) tiene, desde la versión 0.2.0, una lista `annotations` equivalente.

<!-- /schemd-section -->

<!-- schemd-section: id=errors; eyebrow=06 / Errores; title=Qué rechaza el compilador -->

| Subcódigo                  | Significado                                                                      | Corrección                                            |
| -------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `self-annotation`          | Ambos extremos son el mismo terminal                                             | Indique dos terminales                                |
| `missing-current-branch`   | Ninguna conexión une los dos extremos de una corriente                           | Siga un cable cada vez o atraviese un solo componente |
| `ambiguous-current-branch` | Varias conexiones los unen                                                       | Conserve una de las conexiones                        |
| `competing-annotation`     | Dos referencias del mismo tipo piden el mismo lugar en un camino                 | Cambie `side` o `pos`, o elimine una                  |
| `annotation-limit`         | El documento contiene más referencias de las que permite `limits.maxAnnotations` | Elimine algunas o aumente el límite                   |

Un `side` situado a lo largo del camino es un error `geometry`, y su mensaje nombra los dos lados válidos.

<!-- /schemd-section -->
