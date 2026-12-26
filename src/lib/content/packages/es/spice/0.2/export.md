<!-- schemd-doc: id=export; label=Exportación; title=Exporte valores, fuentes y modelos; summary=Cómo se convierten las etiquetas en valores SPICE, qué tarjeta produce cada componente, los modelos predeterminados, los dos dialectos y el modo estricto.; category=Guías; order=20 -->

El exportador lee el tipo de un componente, su opción `type` y su etiqueta. Los colores y las posiciones no influyen.

<!-- schemd-section: id=values; title=De la etiqueta al valor -->

Un valor es un número con un prefijo SI y una unidad opcionales. El prefijo también puede ocupar el lugar de la coma decimal.

| Etiqueta     | En la netlist |
| ------------ | ------------- |
| `10 k\Omega` | `10k`         |
| `4k7`        | `4.7k`        |
| `4.7 \mu F`  | `4.7u`        |
| `1 M\Omega`  | `1Meg`        |
| `1 m\Omega`  | `1m`          |

En una etiqueta, la `M` mayúscula significa mega y la `m` minúscula, mili. SPICE no distingue mayúsculas y lee ambas como mili, por lo que el exportador escribe `Meg`.

Una unidad que no corresponde al componente, por ejemplo `2.2 V` en una resistencia, produce el aviso `unit-mismatch`. Solo se exporta el número, ya que las tarjetas SPICE no llevan unidades.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=En qué se convierte cada componente -->

| Componente                            | Tarjeta                                                      | Sin valor                                        |
| ------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------ |
| `resistor`, `capacitor`, `inductor`   | `R`, `C`, `L`                                                | `1k`, `1u`, `1m`                                 |
| `transformer`                         | Dos `L` y una `K`, con la relación de espiras de la etiqueta | Relación 1:1                                     |
| `diode`                               | `D`                                                          |                                                  |
| `transistor`                          | `Q`, `M` o `J`                                               |                                                  |
| `source` de tipo DC, AC o batería     | `V` o `I`                                                    | `5`, o `1` en AC; `1m` en corriente              |
| `source` con `type=voltage-pulse`     | `V` con `PULSE(...)`                                         | Un pulso de 5 V                                  |
| `source` de tipo controlado           | `E`, `G`, `H` o `F`                                          | `1`, o `1m` en `G`                               |
| `power` con una tensión como etiqueta | `V` desde la alimentación hasta el nodo 0                    | Ninguna tarjeta                                  |
| `amplifier`                           | `X` con un modelo sencillo                                   |                                                  |
| `switch`                              | `R` de `1G` si está abierto, `1m` si está cerrado            |                                                  |
| `protection`                          | `R` de `1m`                                                  |                                                  |
| `meter`                               | `V` de 0 V en un amperímetro, `R` de `1G` en un voltímetro   |                                                  |
| `load`                                | `R`                                                          | `100`, o `8` en un altavoz y `32` en un zumbador |

Los puertos, los puntos de prueba y los conectores se convierten en comentarios que nombran su nodo. Los tiristores, triacs e IGBT se omiten con el aviso `unsupported-variant`, y cualquier otro componente con `unsupported-kind`. Un componente omitido deja un comentario en la netlist.

Escriba una forma de onda como etiqueta de una fuente de pulsos, por ejemplo `PULSE(0 3.3 0 1n 1n 5u 10u)` o `SIN(0 1 1k)`. Se copia tal como está.

<!-- /schemd-section -->

<!-- schemd-section: id=models; title=Modelos predeterminados -->

Los diodos, transistores y amplificadores necesitan un modelo. El exportador añade uno pequeño por cada tipo que usa el dibujo, suficiente para ver si un circuito funciona en principio. Ninguno describe un componente real, así que sustitúyalos antes de confiar en una cifra.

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

Con `include_models: false` los nombres quedan en las tarjetas y su propia biblioteca debe definirlos. Un amplificador se convierte entonces en una fuente `E` con la ganancia de `default_opamp_gain`, que es 100 000.

<!-- /schemd-section -->

<!-- schemd-section: id=dialects; title=ngspice y LTspice -->

`SpiceDialect::NgSpice` es el valor predeterminado. La versión 0.2 escribe las mismas tarjetas para ambos programas, y solo la segunda línea del archivo nombra el dialecto. Indíquelo de todos modos, para que sus archivos sean correctos si una versión posterior tiene que escribirlas de forma distinta.

<!-- /schemd-section -->

<!-- schemd-section: id=strict; title=Avisos y modo estricto -->

Sin el modo estricto, el exportador siempre devuelve una netlist, y `warnings` contiene todo lo que tuvo que suponer. Con `strict: true` cada uno de esos avisos es un error con la línea del componente.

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

Use el modo estricto en una compilación automática y el predeterminado mientras todavía esté dibujando.

<!-- /schemd-section -->
