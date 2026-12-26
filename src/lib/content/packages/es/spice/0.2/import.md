<!-- schemd-doc: id=import; label=Importación; title=Importe una netlist SPICE; summary=Lo que import_spice conserva, simplifica y descarta, cómo comunica cada pérdida y cómo comprueba las conexiones.; category=Guías; order=40 -->

Una netlist para un simulador contiene más de lo que puede mostrar un dibujo. `import_spice` conserva los componentes, sus conexiones y una etiqueta para cada uno. La información sobre el circuito que no cabe se comunica con su número de línea.

<!-- schemd-section: id=read; title=Lo que se lee -->

| Tarjeta                    | Se convierte en                                                                  |
| -------------------------- | -------------------------------------------------------------------------------- |
| `R`, `C`, `L`              | `resistor`, `capacitor`, `inductor`                                              |
| Parejas de `L` con una `K` | Un `transformer` con la relación de espiras como etiqueta                        |
| `D`, `Q`, `M`, `J`         | `diode` o `transistor`, con el tipo tomado de `.model`                           |
| `V`, `I`                   | `source`                                                                         |
| `E`, `G`                   | Una `source` controlada, si la tarjeta tiene dos nodos de control y una ganancia |
| `X`                        | `ic`, con los nombres de pines de `.subckt` si está en el archivo                |

Las líneas que empiezan por `+` continúan la tarjeta anterior. Los comentarios se ignoran. La primera línea es el título, como en el propio SPICE. Un archivo que empieza directamente con un componente es un error habitual, y el crate lo comunica como `missing-title` o `title-like-part`.

<!-- /schemd-section -->

<!-- schemd-section: id=losses; title=Lo que se modifica o se descarta -->

| En la netlist                                               | Resultado                                   | Código                              |
| ----------------------------------------------------------- | ------------------------------------------- | ----------------------------------- |
| `.param RV=1k`, usado como `{RV}`                           | El número se escribe en cada valor          | `inlined-parameter`                 |
| `.param` con una expresión                                  | No se resuelve, se conserva el texto        | `unresolved-parameter`              |
| Un valor que no es un número                                | Se conserva como texto                      | `unresolved-value`                  |
| `SIN(...)`                                                  | Solo la amplitud                            | `lossy-waveform`                    |
| `IC=`, `TC=`, `W=`, `L=`, un segundo valor de fuente        | Se descarta                                 | `dropped-parameter`                 |
| Las inductancias y el acoplamiento de un transformador      | Se reducen a la relación de espiras         | `lossy-transformer`                 |
| El nodo de sustrato de un MOSFET o de un transistor bipolar | Se descarta                                 | `ignored-bulk`, `ignored-substrate` |
| Otros elementos, y `E` o `G` con una expresión              | Se omiten                                   | `unsupported-element`               |
| `.ic`, `.nodeset`, `.include`, `.lib`, `.global`            | Se descarta. No se abre ningún otro archivo | `ignored-directive`                 |

Las órdenes de análisis como `.tran` y `.ac`, las órdenes de salida y un bloque `.control` no dicen nada del circuito, así que se descartan sin mensaje. Lo mismo ocurre con los parámetros de un `.model` y el contenido de un `.subckt`. Un elemento omitido falta en el dibujo, por lo que debe leer los avisos antes de usar el resultado.

<!-- /schemd-section -->

<!-- schemd-section: id=example; title=Revise los avisos -->

```rust
use schemd_spice::{ImportOptions, import_spice};

const DECK: &str = "\
* Common-emitter stage
.param RC=4.7k
VCC vcc 0 DC 12
VIN in 0 SIN(0 10m 1k)
C1 in b 10u IC=0
R1 vcc b 47k
RC vcc c {RC}
Q1 c b 0 QN
.model QN NPN(BF=200)
.tran 10u 5m
.end
";

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let circuit = import_spice(DECK, &ImportOptions::default())?;
    for warning in &circuit.warnings {
        println!("{warning}");
    }
    println!("verified: {}\n", circuit.verified);
    print!("{}", circuit.dsl);
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[inlined-parameter] line 2: parameter 'RC=4.7k' is written into the values that use it; its name is not kept
warning[lossy-waveform] line 4: 'SIN(0 10m 1k)' of 'VIN' is imported as its amplitude '10 mV'; its offset, frequency and other settings are lost
warning[dropped-parameter] line 5: 'IC=0' of 'C1' is not imported; the initial condition is lost
verified: true

source:VCC "12 V" #blue [type=voltage-dc]
source:VIN "10 mV" #blue [type=voltage-ac]
capacitor:C1 "10 \mu F" #cyan
resistor:R1 "47 k\Omega" #amber
resistor:RC "4.7 k\Omega" #amber
transistor:Q1 "QN" #emerald [type=npn]
ground:GND #slate

GND.in -> VCC.negative #slate [ortho]
VCC.negative -> VIN.negative #slate [ortho]
VIN.negative -> Q1.emitter #slate [ortho]
C1.out -> R1.out #amber [ortho net=b]
R1.out -> Q1.base #amber [ortho net=b]
RC.out -> Q1.collector #amber [ortho net=c]
VIN.positive -> C1.in #amber [ortho net=in]
VCC.positive -> R1.in #amber [ortho net=vcc]
R1.in -> RC.in #amber [ortho net=vcc]
```

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Rechace cualquier pérdida -->

Con `strict: true` las pérdidas anteriores son errores y no se devuelve código fuente. Solo dos comunicaciones siguen siendo avisos: un parámetro que se escribió en los valores y una primera línea que simplemente parece un componente.

Úselo para comprobar si un archivo describe solo la estructura y puede guardarse como dibujo. Si contiene condiciones iniciales o inclusiones, impórtelo sin el modo estricto y conserve el archivo original para la simulación.

<!-- /schemd-section -->

<!-- schemd-section: id=verify; title=Cómo se comprueban las conexiones -->

El nuevo código fuente se compila con `schemd-core`, y sus redes se comparan con los nodos de la netlist. Una diferencia es el error `topology-mismatch`. Indique `verify_topology: false` para omitir este paso. El resultado tiene entonces `verified: false`, y debería compilar usted el código fuente.

La comprobación solo abarca las conexiones. No compara los valores, que figuran en los avisos cuando han cambiado.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Dé posiciones a los componentes -->

El código fuente no tiene coordenadas. El compilador puede colocar un circuito corto, pero uno mayor se lee mejor después de [`@schemd/layout`](/docs/layout/latest/getting-started), que funciona en Node.js o en el navegador. La [página de SPICE](/packages/spice) de este sitio lo usa cuando importa allí un archivo.

<!-- /schemd-section -->
