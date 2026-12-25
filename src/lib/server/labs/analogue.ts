/** The lessons for circuits whose answer is a voltage. */
import type { LabId } from '../../labs/ids.ts';
import type { Lesson } from './lesson.ts';

const rc: Lesson = {
	track: 'Analogue',
	title: 'RC low-pass filter',
	question: 'Why does a capacitor weaken a fast signal and leave a slow one alone?',
	summary: 'One resistor and one capacitor, measured from 80 Hz to 8 kHz.',
	after: [],
	lanes: ['IN OUT', 'current C1'],
	views: ['traces', 'sweep'],
	knobs: [
		{ part: 'V1', unit: 'Hz', from: 80, to: 8000, scale: 'ratio' },
		{ part: 'R1', unit: 'Ω', from: 1000, to: 1e5, scale: 'ratio' },
		{ part: 'C1', unit: 'F', from: 1e-8, to: 1e-6, scale: 'ratio' }
	],
	readings: [
		{ name: 'Output amplitude', take: 'amplitude', of: 'OUT', unit: 'V' },
		{ name: 'Peak current', take: 'peak current', of: 'C1', unit: 'A' }
	],
	sweep: { knob: 0, reading: 0 },
	steps: [
		{
			title: 'Three parts and three nets',
			text: 'The source `V1` makes a sine of 1 V at 160 Hz. `R1` and `C1` stand in series, and `OUT` is the point between them.\n\nThe net `OUT` has one colour in the source, on the wires and in the traces. Follow it, and then follow `IN`, to see which lines of the source belong to each.',
			follow: 'OUT',
			at: 0.0145
		},
		{
			title: 'One current passes through both parts',
			text: 'The current through the resistor is $i = (v_{IN} - v_{OUT})/R$, and the same current charges the capacitor. `OUT` therefore rises while `IN` is above it and falls while `IN` is below it.\n\nMove the cursor along the trace. The notes beside `R1` and `C1` in the source always show the same current, and `OUT` reaches its peak exactly where that current passes through zero.',
			section: 'Filter',
			follow: 'OUT',
			at: 0.0151,
			window: [0.0125, 0.025]
		},
		{
			title: 'The cutoff frequency',
			text: 'A capacitor needs time to charge. The product $RC$ is that time, here 1 ms, and it sets the frequency at which the output falls to 0.707 of the input: $f_c = 1/(2\\pi RC)$, which is 159 Hz for these values.',
			follow: 'OUT',
			at: 0.0145,
			ask: {
				question: 'What is the output amplitude at 1.6 kHz, ten times the cutoff?',
				answers: ['About 0.7 V', 'About 0.1 V', 'About 0.01 V'],
				right: 1,
				why: 'Far above the cutoff the output falls in proportion to the frequency, so ten times the frequency leaves about a tenth of the amplitude.'
			},
			change: {
				label: 'Raise the source to 1.6 kHz',
				edits: [{ find: 'V1 "1 V 160 Hz"', put: 'V1 "1 V 1.6 kHz"' }]
			}
		},
		{
			title: 'Measure the whole curve',
			text: 'A sweep runs this source 33 times and changes the frequency of `V1` each time. The curve is flat at low frequency and bends near the cutoff. Change `R1` or `C1` and run the sweep again: the shape stays the same and the bend moves.',
			view: 'sweep',
			follow: 'OUT'
		},
		{
			title: 'The same circuit against a step',
			text: 'A square wave shows the charging itself. After each edge the distance that remains shrinks as $e^{-t/RC}$, so `OUT` has covered 63 % of the way after 1 ms and more than 99 % after 5 ms.\n\nThe filter rounds the edges because an edge holds high frequencies, and these are the ones it weakens.',
			follow: 'OUT',
			at: 0.0135,
			change: {
				label: 'Drive it with a square wave',
				edits: [
					{
						find: 'V1 "1 V 160 Hz" at (100,220) #blue [type=voltage-ac',
						put: 'V1 "1 V 40 Hz" at (100,220) #blue [type=voltage-pulse'
					}
				]
			}
		}
	],
	faults: [
		{
			symptom: 'OUT is a perfect copy of IN at every frequency.',
			edits: [
				{
					find: 'C1.out -> G2.in #slate [ortho net=GND]',
					put: 'C1.out -> OUT.node #cyan [ortho net=OUT]'
				}
			],
			why: 'Both ends of the capacitor were on OUT, so no voltage could appear across it and no current flowed through it.'
		},
		{
			symptom: 'OUT is almost flat at 160 Hz, where 0.7 V was expected.',
			edits: [{ find: 'C1 "100 nF"', put: 'C1 "10 µF"' }],
			why: 'The capacitor was one hundred times too large. The cutoff fell to 1.6 Hz, far below the signal.'
		}
	],
	limits: [
		'The source has no resistance of its own, and nothing is connected to the output. A real load would lower the output and raise the cutoff.',
		'The resistor and the capacitor are ideal. Tolerance, leakage and temperature are left out.'
	]
};

