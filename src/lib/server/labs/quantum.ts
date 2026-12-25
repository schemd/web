/** The lessons for circuits whose answer is a probability. */
import type { LabId } from '../../labs/ids.ts';
import type { Lesson } from './lesson.ts';

const bell: Lesson = {
	track: 'Quantum',
	title: 'Entangled pair',
	question: 'How can two results agree when neither was decided in advance?',
	summary: 'Two gates make a Bell pair, and two angles test it.',
	after: [],
	lanes: ['Q0', 'Q1'],
	views: ['state', 'traces', 'sweep'],
	knobs: [
		{ part: 'ALICE', unit: '°', from: -180, to: 180, scale: 'even', step: 5 },
		{ part: 'BOB', unit: '°', from: -180, to: 180, scale: 'even', step: 5 }
	],
	readings: [
		{ name: 'Agreement', take: 'agreement', of: '', unit: '' },
		{ name: 'Alice reads 1', take: 'chance', of: '1?', unit: 'chance' },
		{ name: 'Bob reads 1', take: 'chance', of: '?1', unit: 'chance' }
	],
	sweep: { knob: 1, reading: 0 },
	steps: [
		{
			title: 'Two gates make a pair',
			text: 'Step through the gates. `H1` puts the first qubit into an equal mix of 0 and 1. `CX1` then flips the second qubit where the first is 1. Two terms remain, 00 and 11, each with a chance of one half: $(|00\\rangle + |11\\rangle)/\\sqrt{2}$.',
			section: 'Make the pair',
			follow: 'Q0',
			at: 2
		},
		{
			title: 'Neither qubit has a direction',
			text: 'Look at each qubit on its own. After `H1` the arrow of `Q0` has length 1. After `CX1` both arrows are gone. The pair as a whole is in a definite state, but neither half is. This is what entangled means.',
			section: 'Make the pair',
			follow: 'Q1',
			at: 2
		},
		{
			title: 'Measure along two directions',
			text: 'Alice and Bob each turn their qubit before they measure it. The agreement is the chance of equal results minus the chance of different ones. For this pair it is $\\cos(a - b)$, where $a$ and $b$ are the two angles.\n\nTake more shots: each result alone is random, with one half for 0 and one half for 1 at every angle.',
			section: 'Choose the angles',
			follow: 'Q0',
			at: 6,
			change: {
				label: 'Let both use the same angle',
				edits: [{ find: 'BOB "45°"', put: 'BOB "0°"' }]
			}
		},
		{
			title: 'Draw the curve',
			text: 'The sweep turns the angle of Bob through a full circle. The agreement follows a cosine. Results that were fixed in advance could give at most a straight line between the same end points.',
			view: 'sweep',
			follow: 'Q1',
			at: 6
		},
		{
			title: 'The test that settles it',
			text: 'Alice uses 0° or 90°, and Bob uses 45° or −45°. Measure the agreement for all four pairs and keep each run. Three of them give 0.707, and the pair 90° with −45° gives −0.707.\n\nAdd the first three and subtract the last: the result is 2.83. If every answer had been written down in advance, this number could never pass 2. Experiments give the quantum value.',
			view: 'notes',
			follow: 'Q0',
			at: 6,
			change: {
				label: 'Turn Alice to 90°',
				edits: [{ find: 'ALICE "0°"', put: 'ALICE "90°"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'Alice always reads 0, and Bob is no longer linked to her.',
			edits: [{ find: 'hadamard:H1 "H"', put: 'zgate:H1 "Z"' }],
			why: 'The first gate was a Z gate. It leaves |0⟩ as it is, so there was no mix for CX1 to share.'
		},
		{
			symptom: 'With both angles at 0° the results always differ, where they should always agree.',
			edits: [
				{ find: 'prepare:Q1 "|0⟩"', put: 'prepare:Q1 "|1⟩"' },
				{ find: 'BOB "45°"', put: 'BOB "0°"' }
			],
			why: 'The second qubit started as 1. This also makes an entangled pair, 01 and 10, but another one than the test expects.'
		}
	],
	limits: [
		'The gates and the detectors are perfect. In an experiment noise lowers the agreement, and lost pairs need care.',
		'The chances are exact. The number of the shot only chooses which result the page follows.'
	]
};

const teleport: Lesson = {
	track: 'Quantum',
	title: 'Quantum teleportation',
	question: 'How does a qubit reach another place when only two ordinary bits are sent?',
	summary: 'A state moves from one qubit to another through a shared pair and two bits.',
	after: ['bell'],
	lanes: ['MSG', 'A', 'B'],
	views: ['state', 'traces'],
	knobs: [
		{ part: 'RY1', unit: '°', from: 0, to: 180, scale: 'even', step: 5 },
		{ part: 'PH1', unit: '°', from: -180, to: 180, scale: 'even', step: 5 }
	],
	readings: [
		{ name: 'M3 reads 0', take: 'chance', of: '??0', unit: 'chance' },
		{ name: 'M1 reads 1', take: 'chance', of: '1??', unit: 'chance' },
		{ name: 'M2 reads 1', take: 'chance', of: '?1?', unit: 'chance' }
	],
	steps: [
		{
			title: 'A state to send',
			text: '`RY1` and `PH1` give the qubit `MSG` a direction, 60° from the pole and turned by 40°. Look at its arrow. The goal is to give the qubit `B` exactly this arrow, although no wire leads from `MSG` to `B`.',
			section: 'The state to send',
			follow: 'MSG',
			at: 3
		},
		{
			title: 'A pair shared in advance',
			text: '`H1` and `CX1` entangle `A` with `B`. In a real network this pair is made beforehand, and `B` travels to the other place. It carries nothing yet: its arrow has no length.',
			section: 'A shared pair',
			follow: 'B',
			at: 4
		},
		{
			title: 'Join, then measure',
			text: '`CX2` and `H2` join the message with `A`, and then both are measured. The four results come equally often whatever the message was, so they tell nothing about it. The measurement also destroys the message at its first place.\n\nNo copy is ever made. This is a law for qubits and the reason for the whole detour.',
			section: 'Join and measure',
			follow: 'MSG',
			at: 8
		},
		{
			title: 'Two bits repair the rest',
			text: 'After the measurement `B` holds the message, but it may be flipped, turned, or both. The two results say which. `CX3` flips it if `M2` read 1, and `CZ1` turns it if `M1` read 1. After that the arrow of `B` equals the one that `MSG` had.',
			section: 'Two bits, two corrections',
			follow: 'B',
			at: 10,
			ask: {
				question: 'Can this send a message faster than light?',
				answers: [
					'Yes, B changes at the moment of the measurement',
					'No, B is useless until the two bits arrive'
				],
				right: 1,
				why: 'Without the two bits B looks completely random at the other place. The bits travel as ordinary signals do.'
			}
		},
		{
			title: 'Check it',
			text: 'The last gates undo `RY1` and `PH1` on `B`. If the state arrived whole, `M3` must read 0 every time. Take several shots: the first two bits change, and the third is always 0.\n\nChange the message without changing the check, and the third bit begins to fail.',
			section: 'Undo the preparation',
			follow: 'B',
			at: 13,
			change: {
				label: 'Send 120° and still check for 60°',
				edits: [{ find: 'RY1 "60°"', put: 'RY1 "120°"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'M3 is right whenever M1 reads 0, and often wrong when M1 reads 1.',
			edits: [{ find: 'cz:CZ1 at', put: 'cnot:CZ1 at' }],
			why: 'The second correction was a CNOT gate. It flipped B, where the first bit asks for a turn of the phase.'
		},
		{
			symptom: 'The results are wrong as if B had never met A.',
			edits: [{ find: 'hadamard:H1 "H"', put: 'xgate:H1 "X"' }],
			why: 'Without H1 the two qubits A and B were not entangled. They were both 1, and a definite pair cannot carry a message.'
		}
	],
	limits: [
		'The two measured bits continue on the same wires, drawn as qubits. In a real network they travel as ordinary messages.',
		'The shared pair is perfect. A noisy pair would deliver a noisy message.'
	]
};

const qec: Lesson = {
	track: 'Quantum',
	title: 'Quantum error correction',
	question: 'How do you repair a qubit that you are not allowed to look at?',
	summary: 'Three qubits carry one state, and two more find the damage.',
	after: ['bell'],
	lanes: ['S0', 'S1', 'D0', 'D1', 'D2'],
	views: ['state', 'traces', 'sweep'],
	knobs: [
		{ part: 'E0', unit: '°', from: 0, to: 180, scale: 'even', step: 5 },
		{ part: 'E1', unit: '°', from: 0, to: 180, scale: 'even', step: 5 },
		{ part: 'E2', unit: '°', from: 0, to: 180, scale: 'even', step: 5 }
	],
	readings: [
		{ name: 'State recovered', take: 'chance', of: '??0', unit: 'chance' },
		{ name: 'S0 reads 1', take: 'chance', of: '1??', unit: 'chance' },
		{ name: 'S1 reads 1', take: 'chance', of: '?1?', unit: 'chance' }
	],
	sweep: { knob: 1, reading: 0 },
	steps: [
		{
			title: 'Spread one state over three qubits',
			text: '`RY1` prepares a state on `D0`. The gates `CX1` and `CX2` spread it: the 0 part becomes 000 and the 1 part becomes 111. These are not three copies, since no single qubit knows the state any more.',
			section: 'One qubit spread over three',
			follow: 'D0',
			at: 3
		},
		{
			title: 'Something goes wrong',
			text: '`E0`, `E1` and `E2` stand for the noise. An angle of 180° flips a qubit completely, and here it strikes `D1`. The two terms are now 010 and 101. In both of them the middle qubit is the odd one.',
			section: 'Noise',
			follow: 'D1',
			at: 6
		},
		{
			title: 'Ask whether two are equal',
			text: 'A measurement of `D1` itself would destroy the state. The qubits `S0` and `S1` ask something safer. `S0` learns whether `D0` and `D1` are equal, and `S1` learns the same about `D1` and `D2`.\n\nThe answers are the same for 010 and for 101, so they reveal the error and nothing about the state.',
			section: 'Two parity questions',
			follow: 'S0',
			at: 16,
			ask: {
				question: 'S0 reads 1 and S1 reads 0. Which qubit was flipped?',
				answers: ['D0', 'D1', 'D2'],
				right: 0,
				why: 'D0 differs from D1, while D1 and D2 are equal. The odd one is D0.'
			}
		},
		{
			title: 'Repair the odd one',
			text: 'Three gates with two controls each cover the three cases. `T1` flips `D1` back when both answers are 1. The X gates between them turn a 0 into a 1, so that `T0` and `T2` can wait for the other two patterns.',
			section: 'Correction',
			follow: 'D1',
			at: 17
		},
		{
			title: 'Small errors become whole ones',
			text: 'Real noise turns a qubit by a small angle. The question about equality forces a decision: afterwards the qubit is either untouched or flipped completely, and both cases can be repaired. The sweep turns `E1` from 0° to 180°, and the state is recovered at every angle.',
			view: 'sweep',
			follow: 'D1',
			at: 26
		},
		{
			title: 'Two errors are too many',
			text: 'If two qubits flip, the third looks like the odd one, and the repair completes the damage. The code helps only when errors are rare: with a chance $p$ for each qubit it fails in about $3p^2$ of all cases.',
			section: 'Noise',
			follow: 'D0',
			at: 26,
			change: {
				label: 'Flip D0 as well',
				edits: [{ find: 'E0 "0°"', put: 'E0 "180°"' }]
			}
		}
	],
	faults: [
		{
			symptom: 'S0 finds the error every time, but S1 reads 0 in half of all shots.',
			edits: [{ find: 'cz:P3 at', put: 'swap:P3 at' }],
			why: 'P3 was a SWAP gate. It exchanged the two qubits where S1 should have compared itself with D1.'
		},
		{
			symptom:
				'Both questions are answered correctly, yet the state returns in only three of four shots.',
			edits: [{ find: 'xgate:X1 "X"', put: 'phase:X1 "0°"' }],
			why: 'X1 did nothing. T0 should answer to the pattern 1 and 0, and without X1 it answered to 1 and 1. It flipped D0, which was intact.'
		}
	],
	limits: [
		'This code repairs flips only. A turn of the phase passes unnoticed, and a complete code needs at least five qubits.',
		'The gates of the repair are perfect. In a real machine they add errors of their own.'
	]
};

const grover: Lesson = {
	track: 'Quantum',
	title: 'Grover search',
	question: 'How do you find one entry among eight with two questions?',
	summary: 'Two rounds of 20 gates that raise one answer above seven others.',
	after: ['kickback'],
	lanes: ['Q0', 'Q1', 'Q2'],
	views: ['state', 'traces'],
	knobs: [],
	readings: [
		{ name: 'Finds 101', take: 'chance', of: '101', unit: 'chance' },
		{ name: 'Finds 111', take: 'chance', of: '111', unit: 'chance' }
	],
	steps: [
		{
			title: 'Begin with every answer',
			text: 'Three H gates give all eight patterns the same amplitude, $1/\\sqrt{8}$. A measurement now would be a blind guess with a chance of 12.5 %.',
			section: 'Every answer at once',
			follow: 'Q0',
			at: 3
		},
		{
			title: 'The question marks the answer',
			text: 'The five gates of the first section know the answer 101. They change the sign of that one amplitude and leave its size alone. Look at the small clock hands beside the bars: one of them now points the other way, while all chances are still equal.\n\nThe X gates choose the pattern. They stand where the answer has a 0.',
			section: 'Round 1: mark 101',
			follow: 'Q1',
			at: 8
		},
		{
			title: 'Turn about the average',
			text: 'The next fifteen gates reflect every amplitude about their average. Seven of them are a little above it and come down. The marked one lies far below zero, so it is thrown far above the others. Its chance rises from 12.5 % to 78 %.',
			section: 'Round 1: turn about the average',
			follow: 'Q0',
			at: 23
		},
		{
			title: 'A second round',
			text: 'The same twenty gates raise the chance to 94.5 %. An ordinary search needs four or five questions on average for eight entries. For $N$ entries Grover needs about $\\frac{\\pi}{4}\\sqrt{N}$.',
			section: 'Round 2: turn about the average',
			follow: 'Q2',
			at: 43,
			ask: {
				question: 'What would a third round do?',
				answers: [
					'Raise the chance to almost 100 %',
					'Lower it, because the search turns past its goal',
					'Nothing'
				],
				right: 1,
				why: 'Each round turns the state by the same angle. After the second it is nearly there, and a third would carry it past, down to 33 %.'
			}
		},
		{
			title: 'Search for something else',
			text: 'The pattern lives in the X gates of the two marking sections. A gate that does nothing in their place, such as a phase of 0°, changes the 0 of `Q1` into a 1. The search then finds 111.',
			section: 'Round 1: mark 101',
			follow: 'Q1',
			at: 46,
			change: {
				label: 'Mark 111 in both rounds',
				edits: [
					{ find: 'xgate:MX1 "X"', put: 'phase:MX1 "0°"' },
					{ find: 'xgate:MY1 "X"', put: 'phase:MY1 "0°"' },
					{ find: 'xgate:MX2 "X"', put: 'phase:MX2 "0°"' },
					{ find: 'xgate:MY2 "X"', put: 'phase:MY2 "0°"' }
				]
			}
		}
	],
	faults: [
		{
			symptom: 'After two rounds no answer is much more likely than the others.',
			edits: [{ find: 'hadamard:DH1 "H"', put: 'phase:DH1 "0°"' }],
			why: 'One H gate beside the Toffoli gate was missing. Without it the gate flips a qubit where it should change a sign, and the reflection fails.'
		},
		{
			symptom: 'The first round works, but the second one ruins it.',
			edits: [{ find: 'xgate:MX2 "X"', put: 'phase:MX2 "0°"' }],
			why: 'An X gate of the second round was missing. The question marked another pattern and then left Q1 changed.'
		}
	],
	limits: [
		'The marking gates are written with the answer in mind. In a real search they would test a condition whose answer nobody knows.',
		'Nothing disturbs the qubits. On present machines the noise of so many gates would hide part of the gain.'
	]
};

const kickback: Lesson = {
	track: 'Quantum',
	title: 'Phase kickback',
	question: 'How can a gate change the qubit that only controls it?',
	summary: 'A phase that seems to belong to the target appears on the control.',
	after: ['bell'],
	lanes: ['CTRL', 'TARGET'],
	views: ['state', 'traces', 'sweep'],
	knobs: [{ part: 'U', unit: '°', from: 0, to: 360, scale: 'even', step: 5 }],
	readings: [{ name: 'Control reads 1', take: 'chance', of: '1', unit: 'chance' }],
	sweep: { knob: 0, reading: 0 },
	steps: [
		{
			title: 'A control in both states',
			text: '`H1` puts the control into an equal mix of 0 and 1. Its arrow points along x. The target stays at |1⟩, and nothing in this circuit will ever change it.',
			section: 'Prepare',
			follow: 'CTRL',
			at: 1
		},
		{
			title: 'The gate acts on one half only',
			text: 'The gate `U` turns the phase of |1⟩ on the target by 120°, but only in the part where the control is 1. The state becomes $(|01\\rangle + e^{i\\varphi}|11\\rangle)/\\sqrt{2}$.\n\nThe target is |1⟩ in both parts, so the phase can be written with the control as well. The arrow of the control has turned by 120°, and the target has not moved.',
			section: 'The gate',
			follow: 'CTRL',
			at: 2,
			ask: {
				question: 'What happens if the target starts as |0⟩?',
				answers: [
					'The control turns by the same angle',
					'Nothing turns at all',
					'The target turns and the control does not'
				],
				right: 1,
				why: 'The gate gives a phase to |1⟩ only. A target of |0⟩ receives none, so there is nothing to pass to the control.'
			},
			change: {
				label: 'Start the target as |0⟩',
				edits: [{ find: 'TARGET "|1⟩"', put: 'TARGET "|0⟩"' }]
			}
		},
		{
			title: 'Make the phase visible',
			text: 'A phase alone changes no chance. `H2` turns the direction along x back to the pole, so the angle becomes a chance: the control reads 1 with $\\sin^2(\\varphi/2)$, which is 75 % for 120°.',
			section: 'Read the control',
			follow: 'CTRL',
			at: 3
		},
		{
			title: 'Read an unknown angle',
			text: 'The sweep turns the angle of `U` through a full circle and reads the control each time. In the other direction the curve is a measuring instrument: the chance tells the angle of a gate that nobody has opened. Grover search and the factoring algorithm of Shor both rest on this step.',
			view: 'sweep',
			follow: 'CTRL',
			at: 4
		}
	],
	faults: [
		{
			symptom: 'The control reads 1 in half of all shots, whatever the angle is.',
			edits: [{ find: 'hadamard:H2 "H"', put: 'zgate:H2 "Z"' }],
			why: 'The last gate was a Z gate. The phase was still there, but nothing turned it into a chance.'
		},
		{
			symptom: 'The control always reads 0, although the angle is 120°.',
			edits: [{ find: 'prepare:TARGET "|1⟩"', put: 'prepare:TARGET "|0⟩"' }],
			why: 'The target started as |0⟩, which receives no phase from this gate.'
		}
	],
	limits: [
		'One shot gives one bit, so a real measurement of the angle needs many repetitions.',
		'The target must be in a state that the gate leaves alone. For other targets the two qubits become entangled.'
	]
};

export const QUANTUM = { bell, teleport, qec, grover, kickback } satisfies Partial<
	Record<LabId, Lesson>
>;
