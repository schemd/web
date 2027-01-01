<!-- schemd-doc: id=import; label=Lo que se lee; title=Lo que lee el importador de KiCad; summary=Los archivos, cables, etiquetas y símbolos que entiende import_kicad_sch, el componente en que se convierte cada símbolo y lo que rechaza el modo estricto.; category=Guías; order=20 -->

Un archivo `.kicad_sch` contiene el dibujo de cada símbolo, así que el importador no necesita ninguna biblioteca de KiCad. Toma de ahí los pines, aplica la rotación y la simetría del símbolo y después sigue los cables de pin a pin para saber cuáles están conectados.

<!-- schemd-section: id=connections; title=Conexiones -->

Dos pines están en la misma red cuando los une:

- Un cable, aunque termine en mitad de otro.
- Un punto de unión donde se cruzan cables. Los cables que se cruzan sin punto quedan separados.
- Etiquetas con el mismo nombre. Las locales, globales y jerárquicas se tratan igual.
- Símbolos de alimentación con el mismo valor.

Los símbolos de tierra se unen aunque tengan nombres distintos. `GND`, `GNDA`, `GNDD`, `GNDPWR`, `Earth` y `0V` se convierten en una sola tierra, de modo que una placa que separa su tierra analógica de la digital pierde esa distinción en el dibujo. No se da ningún aviso.

Los buses y sus entradas no se leen.

<!-- /schemd-section -->

<!-- schemd-section: id=symbols; title=En qué componente se convierte un símbolo -->

Lo deciden el nombre del símbolo de la biblioteca y su número de pines.

| Símbolo de KiCad                                                            | Componente schemd                                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------- |
| `Device:R`, `R_…`, `Thermistor…`, `Varistor…`                               | `resistor`                                              |
| `Device:C`, `C_…`, `CP…`                                                    | `capacitor`, polarizado si lo es el símbolo             |
| `Device:L`, `L_…`                                                           | `inductor`                                              |
| Cualquier `Transformer…` con cuatro pines                                   | `transformer`                                           |
| `Device:D`, `D_…`, `LED…` y la biblioteca `Diode`                           | `diode`, con los tipos Schottky, Zener, LED y fotodiodo |
| `Device:Q_…`, `Transistor_BJT`, `Transistor_FET`, con tres pines            | `transistor`                                            |
| `Device:Battery…`, y `VDC`, `VSIN`, `VPULSE`, `IDC`, `ISIN` para simulación | `source`                                                |
| `Amplifier_Operational`, `Comparator`, con tres o cinco pines               | `amplifier`                                             |
| `Switch` con dos pines                                                      | `switch`                                                |
| `Device:Fuse`, `Crystal`, `Resonator`, `Lamp`, `Speaker`, `Buzzer`, `Motor` | `protection`, `resonator` o `load`                      |
| `power:…`                                                                   | `ground` o `power`                                      |
| Todo lo demás                                                               | `ic`, con los pines en los lados donde los tiene KiCad  |

Un transistor cuyo nombre no indica su tipo se toma como NPN, o como canal N en la biblioteca FET. Compruébelo en componentes como `BC557` y añada `type=pnp` al código fuente donde haga falta.

<!-- /schemd-section -->

<!-- schemd-section: id=chips; title=Chips y conectores -->

Un microcontrolador o un conector se convierte en un `ic`. Sus terminales llevan los nombres de los pines, o sus números cuando un pin no tiene nombre. Los caracteres que schemd no admite en un terminal se sustituyen, y un nombre repetido, como un segundo `GND`, recibe un número.

KiCad dibuja un amplificador operacional doble como varias unidades, cada una con su propio símbolo. Una unidad con dos entradas y una salida se convierte en un `amplifier`. La que solo tiene los pines de alimentación se convierte en un `ic`.

<!-- /schemd-section -->

<!-- schemd-section: id=reports; title=Avisos, errores y modo estricto -->

| Código              | Cuándo                                                                       | Con `strict: true` |
| ------------------- | ---------------------------------------------------------------------------- | ------------------ |
| `unsupported-sheet` | El esquema contiene una subhoja, que no se abre                              | Error              |
| `pinless-symbol`    | Un símbolo no tiene pines en el archivo y se omite                           | Error              |
| `unmapped-symbol`   | Un símbolo se convertiría en un `ic`. No se comunica de forma predeterminada | Error              |
| `empty-schematic`   | No hay ningún componente que importar                                        | Error, siempre     |
| `invalid-root`      | El archivo no es un archivo `.kicad_sch`                                     | Error, siempre     |
| `topology-mismatch` | Las conexiones del resultado difieren del esquema                            | Error, siempre     |

```rust
use schemd_kicad::{ImportOptions, import_kicad_sch};

const SHEET: &str = r#"(kicad_sch (version 20231120)
  (lib_symbols (symbol "Sensor:TMP36" (symbol "TMP36_1_1"
    (pin power_in line (at -7.62 0 0) (length 2.54) (name "VS") (number "1"))
    (pin output line (at 7.62 0 180) (length 2.54) (name "VOUT") (number "2")))))
  (symbol (lib_id "Sensor:TMP36") (at 100 60 0) (unit 1)
    (property "Reference" "U1") (property "Value" "TMP36")))"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let sensor = import_kicad_sch(SHEET, &ImportOptions::default())?;
    print!("{}", sensor.dsl);

    let strict = ImportOptions {
        strict: true,
        ..ImportOptions::default()
    };
    if let Err(error) = import_kicad_sch(SHEET, &strict) {
        println!("{error}");
    }
    Ok(())
}
```

<!-- schemd-output -->

```text
ic:U1 "TMP36" at (120, 120) #blue [left=VS right=VOUT]
error[unmapped-symbol] line 5: symbol U1 (Sensor:TMP36) has no native schemd primitive mapping (hint: disable strict mode to import unknown symbols as generic IC blocks)
```

<!-- /schemd-section -->

<!-- schemd-section: id=sheets; title=Proyectos con varias hojas -->

Cada hoja es un archivo `.kicad_sch` independiente. Impórtelas una a una y coloque los dibujos uno debajo de otro. Las redes que continúan en otra hoja no se unen, aunque sus etiquetas muestran dónde siguen.

<!-- /schemd-section -->
