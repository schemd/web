<!-- schemd-doc: id=supported-syntax; label=Sintaxis admitida; title=Sintaxis de CircuiTikZ que se convierte; summary=Los componentes, coordenadas, operaciones de trazado y etiquetas que convierte la versión 0.4, junto con lo que se rechaza y lo que puede escribir en su lugar.; category=Guías; order=20 -->

El conversor conoce una parte fija de CircuiTikZ y rechaza el resto. Esta página enumera esa parte. Para consultar todos los nombres de CircuiTikZ 1.8.7 con su estado, vea la [tabla de compatibilidad](https://github.com/schemd/circuitikz#support-matrix) del repositorio.

<!-- schemd-section: id=statements; title=Instrucciones -->

Dentro del entorno se leen dos instrucciones:

- `\draw[options] path;`
- `\coordinate (name) at (x,y);`

Una instrucción `\node` se rechaza, igual que los bucles y las demás órdenes de TikZ. Todas las instrucciones terminan en punto y coma.

<!-- /schemd-section -->

<!-- schemd-section: id=parts; title=Componentes -->

Los componentes se escriben en `to[...]`. Los terminales se indican desde el inicio del segmento hasta su final.

| CircuiTikZ                                                      | schemd                        | Inicio → fin            |
| --------------------------------------------------------------- | ----------------------------- | ----------------------- |
| `R`, `resistor`, `american resistor`                            | `resistor`                    | `in` → `out`            |
| `european resistor`                                             | `resistor [standard=iec]`     | `in` → `out`            |
| `C`, `capacitor`                                                | `capacitor`                   | `in` → `out`            |
| `L`, `inductor`, `american inductor`, `cute inductor`           | `inductor`                    | `in` → `out`            |
| `european inductor`                                             | `inductor [standard=iec]`     | `in` → `out`            |
| `battery`, `battery1`, `battery2`                               | `source [type=battery]`       | `positive` → `negative` |
| `V`, `vsource`, `voltage source`, `european voltage source`     | `source [type=voltage-dc]`    | `positive` → `negative` |
| `sV`, `vsourcesin`, `sinusoidal voltage source`                 | `source [type=voltage-ac]`    | `positive` → `negative` |
| `I`, `isource`, `current source`, `european current source`     | `source [type=current-dc]`    | `positive` → `negative` |
| `sI`, `isourcesin`, `sinusoidal current source`                 | `source [type=current-ac]`    | `positive` → `negative` |
| `D`, `diode`, `empty diode`, `full diode`                       | `diode`                       | `anode` → `cathode`     |
| `zD`                                                            | `diode [type=zener]`          | `anode` → `cathode`     |
| `leD`                                                           | `diode [type=led]`            | `anode` → `cathode`     |
| `nos`, `normal open switch`, `ospst`, `cspst`, `switch`, `spst` | `switch [type=spst]`          | `in` → `out`            |
| `ncs`, `normal closed switch`                                   | `switch [type=spst-closed]`   | `in` → `out`            |
| `push button`, `nopb`, `normally open push button`              | `switch [type=pushbutton]`    | `in` → `out`            |
| `ncpb`, `normally closed push button`                           | `switch [type=pushbutton-nc]` | `in` → `out`            |
| `lamp`, `bulb`                                                  | `load [type=lamp]`            | `in` → `out`            |
| `fuse`                                                          | `protection [type=fuse]`      | `in` → `out`            |
| `ammeter`, o `rmeter` con `t=A`                                 | `meter [type=ammeter]`        | `in` → `out`            |
| `voltmeter`, o `rmeter` con `t=V`                               | `meter [type=voltmeter]`      | `in` → `out`            |

`short` es un cable simple. `open` no dibuja nada y deja los dos lados sin conectar. Las tierras son nodos que se escriben justo después de un punto: `node[ground] {}`, `node[sground] {}` o `node[cground] {}`.

Algunos símbolos tienen un aspecto distinto del de CircuiTikZ, aunque las conexiones son las mismas. La fuente de tensión europea, por ejemplo, se dibuja como un círculo con los signos más y menos.

<!-- /schemd-section -->

<!-- schemd-section: id=paths; title=Coordenadas y trazados -->

| Escritura               | Significado                                                         |
| ----------------------- | ------------------------------------------------------------------- |
| `(3,2)`, `(3cm,2cm)`    | Un punto, con dos decimales como máximo                             |
| `+(1,0)`, `++(1,0)`     | Relativo al último punto, sin moverlo y moviéndolo                  |
| `(a)`, `coordinate (a)` | Un punto con nombre, y su definición dentro de un trazado           |
| `cycle`                 | De vuelta al inicio del trazado, después de un cable                |
| `--`                    | Un cable recto                                                      |
| `\|-`, `-\|`            | Un cable con una esquina, primero el tramo vertical o el horizontal |

Un componente debe estar en un segmento horizontal o vertical de al menos 0,84 unidades, porque el símbolo tiene un tamaño fijo. Los cables superpuestos se rechazan. También se rechaza un cable que termina en mitad de otro, ya que TikZ dibuja ambos en contacto pero sin unirlos. Divida el cable más largo en ese punto:

```tex
\begin{circuitikz}
  \draw (0,0) to[R=$R_1$] (3,0) -- (4,0) -- (6,0) to[R=$R_2$] (9,0);
  \draw (4,0) to[C=$C_1$] (4,-3) node[ground] {};
\end{circuitikz}
```

<!-- /schemd-section -->

<!-- schemd-section: id=labels; title=Texto en las etiquetas -->

Fuera del modo matemático, una etiqueta puede contener letras y cifras de cualquier idioma, espacios y los signos `. , - + / ( ) : '`. También se aceptan símbolos como `°`, `±` y `≤`.

Las expresiones matemáticas se escriben entre signos de dólar o en `\ensuremath{...}`. Funcionan los subíndices y superíndices, además de las letras griegas y las demás órdenes que conoce el compilador. `\mathrm` se elimina, ya que schemd dibuja letras rectas. Un subíndice fuera del modo matemático, como en `R=R_1`, se rechaza igual que en LaTeX.

<!-- /schemd-section -->

<!-- schemd-section: id=not-supported; title=Lo que se rechaza -->

Estos son los casos habituales, con un cambio que permite convertir el dibujo:

| Construcción                                                | Qué hacer                                          |
| ----------------------------------------------------------- | -------------------------------------------------- |
| Transistores, amplificadores operacionales, puertas lógicas | Añádalos a mano al código fuente schemd            |
| Fuentes controladas, americanas y de ruido                  | Use `V` o `I` cuando el significado lo permita     |
| Flechas `v=` e `i=` junto a un componente                   | Elimínelas o ponga el texto en la etiqueta         |
| `[european]` en el entorno                                  | Escriba `[european resistors, european inductors]` |
| `n=` o `name=` en un componente                             | Elimínelo                                          |
| Más de dos decimales                                        | Redondee la coordenada                             |
| Un cable con un extremo libre                               | Termínelo en un componente o elimínelo             |

El propio rechazo indica la construcción y su posición. Si falta un nombre que necesita, abra una incidencia en el [repositorio](https://github.com/schemd/circuitikz/issues).

<!-- /schemd-section -->
