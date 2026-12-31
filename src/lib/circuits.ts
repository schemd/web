/**
 * The circuits every page starts from, each written in the format it would really arrive in.
 * The playground, the package pages, the showcase and the home page all read this list.
 */
export type Notation = 'schemd' | 'tex' | 'json' | 'spice' | 'kicad';

export interface Circuit {
	readonly id: string;
	readonly from: Notation;
	readonly title: string;
	readonly text: string;
}

const ghz = {
	fence: { title: 'Three-qubit GHZ state', bounds: 'auto' },
	components: [
		...[0, 1, 2].map((n) => ({
			kind: 'prepare',
			id: 'Q' + n,
			label: '|0\\rangle',
			color: '#blue'
		})),
		{ kind: 'hadamard', id: 'H1', label: 'H', color: '#purple', options: { labels: 'none' } },
		{ kind: 'cnot', id: 'CX1', label: 'CX', color: '#purple', options: { labels: 'none' } },
		{ kind: 'cnot', id: 'CX2', label: 'CX', color: '#purple', options: { labels: 'none' } },
		...['a', 'b', 'c'].map((label, n) => ({
			kind: 'measure',
			id: 'M' + n,
			label,
			color: '#emerald'
		}))
	],
	connections: [
		['Q0.out', 'H1.in', 'q0'],
		['H1.out', 'CX1.in1', 'q0h'],
		['Q1.out', 'CX1.in2', 'q1'],
		['CX1.out1', 'M0.in', 'a'],
		['CX1.out2', 'CX2.in1', 'q1x'],
		['Q2.out', 'CX2.in2', 'q2'],
		['CX2.out1', 'M1.in', 'b'],
		['CX2.out2', 'M2.in', 'c']
	].map(([from, to, net]) => ({ from, to, color: '#blue', net }))
};

