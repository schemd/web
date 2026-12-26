<!-- schemd-doc: id=export; label=Exporting; title=Export values, sources and models; summary=How labels become SPICE values, which card each part becomes, the default models, the two dialects and strict mode.; category=Guides; order=20 -->

The exporter reads the kind of a part, its `type` option and its label. Colours and positions have no effect.

<!-- schemd-section: id=values; title=How a label becomes a value -->

A value is a number with an optional SI prefix and unit. The prefix may also stand in place of the decimal point.

| Label        | In the netlist |
| ------------ | -------------- |
| `10 k\Omega` | `10k`          |
| `4k7`        | `4.7k`         |
| `4.7 \mu F`  | `4.7u`         |
| `1 M\Omega`  | `1Meg`         |
| `1 m\Omega`  | `1m`           |

Capital `M` means mega in a label and small `m` means milli. SPICE ignores case and reads both as milli, which is why the exporter writes `Meg`.

A unit that does not fit the part, for example `2.2 V` on a resistor, gives the warning `unit-mismatch`. Only the number is exported, since SPICE cards have no units.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=What each part becomes -->

| Part                                   | Card                                                     | Without a value                                   |
| -------------------------------------- | -------------------------------------------------------- | ------------------------------------------------- |
| `resistor`, `capacitor`, `inductor`    | `R`, `C`, `L`                                            | `1k`, `1u`, `1m`                                  |
| `transformer`                          | Two `L` and one `K`, with the turns ratio from the label | Ratio 1:1                                         |
| `diode`                                | `D`                                                      |                                                   |
| `transistor`                           | `Q`, `M` or `J`                                          |                                                   |
| `source` with a DC, AC or battery type | `V` or `I`                                               | `5`, or `1` for AC; `1m` for current              |
| `source` with `type=voltage-pulse`     | `V` with `PULSE(...)`                                    | A pulse of 5 V                                    |
| `source` with a controlled type        | `E`, `G`, `H` or `F`                                     | `1`, or `1m` for `G`                              |
| `power` with a voltage as its label    | `V` from the rail to node 0                              | No card                                           |
| `amplifier`                            | `X` with a simple model                                  |                                                   |
| `switch`                               | `R` of `1G` when open, `1m` when closed                  |                                                   |
| `protection`                           | `R` of `1m`                                              |                                                   |
| `meter`                                | `V` of 0 V for an ammeter, `R` of `1G` for a voltmeter   |                                                   |
| `load`                                 | `R`                                                      | `100`, or `8` for a speaker and `32` for a buzzer |

Ports, test points and connectors become comments that name their node. Thyristors, triacs and IGBTs are skipped with the warning `unsupported-variant`, and any other part with `unsupported-kind`. A skipped part leaves a comment in the netlist.

Write a waveform as the label of a pulse source, for example `PULSE(0 3.3 0 1n 1n 5u 10u)` or `SIN(0 1 1k)`. It is copied as it is.

<!-- /schemd-section -->

<!-- schemd-section: id=models; title=Default models -->

Diodes, transistors and amplifiers need a model. The exporter adds a small one for each type that the drawing uses, which is good enough to see whether a circuit works in principle. None of them describes a real component, so replace them before you trust a number.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
power:VCC "5 V" at (100, 80) #rose
resistor:R1 "330 \Omega" at (100, 200) #amber [orientation=down]
diode:D1 "LED" at (100, 340) #emerald [type=led orientation=down]
ground:G1 at (100, 460) #slate
VCC.in -> R1.in #rose [ortho]
R1.out -> D1.anode #amber [ortho net=A]
D1.cathode -> G1.in #slate [ortho]
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let with = export_source(SOURCE, &ExportOptions::default())?;
    print!("{}", with.netlist);

    let options = ExportOptions {
        include_models: false,
        ..ExportOptions::default()
    };
    let without = export_source(SOURCE, &options)?;
    assert!(!without.netlist.contains(".model"));
    Ok(())
}
```

<!-- schemd-output -->

```spice
* Engineering schematic
* Generated by schemd-spice 0.2.0 (ngspice)

VCC 5_V 0 DC 5
R1 5_V A 330
D1 A 0 D_LED

* Default device models
.model D_LED D(IS=1e-20 N=2.0 RS=2)

.end
```

With `include_models: false` the names stay in the cards, and your own library must define them. An amplifier then becomes an `E` source with the gain from `default_opamp_gain`, which is 100,000.

<!-- /schemd-section -->

<!-- schemd-section: id=dialects; title=ngspice and LTspice -->

`SpiceDialect::NgSpice` is the default. Version 0.2 writes the same cards for both programs, and only the second line of the file names the dialect. Set it all the same, so that your files are correct if a later version has to write them differently.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Warnings and strict mode -->

Without strict mode, the exporter always returns a netlist, with everything it had to assume in `warnings`. With `strict: true` each of these is an error that has the line of the part.

```rust
use schemd_spice::{ExportOptions, export_source};

const SOURCE: &str = r#"
resistor:R1 at (100, 100) #amber
resistor:R2 "2.2 V" at (260, 100) #amber
R1.out -> R2.in #amber
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let exported = export_source(SOURCE, &ExportOptions::default())?;
    for warning in &exported.warnings {
        println!("{warning}");
    }
    let strict = ExportOptions {
        strict: true,
        ..ExportOptions::default()
    };
    assert!(export_source(SOURCE, &strict).is_err());
    Ok(())
}
```

<!-- schemd-output -->

```text
warning[floating-pin] line 2: unconnected terminal R1.in; assigned floating node NC_R1_in (hint: wire this terminal to a net or ground)
warning[missing-value] line 2: resistor R1 has no value label; defaulting to 1k (hint: add an engineering value label such as "10 k\Omega" or "100 nF")
warning[floating-pin] line 3: unconnected terminal R2.out; assigned floating node NC_R2_out (hint: wire this terminal to a net or ground)
warning[unit-mismatch] line 3: resistor R2 label '2.2 V' is not a resistance in \Omega; only its number is exported (hint: use a unit that fits the part, or leave the unit out)
```

Use strict mode in a build, and the default while you are still drawing.

<!-- /schemd-section -->
