<!-- schemd-doc: id=document-format; label=Formato del documento; title=Todos los campos del documento JSON; summary=La cabecera, los componentes, las posiciones relativas, las conexiones y los subcircuitos que admite un documento JSON de schemd, con los límites de cada valor.; category=Guías; order=20 -->

El documento refleja el lenguaje de texto: un objeto por cada declaración y una propiedad por cada dato que esta puede expresar. No se acepta ninguna otra propiedad. Por eso un nombre mal escrito siempre se comunica y nunca se ignora.

<!-- schemd-section: id=top; title=El nivel superior -->

| Propiedad     | Obligatoria | Contenido                                                      |
| ------------- | ----------- | -------------------------------------------------------------- |
| `components`  | sí          | Al menos un componente o una instancia de subcircuito          |
| `connections` | no          | Los cables que los unen                                        |
| `annotations` | no          | Referencias de tensión y corriente                             |
| `subcircuits` | no          | Bloques que `components` puede usar por su nombre              |
| `fence`       | no          | Título, tamaño de la hoja, modo de etiquetas y norma de dibujo |

Las cuatro propiedades de `fence` son opcionales.

| Propiedad  | Valor                                               | Si se omite                     |
| ---------- | --------------------------------------------------- | ------------------------------- |
| `title`    | Una línea de 1 a 256 caracteres                     | `Schematic` o `defaultTitle`    |
| `bounds`   | `"auto"`, o `width` y `height` como números enteros | `"auto"`                        |
| `labels`   | `both`, `value`, `id` o `none`                      | El compilador muestra ambos     |
| `standard` | `ieee` o `iec`                                      | El compilador usa símbolos IEEE |

<!-- /schemd-section -->

<!-- schemd-section: id=components; title=Componentes -->

`kind` e `id` son obligatorios. El tipo es uno de los [componentes que conoce el compilador](/components) o el nombre de un subcircuito del mismo documento. Un `id` empieza por una letra y continúa con letras, cifras, `_` o `-`.

| Propiedad   | Valor                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------- |
| `label`     | Una línea de texto sin comillas dobles. Se admiten expresiones matemáticas como `\Omega` |
| `at`        | `x` e `y`, el centro del componente                                                      |
| `placement` | Una lista de relaciones con otros componentes, que ocupa el lugar de `at`                |
| `color`     | Un color: `#amber`, un color hexadecimal, `rgb(...)` o `hsl(...)`                        |
| `options`   | Las opciones propias del componente, con textos o números como valores                   |

En JSON la barra inversa se escribe dos veces, de modo que un kiloohmio es `"1 k\\Omega"`. Las opciones son las del lenguaje de texto. Un `ic` debe declarar en ellas al menos un lado con pines, por ejemplo `"left": "VIN,GND"`.

Un componente tiene `at` o `placement`. Indicar ambos es un fallo, mientras que si faltan los dos el compilador decide la posición.

<!-- /schemd-section -->

<!-- schemd-section: id=placement; title=Posiciones respecto a otro componente -->

Cada relación tiene un `kind` y un `ref`, el componente desde el que se mide. Los tipos `right-of`, `left-of`, `above` y `below` admiten un `gap`. Los otros dos, `aligned-x` y `aligned-y`, admiten `at`, el terminal del propio componente que debe alinearse con el `port` del componente de referencia.

```ts
import { jsonToSchemd } from '@schemd/json';

const result = jsonToSchemd({
	fence: { title: 'Divider placed by relations' },
	components: [
		{ kind: 'port', id: 'IN', label: 'Input', at: { x: 80, y: 100 }, color: '#blue' },
		{
			kind: 'resistor',
			id: 'R1',
			label: '22 k\\Omega',
			placement: [{ kind: 'right-of', ref: 'IN', gap: 100 }],
			color: '#amber'
		},
		{
			kind: 'port',
			id: 'OUT',
			label: 'Output',
			placement: [
				{ kind: 'right-of', ref: 'R1', gap: 120 },
				{ kind: 'aligned-y', ref: 'R1', port: 'out', at: 'in' }
			],
			color: '#emerald'
		}
	],
	connections: [
		{ from: 'IN.out', to: 'R1.in', color: '#blue' },
		{ from: 'R1.out', to: 'OUT.in', color: '#emerald' }
	]
});
if (result.ok) process.stdout.write(result.source);
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider placed by relations"
port:IN "Input" at (80, 100) #blue
resistor:R1 "22 k\Omega" right-of IN by 100 #amber
port:OUT "Output" right-of R1 by 120 aligned-y with R1.out at in #emerald

IN.out -> R1.in #blue
R1.out -> OUT.in #emerald
```

[Colocación](/docs/latest/placement), en la documentación del compilador, da el significado exacto de cada relación.

<!-- /schemd-section -->

<!-- schemd-section: id=connections; title=Conexiones -->

`from` y `to` son obligatorios y tienen la forma `ID.port`. Todas las demás propiedades modifican el dibujo del cable o lo que este representa.