export const CIRCUITS: readonly Circuit[] = [
	{
		id: 'divider',
		from: 'schemd',
		title: 'Voltage divider',
		text: String.raw`source:V1 "9 V" at (90, 170) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "2 k\Omega" at (250, 80) #amber
resistor:R2 "1 k\Omega" at (360, 170) #amber [orientation=down label-pos=left]
port:OUT "3 V" at (480, 80) #emerald
ground:G1 at (360, 310) #slate [labels=none]

V1.positive -> R1.in #blue [ortho net=in]
R1.out -> R2.in #amber [ortho net=out]
R1.out -> OUT.in #amber [ortho net=out]
R2.out -> G1.in #slate [ortho net=gnd]
V1.negative -> G1.in #slate [ortho net=gnd]`
	},
	{
		id: 'sensor-bridge',
		from: 'schemd',
		title: 'Thermistor bridge',
		text: String.raw`source:V1 "5 V" at (80, 125) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "1 k\Omega" at (230, 60) #amber
resistor:R2 "1 k\Omega" at (450, 60) #amber
resistor:R3 "1 k\Omega" at (230, 170) #amber
resistor:RT "1.1 k\Omega" at (450, 170) #rose [type=thermistor]
ground:G1 at (550, 280) #slate [labels=none]

V1.positive -> R1.in #blue [ortho net=supply]
V1.positive -> R3.in #blue [ortho net=supply]
R1.out -> R2.in #cyan [ortho net=a]
R3.out -> RT.in #emerald [ortho net=b]
R2.out -> G1.in #slate [ortho net=gnd]
RT.out -> G1.in #slate [ortho net=gnd]
V1.negative -> G1.in #slate [ortho net=gnd]

voltage "V_{out}" across RT.in -> R2.in #rose
current "I_1" along R1.out -> R2.in #cyan [side=bottom]
current "I_2" along R3.out -> RT.in #emerald [side=bottom]`
	},
	{
		id: 'sallen-key',
		from: 'schemd',
		title: 'Sallen–Key low-pass filter',
		text: String.raw`source:V1 "1 V" at (90, 250) #blue [type=voltage-ac orientation=up label-pos=left]
resistor:R1 "10 k\Omega" at (210, 150) #amber
junction:J1 at (310, 150) #slate [labels=none]
resistor:R2 "10 k\Omega" at (410, 150) #amber
junction:J2 at (510, 150) #slate [labels=none]
capacitor:C1 "22 nF" at (420, 60) #cyan
capacitor:C2 "10 nF" at (510, 250) #cyan [orientation=down label-pos=left]
amplifier:U1 "OPA192" at (640, 163) #purple [type=opamp]
port:OUT "V_{out}" at (820, 163) #emerald
ground:G1 at (510, 370) #slate [labels=none]

V1.positive -> R1.in #blue [ortho net=vin]
R1.out -> J1.node #amber [ortho net=mid]
J1.node -> R2.in #amber [ortho net=mid]
J1.node -> C1.in #amber [ortho net=mid]
R2.out -> J2.node #cyan [ortho net=vp]
J2.node -> U1.positive #cyan [ortho net=vp]
J2.node -> C2.in #cyan [ortho net=vp]
U1.out -> OUT.in #emerald [ortho net=vout]
U1.negative -> OUT.in #emerald [ortho net=vout]
C1.out -> OUT.in #emerald [ortho net=vout]
C2.out -> G1.in #slate [ortho net=gnd]
V1.negative -> G1.in #slate [ortho net=gnd]`
	},
	{
		id: 'bridge',
		from: 'tex',
		title: 'Unbalanced bridge',
		text: String.raw`\begin{circuitikz}
\draw (0,4) to[battery1, l=9 V] (0,0)
  -- (3,0)
  to[R=220] (3,2)
  to[R=100] (3,4)
  -- (0,4);
\draw (3,4) -- (6,4)
  to[R=330] (6,2)
  to[R=470] (6,0)
  -- (3,0);
\draw (3,2) to[R=1k] (6,2);
\draw (0,0) node[ground]{};
\end{circuitikz}`
	},
	{
		id: 'ladder',
		from: 'spice',
		title: 'LC low-pass ladder',
		text: `* Fifth-order LC low-pass, 600 ohm
VIN in 0 AC 1
RS in a 600
C1 a 0 16n
L1 a b 15m
C2 b 0 52n
L2 b out 15m
C3 out 0 16n
RL out 0 600
.end
`
	},
	{
		id: 'board',
		from: 'kicad',
		title: 'Power-on LED board',
		text: `(kicad_sch (version 20231120) (generator "eeschema")
  (title_block (title "Power-on LED"))
  (lib_symbols
    (symbol "Device:R" (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~") (number "2"))))
    (symbol "Device:C" (symbol "C_1_1"
      (pin passive line (at 0 3.81 270) (length 2.794) (name "~") (number "1"))
      (pin passive line (at 0 -3.81 90) (length 2.794) (name "~") (number "2"))))
    (symbol "Device:LED" (symbol "LED_1_1"
      (pin passive line (at -3.81 0 0) (length 2.54) (name "K") (number "1"))
      (pin passive line (at 3.81 0 180) (length 2.54) (name "A") (number "2"))))
    (symbol "power:GND" (power) (symbol "GND_1_1"
      (pin power_in line (at 0 0 90) (length 0) (name "GND") (number "1"))))
    (symbol "power:+5V" (power) (symbol "+5V_1_1"
      (pin power_in line (at 0 0 90) (length 0) (name "+5V") (number "1")))))
  (symbol (lib_id "power:+5V") (at 50 50 0) (unit 1)
    (property "Reference" "#PWR01") (property "Value" "+5V"))
  (symbol (lib_id "Device:R") (at 80 50 90) (unit 1)
    (property "Reference" "R1") (property "Value" "330"))
  (symbol (lib_id "Device:LED") (at 105 65 90) (unit 1)
    (property "Reference" "D1") (property "Value" "green"))
  (symbol (lib_id "Device:C") (at 62 65 0) (unit 1)
    (property "Reference" "C1") (property "Value" "100nF"))
  (symbol (lib_id "power:GND") (at 105 85 0) (unit 1)
    (property "Reference" "#PWR02") (property "Value" "GND"))
  (wire (pts (xy 50 50) (xy 62 50)))
  (wire (pts (xy 62 50) (xy 76.19 50)))
  (wire (pts (xy 62 50) (xy 62 61.19)))
  (junction (at 62 50))
  (wire (pts (xy 83.81 50) (xy 105 50)))
  (wire (pts (xy 105 50) (xy 105 61.19)))
  (label "LED_A" (at 95 50 0))
  (wire (pts (xy 105 68.81) (xy 105 85)))
  (wire (pts (xy 62 68.81) (xy 62 80)))
  (wire (pts (xy 62 80) (xy 105 80)))
  (junction (at 105 80))
)`
	},
	{
		id: 'ghz',
		from: 'json',
		title: 'Three-qubit GHZ state',
		text: JSON.stringify(ghz, null, 2)
	},
	{
		id: 'adder',
		from: 'schemd',
		title: 'Half adder',
		text: `port:A "A" #blue
port:B "B" #blue
xor:X1 "SUM" #purple
and:A1 "CARRY" #purple
port:S "S" #emerald
port:C "C" #emerald

A.out -> X1.in1 #blue [ortho net=a]
A.out -> A1.in1 #blue [ortho net=a]
B.out -> X1.in2 #cyan [ortho net=b]
B.out -> A1.in2 #cyan [ortho net=b]
X1.out -> S.in #emerald [ortho net=sum]
A1.out -> C.in #emerald [ortho net=carry]`
	},
	{
		id: 'rc',
		from: 'schemd',
		title: 'RC low-pass filter',
		text: String.raw`source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "10 k\Omega" at (250, 80) #amber
capacitor:C1 "100 nF" at (410, 160) #cyan [orientation=down label-pos=right]
junction:J1 at (250, 248) #slate [labels=none]
ground:G1 at (250, 316) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> C1.in #cyan [ortho net=vout]
C1.out -> J1.node #slate [ortho]
V1.negative -> J1.node #slate [ortho]
J1.node -> G1.in #slate`
	},
	{
		id: 'rl',
		from: 'schemd',
		title: 'RL network',
		text: String.raw`source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "220 \Omega" at (250, 80) #amber
inductor:L1 "4.7 mH" at (410, 160) #cyan [orientation=down label-pos=right]
junction:J1 at (250, 248) #slate [labels=none]
ground:G1 at (250, 316) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> L1.in #cyan [ortho net=vout]
L1.out -> J1.node #slate [ortho]
V1.negative -> J1.node #slate [ortho]
J1.node -> G1.in #slate`
	}
];

export const circuit = (id: string | null | undefined): Circuit | undefined =>
	CIRCUITS.find((item) => item.id === id);

export const NOTATIONS: Readonly<Record<Notation, string>> = {
	schemd: 'schemd',
	tex: 'CircuiTikZ',
	json: 'JSON',
	spice: 'SPICE',
	kicad: 'KiCad'
};
/** What a file picker offers for each format. */
export const NOTATION_FILES: Readonly<Record<Notation, string>> = {
	schemd: '.schemd,.txt',
	tex: '.tex,.tikz',
	json: '.json',
	spice: '.cir,.net,.sp,.spice,.txt',
	kicad: '.kicad_sch'
};