const timer: Lesson = {
	track: 'Analogue',
	title: '555 timer, opened up',
	question: 'How does a chip with no clock inside make a steady beat?',
	summary: 'The three resistors, two comparators, latch and switch inside a 555.',
	after: ['rc'],
	lanes: ['CAP HIGH LOW', 'SET', 'RESET', 'OUT', 'DIS'],
	views: ['traces', 'sweep'],
	knobs: [
		{ part: 'RA', unit: 'Ω', from: 1000, to: 1e5, scale: 'ratio' },
		{ part: 'RB', unit: 'Ω', from: 4700, to: 1e5, scale: 'ratio' },
		{ part: 'CT', unit: 'F', from: 2.2e-8, to: 1.5e-7, scale: 'ratio' }
	],
	readings: [
		{ name: 'Frequency', take: 'frequency', of: 'OUT', from: 0.008, unit: 'Hz' },
		{ name: 'Lowest CAP', take: 'lowest', of: 'CAP', unit: 'V' },
		{ name: 'Highest CAP', take: 'highest', of: 'CAP', unit: 'V' }
	],
	sweep: { knob: 1, reading: 0 },
	steps: [
		{
			title: 'Two voltages to compare with',
			text: 'Three equal resistors stand between the supply and ground. They divide 5 V into `HIGH`, at two thirds, and `LOW`, at one third. The name 555 is often linked to these three 5 kΩ resistors.\n\nBoth voltages stay still. Everything else in the circuit moves between them.',
			section: 'Two reference voltages',
			follow: 'HIGH',
			at: 0.012
		},
		{
			title: 'The capacitor travels between them',
			text: 'Current through `RA` and `RB` charges `CT`, so `CAP` rises. When it passes `HIGH`, comparator `U1` reports it. Comparator `U2` reports the moment at which it falls below `LOW`.\n\nThe first trace shows all three voltages on one scale. `CAP` turns around at the two lines, as an RC circuit that never reaches its end.',
			section: 'Two comparators',
			follow: 'CAP',
			at: 0.0125,
			window: [0.008, 0.026]
		},
		{
			title: 'The latch remembers',
			text: 'Each comparator speaks for a few microseconds only, because `CAP` turns around at once. The latch turns these short pulses into a level that lasts: `SET` starts the high part of the output and `RESET` ends it.\n\nUse the event buttons beside Play. Each press moves to the next moment at which a part changed.',
			section: 'Memory',
			follow: 'SET',
			at: 0.0127,
			window: [0.0125, 0.0132]
		},
		{
			title: 'The switch closes the loop',
			text: 'While the output is low, `NQ` is high and `M1` connects `DIS` to ground. The capacitor then discharges through `RB` alone. When `CAP` reaches `LOW` the latch turns `M1` off, and the charge begins again.\n\nFollow `NQ` from the latch at the right to the gate at the left. This one net is what makes the circuit repeat.',
			follow: 'NQ',
			at: 0.0145,
			window: [0.008, 0.026],
			ask: {
				question: 'Can the output of this circuit be low for longer than it is high?',
				answers: ['Yes, with a large RB', 'Yes, with a large CT', 'No, whatever the values are'],
				right: 2,
				why: 'The charge passes through RA and RB, and the discharge through RB alone. The high part always lasts longer.'
			}
		},
		{
			title: 'Set the frequency',
			text: 'Each part of the cycle covers the same span between the two lines, so it lasts $0.693\\,RC$. Together they give $f = 1.44/((R_A + 2R_B)\\,C_T)$, which is 138 Hz for these values.\n\nThe supply voltage does not appear in the formula, since both lines move with it.',
			section: 'Timing parts',
			follow: 'CAP',
			at: 0.0145,
			change: {
				label: 'Double the discharge resistor',
				edits: [{ find: 'RB "47 kΩ"', put: 'RB "94 kΩ"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'The LED lights at the start and never goes out. CAP stays near zero.',
			edits: [
				{
					find: 'LATCH.nq -> M1.gate #orange [ortho net=NQ]',
					put: 'LATCH.q -> M1.gate #emerald [ortho net=Q]'
				}
			],
			why: 'The discharge switch was driven by the wrong output of the latch. It was closed exactly while the capacitor had to charge.'
		},
		{
			symptom: 'The LED blinks at less than half of the calculated frequency.',
			edits: [{ find: 'R2 "5 kΩ"', put: 'R2 "50 kΩ"' }],
			why: 'The middle resistor of the divider was ten times too large. The two reference voltages moved apart, so the capacitor had further to travel.'
		}
	],
	limits: [
		'The comparators answer within one step of the run, 5 µs. A real 555 needs less than that, and it draws a short pulse of supply current at each change.',
		'M1 is a switch of 10 Ω. The bipolar 555 uses a transistor that stops near 0.1 V.'
	]
};

const buck: Lesson = {
	track: 'Analogue',
	title: 'Buck converter with feedback',
	question: 'How does a switch that is only on or off make a quiet 5 V from 12 V?',
	summary: 'The power path and the complete control loop of a step-down converter.',
	after: ['rc'],
	lanes: ['OUT', 'SW', 'current L1', 'COMP TRI', 'GATE'],
	views: ['traces', 'sweep'],
	knobs: [
		{ part: 'VIN', unit: 'V', from: 8, to: 24, scale: 'even', step: 0.5 },
		{ part: 'RL', unit: 'Ω', from: 1, to: 20, scale: 'ratio' },
		{ part: 'L1', unit: 'H', from: 1e-5, to: 2.2e-4, scale: 'ratio' }
	],
	readings: [
		{ name: 'Output', take: 'mean', of: 'OUT', from: 0.0015, until: 0.0019, unit: 'V' },
		/* One period, so that the slow drift of the loop is not counted as ripple. */
		{ name: 'Ripple', take: 'ripple', of: 'OUT', from: 0.00189, until: 0.0019, unit: 'V' },
		{ name: 'On time', take: 'duty', of: 'SW', from: 0.0015, until: 0.0019, unit: '%' },
		{ name: 'Lowest output', take: 'lowest', of: 'OUT', from: 0.0019, unit: 'V' }
	],
	sweep: { knob: 0, reading: 2 },
	steps: [
		{
			title: 'The path of the energy',
			text: 'Follow `SW`. While `Q1` is on, it joins `SW` to 12 V and the current in `L1` grows. When `Q1` turns off, that current cannot stop at once, so it pulls `SW` just below ground and flows through `D1`.\n\nThe current in `L1` therefore never jumps. It climbs and falls in straight lines, 100 000 times a second.',
			section: 'Switch',
			follow: 'SW',
			at: 0.001505,
			window: [0.0015, 0.00154]
		},
		{
			title: 'The filter keeps the average',
			text: '`L1` and `CO` are a low-pass filter whose cutoff lies near 2.3 kHz, far below the switching frequency. What passes is the average of `SW`, so $V_{OUT} \\approx D \\cdot V_{IN}$, where $D$ is the share of time that `Q1` is on.\n\nThe diode takes a little more, so the real share is somewhat above 5/12.',
			section: 'Filter',
			follow: 'OUT',
			at: 0.001522,
			window: [0.0015, 0.00154]
		},
		{
			title: 'A comparator makes the pulses',
			text: '`TRI` is a triangle from 0 V to 3 V, and `COMP` is a slow voltage that crosses it. While `COMP` is above `TRI`, comparator `U2` holds the gate low, and a P-channel transistor is on when its gate is low.\n\nA higher `COMP` cuts the triangle nearer to its top, so the pulse becomes wider.',
			section: 'Turn the error into a duty cycle',
			follow: 'COMP',
			at: 0.001503,
			window: [0.0015, 0.00154]
		},
		{
			title: 'The loop closes',
			text: '`RA` and `RB` halve the output into `FB`. Amplifier `U1` compares it with the 2.5 V of `VREF`. If the output is too low, `COMP` rises, the pulses become wider and the output climbs until `FB` equals `VREF`.\n\nThe output is thus set by one reference and two resistors. The input voltage and the load have no place in $V_{OUT} = V_{REF}(1 + R_A/R_B)$.',
			section: 'Measure and compare',
			follow: 'FB',
			at: 0.0015,
			window: [0, 0.004],
			change: {
				label: 'Ask for 3.3 V',
				edits: [{ find: 'VREF "2.5 V"', put: 'VREF "1.65 V"' }]
			}
		},
		{
			title: 'A sudden load',
			text: 'At 2 ms the switch `S1` connects a second load. The current through `L1` cannot rise at once, so for a while `CO` supplies the difference and the output dips. The loop sees the dip in `FB` and corrects it.',
			section: 'Load',
			follow: 'OUT',
			at: 0.00206,
			window: [0.0018, 0.0036],
			ask: {
				question: 'Once the output is back, how has the on time changed?',
				answers: [
					'It is much longer, because the load is larger',
					'It is almost the same as before',
					'It is shorter, because the loop has corrected'
				],
				right: 1,
				why: 'The on time follows from the ratio of the two voltages, and neither has changed. The larger current comes from the short time during which the pulses were wider.'
			}
		}
	],
	faults: [
		{
			symptom: 'The output settles near 10 V where 5 V was designed.',
			edits: [{ find: 'RB "10 kΩ"', put: 'RB "3.3 kΩ"' }],
			why: 'The lower resistor of the divider was too small. The loop still made FB equal to 2.5 V, but it needed 10 V at the output to do so.'
		},
		{
			symptom: 'The output swings up and down by itself and never comes to rest.',
			edits: [{ find: 'CF "220 nF"', put: 'CF "15 nF"' }],
			why: 'The capacitor of the error amplifier was too small, so the loop corrected faster than L1 and CO could follow. Each correction arrived late and became the next error.'
		}
	],
	limits: [
		'The transistor changes between on and off at once, so the losses during each edge are left out. In a real converter they are a large part of the heat.',
		'The inductor never saturates and the capacitor has no series resistance. A real electrolytic capacitor would add most of the ripple.'
	]
};

const wien: Lesson = {
	track: 'Analogue',
	title: 'Wien bridge oscillator',
	question: 'How does an amplifier make a sine when nothing drives it?',
	summary: 'An amplifier that feeds itself, and the two diodes that keep it calm.',
	after: ['rc'],
	lanes: ['OUT', 'PLUS MINUS', 'current D1', 'current D2'],
	views: ['traces', 'spectrum', 'sweep'],
	spectrum: { net: 'OUT', upto: 12000 },
	knobs: [
		{ part: 'RD', unit: 'Ω', from: 2200, to: 47000, scale: 'ratio' },
		{ part: 'RG', unit: 'Ω', from: 6800, to: 15000, scale: 'ratio' },
		{ part: 'C2', unit: 'F', from: 4.7e-9, to: 2.2e-8, scale: 'ratio' }
	],
	readings: [
		{ name: 'Frequency', take: 'frequency', of: 'OUT', from: 0.018, unit: 'Hz' },
		{ name: 'Amplitude', take: 'amplitude', of: 'OUT', from: 0.02, unit: 'V' }
	],
	sweep: { knob: 0, reading: 1 },
	steps: [
		{
			title: 'A network that prefers one frequency',
			text: '`R1` and `C1` in series weaken low frequencies, and `R2` with `C2` weakens high ones. Between them lies one frequency that passes best, $f = 1/(2\\pi RC)$, here 1.59 kHz. Even that one arrives at `PLUS` with only a third of its size, and it arrives without delay.',
			section: 'Frequency network',
			follow: 'PLUS',
			at: 0.0201,
			window: [0.019, 0.022]
		},
		{
			title: 'The gain must be three',
			text: 'If the network keeps a third, an amplifier with a gain of three gives back exactly what was lost. The gain is $1 + (R_F + R_D)/R_G$, which is 3.5 here while the diodes are off. Each turn of the loop is therefore a little larger than the last.\n\nThe run starts with 20 mV on `C2`, as a trace of noise would.',
			section: 'Amplifier',
			follow: 'OUT',
			at: 0.0025,
			window: [0, 0.008],
			ask: {
				question: 'What happens if RD is 4.7 kΩ, so that the gain is 2.97?',
				answers: ['A smaller, steady sine', 'A sine that dies out', 'A sine at a lower frequency'],
				right: 1,
				why: 'Each turn returns slightly less than it took, so the sine shrinks to nothing. Only a gain of exactly three would hold it.'
			},
			change: {
				label: 'Lower the gain to 2.97',
				edits: [{ find: 'RD "10 kΩ"', put: 'RD "4.7 kΩ"' }]
			}
		},
		{
			title: 'Two diodes hold the size',
			text: 'A gain above three would drive the output into the supply limits and flatten its peaks. When the voltage across `RD` passes 0.6 V, one of the diodes conducts and takes `RD` partly out of the circuit. The gain falls towards 2.5 near each peak.\n\nThe size settles where the average gain over one period is three. Follow the two diode currents: each diode works near one of the peaks.',
			section: 'Gain and limiter',
			follow: 'MID',
			at: 0.0202,
			window: [0.019, 0.022]
		},
		{
			title: 'What the diodes cost',
			text: 'A gain that changes within each period bends the sine. The spectrum shows it as small lines at three and five times the frequency. A gain closer to three needs less help from the diodes and gives a purer sine, but it starts more slowly.',
			view: 'spectrum',
			follow: 'OUT',
			at: 0.02,
			window: [0, 0.025],
			change: {
				label: 'Bring the gain closer to three',
				edits: [{ find: 'RD "10 kΩ"', put: 'RD "6.8 kΩ"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'There is no output at all, although every part is connected.',
			edits: [{ find: 'RF "15 kΩ"', put: 'RF "1.5 kΩ"' }],
			why: 'The feedback resistor was ten times too small. The gain was 2.15, and the start voltage died away.'
		},
		{
			symptom: 'The upper half of the sine is much larger than the lower half.',
			edits: [
				{
					find: 'D1.cathode -> T2.node #blue [ortho net=OUT]',
					put: 'D1.cathode -> T3.node #rose [ortho net=MID]'
				}
			],
			why: 'Both ends of D1 were on the same net, so only D2 limited the sine, and it works on one half of it.'
		}
	],
	limits: [
		'A diode here is off below 0.6 V and on above it. A real diode turns on gradually, so the real distortion is smaller.',
		'Real circuits start from noise. The run starts from the voltage that the source gives to C2.'
	]
};

const tdr: Lesson = {
	track: 'Analogue',
	title: 'Reflections in a cable',
	question: 'How can one end of a cable tell you what is at the other end?',
	summary: 'Ten slices of cable, a sharp step, and the echo that returns.',
	after: ['rc'],
	lanes: ['STEP', 'NEAR FAR', 'N5'],
	views: ['traces', 'along', 'sweep'],
	along: ['NEAR', 'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8', 'N9', 'FAR'],
	knobs: [
		{ part: 'RL', unit: 'Ω', from: 5, to: 500, scale: 'ratio' },
		{ part: 'RS', unit: 'Ω', from: 10, to: 200, scale: 'ratio' }
	],
	readings: [
		{ name: 'NEAR before the echo', take: 'mean', of: 'NEAR', from: 6e-9, until: 10e-9, unit: 'V' },
		{ name: 'NEAR after the echo', take: 'mean', of: 'NEAR', from: 16e-9, until: 22e-9, unit: 'V' },
		{ name: 'FAR at the end', take: 'mean', of: 'FAR', from: 24e-9, unit: 'V' }
	],
	sweep: { knob: 0, reading: 1 },
	steps: [
		{
			title: 'A cable is many small parts',
			text: 'Every short piece of a cable has a little inductance along it and a little capacitance to the shield. Ten such slices stand in this drawing. Each slice passes the signal on after $\\sqrt{LC} = 0.5$ ns, so the whole cable takes 5 ns.',
			section: 'Ten slices of cable',
			follow: 'NEAR',
			at: 5e-9
		},
		{
			title: 'The step sees only the cable',
			text: 'The edge cannot know what stands at the far end. While it travels, the cable takes the current of a resistor of $Z_0 = \\sqrt{L/C} = 50\\ \\Omega$. With `RS` it forms a divider, so `NEAR` rises to half of the 2 V step.\n\nMove the cursor and watch the edge walk along the cable.',
			view: 'along',
			follow: 'NEAR',
			at: 5e-9
		},
		{
			title: 'A matched end sends nothing back',
			text: '`RL` equals the impedance of the cable, so it takes exactly the current that the edge brings. Any other resistor takes too much or too little, and the difference travels back as an echo of size $\\Gamma = (R_L - Z_0)/(R_L + Z_0)$.',
			follow: 'FAR',
			at: 15e-9,
			ask: {
				question: 'What does NEAR settle at when RL is 150 Ω?',
				answers: ['1 V, as before', '1.5 V', '2 V'],
				right: 1,
				why: 'The echo is (150 − 50)/(150 + 50), or one half, of the 1 V edge. It adds 0.5 V when it arrives.'
			},
			change: {
				label: 'End the cable with 150 Ω',
				edits: [{ find: 'RL "50 Ω"', put: 'RL "150 Ω"' }]
			}
		},
		{
			title: 'Time gives the distance',
			text: 'The echo reaches `NEAR` about 10 ns after the step began, which is 5 ns out and 5 ns back. A cable tester measures this time and divides by two. The sign of the echo names the trouble: a rise means an open or high resistance, and a fall means a short.\n\nThe sweep shows how the echo depends on `RL`. It vanishes at 50 Ω.',
			view: 'sweep',
			follow: 'NEAR'
		}
	],
	faults: [
		{
			symptom:
				'The end is matched, but NEAR shows a dip a few nanoseconds after the step. Where is the cable damaged?',
			edits: [{ find: 'C4 "10 pF"', put: 'C4 "47 pF"' }],
			why: 'The fourth slice had too much capacitance, as a crushed cable has. Its echo returns after about 4 ns, twice the delay of four slices.'
		},
		{
			symptom: 'NEAR rises to 1 V and falls to zero after about 10 ns.',
			edits: [{ find: 'RL "50 Ω"', put: 'RL "0.1 Ω"' }],
			why: 'The far end was a short circuit. Its echo is as large as the step and has the opposite sign.'
		}
	],
	limits: [
		'Ten slices cannot carry an edge as sharp as a real cable can. The small ripple behind each edge comes from the slices.',
		'The cable loses nothing. A real one weakens the echo with length, most of all at high frequency.'
	]
};

const pll: Lesson = {
	track: 'Analogue',
	title: 'Phase-locked loop',
	question: 'How does an oscillator learn to follow another one exactly?',
	summary: 'An XOR gate, a filter and a voltage-controlled oscillator in one loop.',
	after: ['wien'],
	lanes: ['REF', 'VCO', 'PHASE', 'VC', 'RAMP TH'],
	views: ['traces', 'sweep'],
	knobs: [
		{ part: 'REF', unit: 'Hz', from: 500, to: 6000, scale: 'even', step: 50 },
		{ part: 'R2', unit: 'Ω', from: 100, to: 10000, scale: 'ratio' },
		{ part: 'C1', unit: 'F', from: 4.7e-8, to: 4.7e-7, scale: 'ratio' }
	],
	readings: [
		{ name: 'Reference', take: 'frequency', of: 'REF', from: 0.01, unit: 'Hz' },
		{ name: 'Oscillator', take: 'frequency', of: 'VCO', from: 0.01, unit: 'Hz' },
		{ name: 'Control voltage', take: 'mean', of: 'VC', from: 0.01, unit: 'V' }
	],
	sweep: { knob: 0, reading: 1 },
	steps: [
		{
			title: 'An XOR gate measures the phase',
			text: '`PD` is high while `REF` and `VCO` differ. If the two square waves are in step, they never differ. Opposite waves differ all the time. The width of the pulses on `PHASE` is therefore the phase between them.',
			section: 'Compare the phases',
			follow: 'PHASE',
			at: 0.0161,
			window: [0.016, 0.018]
		},
		{
			title: 'The filter turns pulses into a voltage',
			text: '`R1` and `C1` average the pulses into `VC`. The small resistor `R2` lets a little of each pulse through at once, and this prompt share keeps the loop from swinging around its goal.',
			section: 'Smooth the answer',
			follow: 'VC',
			at: 0.0161,
			window: [0.0, 0.01]
		},
		{
			title: 'The voltage sets the speed',
			text: '`U1` turns `VC` into a ramp whose slope grows with `VC`. When the ramp reaches the threshold `TH`, comparator `U2` changes sides, and transistor `M1` reverses the ramp. The result is about 1 kHz for each volt of `VC`.\n\nThe threshold moves as well, because `R8` feeds the output back to it. This gives the ramp two turning points.',
			section: 'Oscillator: ramp',
			follow: 'RAMP',
			at: 0.0162,
			window: [0.016, 0.018]
		},
		{
			title: 'Locked',
			text: 'If the oscillator is slow, it falls behind, the pulses on `PHASE` widen, `VC` rises and the oscillator speeds up. The loop rests only when both frequencies are equal. What remains is a constant phase, and that phase is what holds `VC` at the right voltage.',
			follow: 'VC',
			at: 0.015,
			window: [0, 0.02],
			change: {
				label: 'Raise the reference to 3 kHz',
				edits: [{ find: 'REF "2 kHz"', put: 'REF "3 kHz"' }]
			}
		},
		{
			title: 'The end of its range',
			text: 'The sweep reads the frequency of the oscillator while the reference moves. In the middle the two are equal. Outside, the loop loses the reference and the oscillator goes its own way.',
			view: 'sweep',
			follow: 'VCO',
			ask: {
				question: 'What limits the highest frequency that this loop can follow?',
				answers: [
					'The XOR gate cannot give more than 5 V',
					'The capacitor C2 is too small',
					'The filter blocks everything above 160 Hz'
				],
				right: 0,
				why: 'VC is an average of the output of the gate, so it stays below 5 V, and 5 V means about 5 kHz. In practice the lock ends sooner, because the phase also has to stay in range while the loop moves.'
			}
		}
	],
	faults: [
		{
			symptom: 'PHASE stays at zero and the oscillator slows down until it stops.',
			edits: [
				{
					find: 'VCO.node -> PD.in2 #emerald [ortho net=VCO]',
					put: 'REF.out -> PD.in2 #blue [ortho net=REF]'
				}
			],
			why: 'The gate compared the reference with itself. The two inputs never differed, so the control voltage fell to zero.'
		},
		{
			symptom: 'The loop still locks, but VC rests near 0.5 V where 2 V was expected.',
			edits: [{ find: 'C2 "1 nF"', put: 'C2 "220 pF"' }],
			why: 'The capacitor of the ramp was too small. The oscillator ran more than four times too fast for every control voltage, so the loop had to hold VC very low, close to the end of its range.'
		}
	],
	limits: [
		'The gate, the comparator and the transistor change at once. In a real loop their delays limit the highest frequency.',
		'There is no noise, so the locked oscillator does not wander as a real one does.'
	]
};

const classd: Lesson = {
	track: 'Analogue',
	title: 'Class-D amplifier',
	question: 'How can two switches play music?',
	summary: 'A comparator, a half bridge and a filter that turn pulses into sound.',
	after: ['buck'],
	lanes: ['AUDIO TRI', 'GATE', 'SW', 'OUT', 'current QH'],
	views: ['traces', 'spectrum', 'sweep'],
	spectrum: { net: 'SW', upto: 500000 },
	knobs: [
		{ part: 'AUDIO', unit: 'V', from: 0.1, to: 2.5, scale: 'even', step: 0.1 },
		{ part: 'RG', unit: 'Ω', from: 1, to: 10000, scale: 'ratio' },
		{ part: 'SPK', unit: 'Ω', from: 4, to: 16, scale: 'even', step: 1 }
	],
	readings: [
		{ name: 'Output amplitude', take: 'amplitude', of: 'OUT', from: 0.001, unit: 'V' },
		{ name: 'Peak current in QH', take: 'peak current', of: 'QH', from: 0.001, unit: 'A' }
	],
	sweep: { knob: 0, reading: 0 },
	steps: [
		{
			title: 'Sound becomes width',
			text: 'Comparator `U1` compares the sound with a triangle of 200 kHz. Where the sound is high it stays above the triangle for longer, so the pulses become wider. The size of the sound is now stored in the timing of the edges.',
			section: 'Compare the sound with a triangle',
			follow: 'AUDIO',
			at: 0.00125,
			window: [0.00124, 0.00128]
		},
		{
			title: 'Two switches, one output',
			text: '`QH` joins `SW` to +12 V while the gate is low, and `QL` joins it to −12 V while the gate is high. A switch that is on has little voltage across it, and one that is off carries no current. Little power is lost in either state, and this is why such an amplifier stays cool.',
			section: 'Half bridge',
			follow: 'SW',
			at: 0.001252,
			window: [0.00124, 0.00128]
		},
		{
			title: 'The filter finds the sound again',
			text: 'The spectrum of `SW` holds the sound at 1 kHz and strong lines around 200 kHz and its multiples. `L1` and `C1` pass everything below about 23 kHz and stop the rest. The amplifier has a gain of $V_{supply}/V_{triangle} = 12/2 = 6$.',
			view: 'spectrum',
			section: 'Filter',
			follow: 'OUT',
			at: 0.00125,
			window: [0, 0.002]
		},
		{
			title: 'When both switches are on',
			text: 'During each edge the gate passes through a range in which both transistors conduct. With 1 Ω and 100 pF this lasts less than a nanosecond. A slower gate keeps the two supplies joined for longer, and a very large current flows straight through both transistors.',
			section: 'Gate drive',
			follow: 'GATE',
			at: 0.001252,
			window: [0.00124, 0.00126],
			ask: {
				question: 'What limits that current?',
				answers: [
					'The loudspeaker',
					'Only the resistance of the two transistors',
					'The inductor L1'
				],
				right: 1,
				why: 'The current flows from one supply through QH and QL into the other. The loudspeaker and the inductor are not in this path, so only 0.1 Ω remains against 24 V.'
			},
			change: {
				label: 'Slow the gate down',
				edits: [{ find: 'RG "1 Ω"', put: 'RG "4.7 kΩ"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'The sound is twice as loud as designed and its peaks are cut flat.',
			edits: [
				{
					find: 'TRI "4 V 200 kHz triangle on -2 V"',
					put: 'TRI "1.8 V 200 kHz triangle on -0.9 V"'
				}
			],
			why: 'The triangle was too small, so the gain was more than twice as large. At its peaks the sound left the triangle altogether and the pulses joined together.'
		},
		{
			symptom: 'A strong 200 kHz ripple rides on the output.',
			edits: [{ find: 'L1 "47 µH"', put: 'L1 "4.7 µH"' }],
			why: 'The inductor was much too small. The cutoff of the filter moved up to about 73 kHz, too close to the switching frequency.'
		}
	],
	limits: [
		'Each transistor turns on 2 V past its threshold and at once. The current while both are on would be lower in reality, because real transistors do not turn on fully in the middle of an edge.',
		'The loudspeaker is a plain resistor. A real one has a coil and a cone that change its impedance with frequency.'
	]
};

const pid: Lesson = {
	track: 'Analogue',
	title: 'PID motor control',
	question: 'What does each of the three letters in PID do for a motor?',
	summary: 'A complete PID controller made of five amplifiers, with a motor and a tacho.',
	after: ['buck'],
	lanes: ['SET SPEED', 'ERR', 'P I D', 'DRIVE'],
	views: ['traces', 'sweep'],
	knobs: [
		{ part: 'RP', unit: 'Ω', from: 1000, to: 220000, scale: 'ratio' },
		{ part: 'RI', unit: 'Ω', from: 10000, to: 1e6, scale: 'ratio' },
		{ part: 'RD', unit: 'Ω', from: 1000, to: 1e6, scale: 'ratio' }
	],
	readings: [
		{ name: 'Speed before the load', take: 'last', of: 'SPEED', until: 1.19, unit: 'V' },
		{ name: 'Highest speed', take: 'highest', of: 'SPEED', from: 0, unit: 'V' },
		{ name: 'Lowest speed after the load', take: 'lowest', of: 'SPEED', from: 1.2, unit: 'V' }
	],
	sweep: { knob: 0, reading: 2 },
	steps: [
		{
			title: 'The error drives everything',
			text: '`SET` is the wanted speed and `SPEED` is what the tacho reports, both as voltages. Amplifier `U1` subtracts them. Its output `ERR` is large when the motor starts and small once the motor runs as asked.\n\nAt 1.2 s a brake begins to load the motor. All three branches then answer in their own way.',
			frame: ['SET', 'R1', 'U1', 'ERR'],
			follow: 'ERR',
			at: 0.12
		},
		{
			title: 'P answers the error of now',
			text: '`U2` multiplies the error by $R_P/R_5 = 3$. The branch has no memory: when the error vanishes, so does its answer. Alone, it can never remove the error completely, because the motor needs some drive to keep running and only an error can provide it.\n\nTake the integral away and look at the speed before the load.',
			section: 'Proportional: the error now',
			follow: 'P',
			at: 1.1,
			change: {
				label: 'Switch the integral off',
				edits: [{ find: 'RI "100 kΩ"', put: 'RI "1000 MΩ"' }]
			}
		},
		{
			title: 'I collects the errors of the past',
			text: '`U3` charges `CI` with a current that follows the error. As long as any error remains, `I` keeps moving, and it stops only when the error is zero. It then holds exactly the drive that the motor needs.\n\nAfter the brake begins, `I` moves to a new level and carries the extra load.',
			section: 'Integral: the errors before',
			follow: 'I',
			at: 1.6,
			ask: {
				question: 'The error is zero and the motor runs. Where does the drive come from?',
				answers: ['From P', 'From I', 'From D'],
				right: 1,
				why: 'P and D are both zero without an error or a change. The charge on CI is what remains.'
			}
		},
		{
			title: 'D answers the change',
			text: '`U4` sees the error through a capacitor, so it reacts to how fast the error changes. It answers the brake before the error has had time to grow, and it is silent when nothing changes. `RS` limits this answer, since a step changes infinitely fast.\n\nThe branch is quick and it also magnifies noise. For this reason many real controllers leave it out.',
			section: 'Derivative: how fast it changes',
			follow: 'D',
			at: 0.052,
			window: [0.04, 0.14]
		},
		{
			title: 'Tune it',
			text: '`U5` adds the three and drives the motor. Move the three sliders and keep the runs that you like. A larger P makes the dip under the brake smaller. A larger integral, which means a smaller `RI`, removes the error sooner until the speed begins to pass its goal.',
			section: 'Add the three',
			follow: 'SPEED',
			at: 0.4,
			window: [0, 2],
			change: {
				label: 'Make the integral ten times faster',
				edits: [{ find: 'RI "100 kΩ"', put: 'RI "10 kΩ"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'SPEED races away in the wrong direction and ignores the wanted value.',
			edits: [
				{
					find: 'TG.in -> R3.in #emerald [ortho net=SPEED]\nTG.out -> G8.in #slate [ortho net=GND]',
					put: 'TG.out -> R3.in #emerald [ortho net=SPEED]\nTG.in -> G8.in #slate [ortho net=GND]'
				}
			],
			why: 'The wires of the tacho were exchanged. More speed looked like more error, and the controller answered with still more drive.'
		},
		{
			symptom: 'The speed settles at about half of the wanted value, and ERR reads zero.',
			edits: [{ find: 'R1 "10 kΩ"', put: 'R1 "30 kΩ"' }],
			why: 'One of the four equal resistors around U1 was wrong. The controller did its work and removed the error that it could see, but it compared the speed with half of the wanted value.'
		}
	],
	limits: [
		'The motor is a winding and a rotating mass. Its inductance and the friction of a standing motor are left out.',
		'The supply gives any current. A real controller also limits the current, and then the integral needs care while the limit is active.'
	]
};

const sigmadelta: Lesson = {
	track: 'Analogue',
	title: 'Sigma-delta converter',
	question: 'How does a stream of single bits carry a smooth voltage?',
	summary: 'An integrator, a comparator and a flip-flop that write a voltage as bits.',
	after: ['timer'],
	lanes: ['IN OUT', 'SUM REF', 'BITS', 'CLK'],
	views: ['traces', 'spectrum', 'sweep'],
	spectrum: { net: 'BITS', upto: 250000 },
	knobs: [
		{ part: 'VIN', unit: 'V', from: 0.1, to: 2.4, scale: 'even', step: 0.05 },
		{ part: 'C1', unit: 'F', from: 4.7e-10, to: 1e-8, scale: 'ratio' }
	],
	readings: [
		{ name: 'Mean of the bits', take: 'mean', of: 'BITS', from: 0.001, unit: 'V' },
		{ name: 'Output amplitude', take: 'amplitude', of: 'OUT', from: 0.001, unit: 'V' }
	],
	sweep: { knob: 0, reading: 1 },
	steps: [
		{
			title: 'The bits crowd together',
			text: '`BITS` knows two voltages only, 0 V and 5 V. Where the input is high there are more ones, and where it is low there are more zeros. The share of ones follows the input.\n\nCompare `IN` with `BITS` over one period of the sine.',
			follow: 'BITS',
			at: 0.00125,
			window: [0.001, 0.002]
		},
		{
			title: 'The integrator keeps the account',
			text: '`U1` adds up two currents, one from the input and one from the last bit. Each bit pushes `SUM` in one direction and the input pushes it in the other. `SUM` is what the bits still owe to the input.',
			section: 'Add up the difference',
			follow: 'SUM',
			at: 0.00125,
			window: [0.00124, 0.00128]
		},
		{
			title: 'One decision for each clock',
			text: 'Comparator `U2` asks a single question: is `SUM` above the 2.5 V of `REF`? The flip-flop takes the answer at the rising edge of `CLK` and holds it for one period. That answer is the next bit, and through `R2` it corrects the account at once.',
			section: 'Decide: 1 or 0',
			follow: 'Q',
			at: 0.001253,
			window: [0.00124, 0.00128]
		},
		{
			title: 'A constant voltage makes a pattern',
			text: 'With a constant input the pattern can be counted. At 3.75 V, which is three quarters of 5 V, three of every four bits are ones.',
			follow: 'BITS',
			at: 0.00125,
			window: [0.00124, 0.00128],
			ask: {
				question: 'What would the pattern be for 1.25 V?',
				answers: ['One 1 in every four bits', 'Half ones and half zeros', 'All zeros'],
				right: 0,
				why: 'The share of ones equals the input divided by 5 V, and 1.25 V is one quarter.'
			},
			change: {
				label: 'Hold the input at 3.75 V',
				edits: [
					{
						find: 'VIN "1.5 V 1 kHz on 2.5 V" at (120,370) #blue [type=voltage-ac',
						put: 'VIN "3.75 V" at (120,370) #blue [type=voltage-dc'
					}
				]
			}
		},
		{
			title: 'The error goes where it can be removed',
			text: 'One bit is a crude copy, so the error is large. The loop does not remove it. It moves the error to high frequency, as the spectrum shows: the floor is low beside the 1 kHz tone and rises to the right. The two RC filters then keep the quiet part.',
			view: 'spectrum',
			section: 'Average the bits',
			follow: 'OUT',
			at: 0.00125,
			window: [0, 0.002]
		}
	],
	faults: [
		{
			symptom: 'SUM runs to its limit and the bits never change.',
			edits: [
				{
					find: 'FF.q -> R2.in #emerald [ortho net=Q]',
					put: 'FF.nq -> R2.in #orange [ortho net=BITS]'
				}
			],
			why: 'The feedback came from the inverted output. Each bit then increased the debt that it should have paid.'
		},
		{
			symptom: 'The output is a rough staircase where a smooth sine was expected.',
			edits: [{ find: 'CLK "500 kHz"', put: 'CLK "25 kHz"' }],
			why: 'The clock was twenty times too slow. There were only 25 bits for each period of the sine, and the filters could not hide the steps between them.'
		}
	],
	limits: [
		'This loop has one integrator. Converters for sound use several, and they push the error out of the way much harder.',
		'A real chip replaces the two RC filters with a digital filter that turns the bits into numbers.'
	]
};

export const ANALOGUE = {
	rc,
	timer,
	buck,
	wien,
	tdr,
	pll,
	classd,
	pid,
	sigmadelta
} satisfies Partial<Record<LabId, Lesson>>;