| Propiedad                  | Valor                                                             |
| -------------------------- | ----------------------------------------------------------------- |
| `color`                    | Igual que en un componente                                        |
| `curve`                    | `line` (el valor predeterminado), `ortho` o `bezier`              |
| `net`                      | Un nombre de 1 a 64 caracteres que une conexiones en una sola red |
| `width`                    | Número de líneas del bus, de 1 a 256                              |
| `label`                    | De 1 a 256 caracteres junto al cable                              |
| `signal`                   | El dominio de la señal, como `digital` o `quantum`                |
| `relation`                 | Una relación UML, como `dependency`                               |
| `markerStart`, `markerEnd` | La punta de flecha de cada extremo                                |
| `dashed`, `trunk`          | `true` o `false`                                                  |

Use `ortho` en los circuitos eléctricos. Un `line` simple va recto de un pin al otro y se rechaza cuando hay un componente en su camino.

<!-- /schemd-section -->

<!-- schemd-section: id=annotations; title=Tensiones y corrientes -->

`annotations` marca una tensión o una corriente en el dibujo, sin efecto alguno en el circuito. Pertenece al documento o a un subcircuito y contiene un objeto por cada referencia.

| Propiedad    | Valor                                                                        |
| ------------ | ---------------------------------------------------------------------------- |
| `quantity`   | `voltage` o `current`, obligatorio                                           |
| `from`, `to` | Dos terminales con la forma `ID.port`, ambos obligatorios                    |
| `label`      | De 1 a 256 caracteres. Si falta, solo se dibujan la flecha o los signos      |
| `color`      | Igual que en un componente                                                   |
| `side`       | `auto` (el valor predeterminado), `top`, `bottom`, `left` o `right`          |
| `style`      | `arrow` (el valor predeterminado) o `signs`, solo para una tensión           |
| `pos`        | `before`, `mid` (el valor predeterminado) o `after`, solo para una corriente |

Una tensión es positiva en `from`, y una corriente apunta hacia `to`. Cuando los dos terminales de una corriente están en componentes distintos, debe unirlos exactamente una conexión.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Shunt with its voltage and current' },
	components: [{ kind: 'resistor', id: 'RS', label: '0.1 \\Omega', at: { x: 150, y: 120 } }],
	annotations: [
		{ quantity: 'voltage', from: 'RS.in', to: 'RS.out', label: 'V_S', style: 'signs' },
		{ quantity: 'current', from: 'RS.in', to: 'RS.out', label: 'I_S', side: 'top' }
	]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Shunt with its voltage and current"
resistor:RS "0.1 \Omega" at (150, 120) #slate

voltage "V_S" across RS.in -> RS.out #slate [style=signs]
current "I_S" along RS.in -> RS.out #slate [side=top]
```

La propiedad necesita `@schemd/json` 0.2.0 y `@schemd/core` 1.10.0. Un compilador anterior sigue aceptando cualquier otro documento, y `annotations` es entonces un problema notificado en su propia ruta. [Tensiones y corrientes](/docs/latest/references), en la documentación del compilador, describe las marcas.

<!-- /schemd-section -->

<!-- schemd-section: id=subcircuits; title=Subcircuitos -->

Un bloque tiene un `name`, sus propios `components` y `connections`, y `expose`, que da un nombre exterior a un terminal del interior. `params` enumera los valores que puede fijar una instancia. Si el valor de un parámetro es un texto, ese texto es su valor predeterminado; si es `null`, hay que indicarlo siempre.

Dentro del bloque, `{{name}}` representa un parámetro. La instancia usa el nombre del bloque como `kind` y pasa los valores en `options`. Debe tener `at` y no puede llevar etiqueta ni color.

```ts
import { compileSchemdJson } from '@schemd/json';

const result = compileSchemdJson({
	fence: { title: 'Divider from a subcircuit' },
	subcircuits: [
		{
			name: 'divider',
			params: { top: null, bottom: '10 k\\Omega' },
			components: [
				{
					kind: 'resistor',
					id: 'RT',
					label: '{{top}}',
					at: { x: 0, y: 0 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				},
				{
					kind: 'resistor',
					id: 'RB',
					label: '{{bottom}}',
					at: { x: 0, y: 140 },
					color: '#amber',
					options: { orientation: 'down', 'label-pos': 'left' }
				}
			],
			connections: [{ from: 'RT.out', to: 'RB.in', color: '#emerald' }],
			expose: { vin: 'RT.in', mid: 'RT.out', gnd: 'RB.out' }
		}
	],
	components: [
		{ kind: 'divider', id: 'U1', at: { x: 200, y: 100 }, options: { top: '22 k\\Omega' } },
		{ kind: 'testpoint', id: 'TP', label: 'V_{mid}', at: { x: 340, y: 170 }, color: '#emerald' }
	],
	connections: [{ from: 'U1.mid', to: 'TP.node', color: '#emerald', curve: 'ortho' }]
});
process.stdout.write(result.ok ? result.source : JSON.stringify(result, null, 2));
```

<!-- schemd-output -->

```schemd bounds="auto" title="Divider from a subcircuit"
subcircuit divider [top bottom="10 k\Omega"] {
  resistor:RT "{{top}}" at (0, 0) #amber [orientation=down label-pos=left]
  resistor:RB "{{bottom}}" at (0, 140) #amber [orientation=down label-pos=left]
  RT.out -> RB.in #emerald
  expose vin = RT.in
  expose mid = RT.out
  expose gnd = RB.out
}

divider:U1 at (200, 100) [top="22 k\Omega"]
testpoint:TP "V_{mid}" at (340, 170) #emerald

U1.mid -> TP.node #emerald [ortho]
```

<!-- /schemd-section -->
