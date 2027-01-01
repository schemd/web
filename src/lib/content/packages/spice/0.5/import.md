<!-- schemd-doc: id=import; label=Importing; title=Import a SPICE netlist; summary=What import_spice keeps, simplifies and drops, how it reports each loss, and how it checks the connections.; category=Guides; order=40 -->

A netlist for a simulator holds more than a drawing can show. `import_spice` keeps the parts, their connections and one label each. Information about the circuit that does not fit is reported with its line number.

<!-- schemd-section: id=read; title=What is read -->

| Card                 | Becomes                                                             |
| -------------------- | ------------------------------------------------------------------- |
| `R`, `C`, `L`        | `resistor`, `capacitor`, `inductor`                                 |
| `L` pairs with a `K` | One `transformer` with the turns ratio as its label                 |
| `D`, `Q`, `M`, `J`   | `diode` or `transistor`, with the type taken from `.model`          |
| `V`, `I`             | `source`                                                            |
| `E`, `G`             | A controlled `source`, if the card has two control nodes and a gain |
| `X`                  | `ic`, with pin names from `.subckt` when it is in the file          |

Lines that begin with `+` continue the card above. Comments are ignored. The first line is the title, as in SPICE itself. A deck that begins directly with a part is a common mistake, and the crate reports it as `missing-title` or `title-like-part`.

<!-- /schemd-section -->

<!-- schemd-section: id=losses; title=What is changed or dropped -->

| In the netlist                                                        | Result                                | Code                                |
| --------------------------------------------------------------------- | ------------------------------------- | ----------------------------------- |
| `.param RV=1k`, used as `{RV}`                                        | The number is written into each value | `inlined-parameter`                 |
| `.param` with an expression                                           | Not resolved, the text is kept        | `unresolved-parameter`              |
| A value that is not a number                                          | Kept as text                          | `unresolved-value`                  |
| `SIN(...)`                                                            | Only the amplitude                    | `lossy-waveform`                    |
| `IC=`, `TC=`, `W=`, `L=`, a second source value                       | Dropped                               | `dropped-parameter`                 |
| The inductances and coupling of a transformer                         | Reduced to the turns ratio            | `lossy-transformer`                 |
| The bulk node of a MOSFET, the substrate node of a bipolar transistor | Dropped                               | `ignored-bulk`, `ignored-substrate` |
| Other elements, and `E` or `G` with an expression                     | Skipped                               | `unsupported-element`               |
| `.ic`, `.nodeset`, `.include`, `.lib`, `.global`                      | Dropped. No other file is opened      | `ignored-directive`                 |

Analysis commands such as `.tran` and `.ac`, output commands and a `.control` block say nothing about the circuit, and so they are dropped with no message. The parameters of a `.model` and the contents of a `.subckt` are dropped in the same way. A skipped element is missing from the drawing, so read the warnings before you use the result.

<!-- /schemd-section -->

<!-- schemd-section: id=example; title=Look at the warnings -->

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

<!-- schemd-section: id=strict; title=Refuse any loss -->

With `strict: true` the losses above are errors, and no source is returned. Only two reports stay warnings: a parameter that was written into the values, and a first line that merely looks like a part.

Use it to test whether a deck is structural enough to be kept as a drawing. For a deck with initial conditions or includes, import it without strict mode and keep the original file for the simulation.

<!-- /schemd-section -->

<!-- schemd-section: id=verify; title=How the connections are checked -->

The new source is compiled with `schemd-core`, and its nets are compared with the nodes of the netlist. A difference is the error `topology-mismatch`. Set `verify_topology: false` to skip this step. The result then has `verified: false`, and you should compile the source yourself.

The check covers connections only. It does not compare values, which appear in the warnings when they changed.

<!-- /schemd-section -->

<!-- schemd-section: id=draw; title=Give the parts positions -->

The source has no coordinates. The compiler can place a short circuit, but a larger one is easier to read after [`@schemd/layout`](/docs/layout/latest/getting-started), which runs in Node.js or the browser. The [SPICE page](/packages/spice) of this site uses it when you import a file there.

<!-- /schemd-section -->
