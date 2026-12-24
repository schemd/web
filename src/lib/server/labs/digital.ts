/** The lessons for circuits whose answer is a one, a zero or a state. */
import type { LabId } from '../../labs/ids.ts';
import type { Lesson } from './lesson.ts';

const adder: Lesson = {
	track: 'Digital',
	title: 'Four-bit adder',
	question: 'Why does a computer need time to add 7 and 1?',
	summary: 'Twenty gates that add two numbers, with the carry visible on its way.',
	after: [],
	lanes: ['bus A', 'bus B', 'bus SUM', 'C1', 'C2', 'C3', 'S3'],
	views: ['traces'],
	knobs: [],
	readings: [
		{ name: 'Sum', take: 'value', of: 'SUM', unit: '' },
		{ name: 'Last change', take: 'length', of: '', unit: 's' }
	],
	steps: [
		{
			title: 'Add one column',
			text: 'Bit 0 adds the last digits of both numbers. `X0` is high when exactly one of them is 1. If both are, `N0` is high as well, and a 1 must be carried into the next column.\n\nHere both digits are 1, so the sum bit is 0 and `MAKE0` is 1. In binary, 1 + 1 = 10.',
			section: 'Bit 0',
			follow: 'MAKE0',
			at: 3.5e-7
		},
		{
			title: 'A column with a carry',
			text: 'Every other column adds three digits: its two inputs and the carry `C1` from the column before. The gates `Y1`, `M1` and `O1` do for the carry what the first pair did for the inputs.\n\nPress an input in the drawing to change it, and watch the line of the source that changes with it.',
			section: 'Bit 1',
			follow: 'C1',
			at: 3.5e-7
		},
		{
			title: 'The carry has to walk',
			text: 'Each gate answers 10 ns after its inputs change. For 7 + 1 the carry made in the first column must pass through every other one. Step through the events: `C1`, `C2` and `C3` rise one after another, 20 ns apart.',
			follow: 'C3',
			at: 5e-8,
			window: [0, 1.6e-7],
			ask: {
				question: 'What does the sum read while the carry is still on its way?',
				answers: ['Nothing, it waits', 'Wrong numbers', 'The right number from the start'],
				right: 1,
				why: 'The gates never wait. They answer whatever stands at their inputs, so the bus passes through wrong sums before it reaches 8.'
			}
		},
		{
			title: 'The slowest sum sets the clock',
			text: 'A processor cannot know which sums are slow, so its clock must allow for the slowest. Some sums need no carry at all: 5 + 2 is ready after two gates.\n\nAn adder of 64 bits built like this one would wait for 64 columns. Real adders compute several carries in advance.',
			follow: 'S3',
			at: 3.5e-7,
			window: [0, 1.6e-7],
			change: {
				label: 'Add 5 and 2',
				edits: [
					{
						find: 'logic:A1 at (100,440) #blue [type=high]',
						put: 'logic:A1 at (100,440) #blue [type=low]'
					},
					{
						find: 'logic:B0 at (100,200) #violet [type=high]',
						put: 'logic:B0 at (100,200) #violet [type=low]'
					},
					{
						find: 'logic:B1 at (100,540) #violet [type=low]',
						put: 'logic:B1 at (100,540) #violet [type=high]'
					}
				]
			}
		}
	],
	faults: [
		{
			symptom: 'The adder says that 7 + 1 is 0.',
			edits: [
				{
					find: 'O1.out -> M2.in1 #amber [ortho net=C2]',
					put: 'B2.out -> M2.in1 #violet [ortho net=B2]'
				}
			],
			why: 'One gate of bit 2 read an input where it should have read the carry. The carry stopped there and never reached bit 3.'
		},
		{
			symptom: 'The adder says that 7 + 1 is 10.',
			edits: [{ find: 'xor:Y1 at', put: 'or:Y1 at' }],
			why: 'Y1 was an OR gate. It behaves like an XOR gate until both of its inputs are 1, and this sum is the first to try that.'
		}
	],
	limits: [
		'Every gate has the same delay. In a real chip the delay depends on the gate, on the length of the wires and on how many inputs it drives.',
		'All inputs start at 0 and change together after 10 ns.'
	]
};

const statechart: Lesson = {
	track: 'Digital',
	title: 'Pedestrian crossing',
	question: 'What does a traffic light remember when you press the button?',
	summary: 'A crossing described by its states, its timers and one stored wish.',
	after: ['adder'],
	lanes: ['GREEN', 'AMBER', 'RED', 'WALK', 'flag asked'],
	views: ['traces'],
	knobs: [],
	readings: [
		{ name: 'Crossings', take: 'visits', of: 'WALK', from: 0, unit: '' },
		{ name: 'Time for cars', take: 'share', of: 'GREEN', from: 0, unit: 'chance' }
	],
	steps: [
		{
			title: 'One state at a time',
			text: 'The machine is always in exactly one of four states. An arrow says what must happen before it leaves: a time that has passed, an event, or both.\n\nPress Play and watch the marked state. The line `//! events` in the source says when somebody presses the button.',
			follow: 'GREEN',
			at: 1
		},
		{
			title: 'The button does not change the light',
			text: 'The arrow from `GREEN` back to itself waits for `button`. It changes nothing that a driver could see. It only sets `asked`, one bit that says somebody is waiting.\n\nThe machine then stays green until ten seconds have passed, so that cars are not stopped again and again.',
			section: 'Cars move',
			follow: 'GREEN',
			at: 4
		},
		{
			title: 'A condition in brackets',
			text: 'The arrow to `AMBER` reads `after 10 s [asked]`. Both must be true. With nobody waiting, the time alone changes nothing and the cars keep moving.',
			section: 'Cars move',
			follow: 'AMBER',
			at: 11,
			ask: {
				question:
					'Somebody presses at 22 s, one second before the light turns green. What becomes of that press?',
				answers: [
					'It starts a new crossing at once',
					'It is lost, because no arrow waited for it',
					'It is stored for the next round'
				],
				right: 1,
				why: 'At 22 s the machine is in WALK, and only GREEN has an arrow for the button. The event passes without effect, and this person has to press again.'
			}
		},
		{
			title: 'Keep the wish',
			text: 'A press that arrives during the walk is lost. If it should count, `WALK` needs its own arrow for the button. One line is enough.\n\nThis is the use of a state diagram: a missing case is a missing arrow, and you can see it.',
			section: 'People cross',
			follow: 'WALK',
			at: 22.5,
			change: {
				label: 'Let WALK remember the button too',
				edits: [
					{
						find: 'WALK.top -> GREEN.bottom',
						put: 'WALK.left -> WALK.bottom #slate [ortho label="button / set asked" marker-end=arrow]\nWALK.top -> GREEN.bottom'
					}
				]
			}
		}
	],
	faults: [
		{
			symptom:
				'After the first crossing the light turns red again and again, although nobody pressed in time.',
			edits: [{ find: 'after 2 s [asked] / clear asked', put: 'after 2 s [asked]' }],
			why: 'The wish was never cleared. The machine believed that somebody was still waiting.'
		},
		{
			symptom: 'Cars wait at red for ever and nobody may cross.',
			edits: [{ find: 'after 2 s [asked] / clear asked', put: 'after 2 s [not asked]' }],
			why: 'The condition was the wrong way round. The machine reached RED only because somebody had asked, and then it waited for nobody to have asked.'
		}
	],
	limits: [
		'Timers are exact, and an event takes no time at all.',
		'A real crossing also checks its lamps and has a safe state for a failure. Those states are missing here.'
	]
};

const lfsr: Lesson = {
	track: 'Digital',
	title: 'Shift register that shuffles',
	question: 'How can four flip-flops and one gate look random?',
	summary: 'A linear feedback shift register that visits 15 states before it repeats.',
	after: ['adder'],
	lanes: ['CLK', 'bus STATE', 'Q1', 'Q2', 'Q3', 'Q4', 'NEXT'],
	views: ['traces'],
	knobs: [{ part: 'CLK', unit: 'Hz', from: 5e5, to: 4e6, scale: 'ratio' }],
	readings: [
		{ name: 'State at the end', take: 'value', of: 'STATE', unit: '' },
		{ name: 'Share of ones', take: 'share', of: 'Q4', from: 0.5e-6, until: 15.5e-6, unit: 'chance' }
	],
	steps: [
		{
			title: 'Everything moves one place',
			text: 'All four flip-flops share one clock. At each rising edge every one of them copies what stood at its input just before, so the four bits move one place to the right.\n\nStep through an edge. `Q1` to `Q4` change together, one gate delay after `CLK`.',
			section: 'Shift register',
			follow: 'CLK',
			at: 2.51e-6,
			window: [2.4e-6, 6.6e-6]
		},
		{
			title: 'The new bit comes from the old ones',
			text: 'The place on the left needs a new bit. `TAP` makes it from the last two: it is 1 when `Q3` and `Q4` are equal. The register thus feeds itself, and the whole future follows from its present state.',
			section: 'Feedback',
			follow: 'NEXT',
			at: 4.3e-6,
			window: [2.4e-6, 8.6e-6]
		},
		{
			title: 'Fifteen states, then the same again',
			text: 'The bus shows the four bits as one number. From 0 it visits 15 different states in a mixed order and returns to 0 at the fifteenth edge. Four bits have 16 patterns, so only one is missing.',
			follow: 'Q4',
			at: 1.46e-5,
			window: [0, 1.8e-5],
			ask: {
				question: 'Which pattern does the register never visit?',
				answers: ['0000', '1111', '1010'],
				right: 1,
				why: 'From 1111 the last two bits are equal, so the new bit is 1 again and the register would never leave. The loop therefore passes around it.'
			}
		},
		{
			title: 'The choice of taps matters',
			text: 'Only some pairs of taps give the full 15 states. With `Q2` in place of `Q3` the register returns after six. Long registers with well chosen taps repeat only after billions of steps, and they fill test signals, radio codes and error checks.\n\nNone of this is secret. Whoever sees a few bits can compute all the others.',
			section: 'Feedback',
			follow: 'NEXT',
			at: 6.3e-6,
			window: [0, 1.8e-5],
			change: {
				label: 'Take Q2 in place of Q3',
				edits: [
					{
						find: 'F3.q -> TAP.in2 #rose [ortho net=Q3]',
						put: 'F2.q -> TAP.in2 #violet [ortho net=Q2]'
					}
				]
			}
		}
	],
	faults: [
		{
			symptom: 'The register stays at 0 for ever.',
			edits: [{ find: 'xnor:TAP', put: 'xor:TAP' }],
			why: 'With an XOR gate two equal zeros give another zero, so 0000 never changes. This version works only if the register starts somewhere else.'
		},
		{
			symptom: 'Q3 changes at the wrong times and the states repeat early.',
			edits: [
				{
					find: 'K3.node -> F3.clock #slate [ortho net=CLK]',
					put: 'F2.q -> F3.clock #violet [ortho net=Q2]'
				}
			],
			why: 'The clock input of F3 was connected to a data net. It copied its input only when Q2 rose, and not at every edge of the clock.'
		}
	],
	limits: [
		'The clock reaches all flip-flops at the same moment. On a chip the clock lines need great care to come close to that.',
		'The flip-flops start at 0. Real ones start in an unknown state and need a reset.'
	]
};

const uart: Lesson = {
	track: 'Digital',
	title: 'UART, from sender to receiver',
	question: 'How do two devices with separate clocks share one wire?',
	summary: 'A sender and a receiver of 84 parts that carry the letter A at 115 200 baud.',
	after: ['lfsr'],
	lanes: ['LINE', 'BIT', 'LOAD', 'bus SENT', 'bus RECEIVED', 'WAIT'],
	views: ['traces', 'sweep'],
	knobs: [{ part: 'RXCLK', unit: 'Hz', from: 1.6e6, to: 2.1e6, scale: 'even', step: 1e4 }],
	readings: [
		{ name: 'Final byte', take: 'value', of: 'RECEIVED', unit: '' },
		{ name: 'Sample after the start', take: 'delay', of: 'GO', to: 'BIT', from: 0, unit: 's' }
	],
	sweep: { knob: 0, reading: 0 },
	steps: [
		{
			title: 'Ten bits in a row',
			text: 'The letter A is the number 65, or `01000001`. Its bits stand at the inputs `D7` to `D0`. The sender adds a 0 in front and a 1 behind, so ten bits leave through a single wire.\n\nThe wire rests at 1. The first 0 tells the receiver that something begins.',
			follow: 'LINE',
			at: 6.5e-5,
			window: [0, 1.3e-4]
		},
		{
			title: 'Load, then shift',
			text: 'A multiplexer stands before each flip-flop of the sender. While `LOAD` is high it takes the prepared bit, and otherwise it takes the bit of the neighbour on the left. One edge of `TXCLK` loads all ten bits together. Every later edge moves them one place towards `LINE`.',
			section: 'Sender: load, then shift',
			follow: 'LOAD',
			at: 2.2e-5,
			window: [1e-5, 6e-5]
		},
		{
			title: 'The falling edge wakes the receiver',
			text: 'The receiver has its own clock and does not know when a letter comes. It only watches `LINE`. When the wire falls while the receiver waits, `GO` gives a short pulse. It fills the shift register with ones and sets the latch `BUSY`, which releases the counter.',
			section: 'Receiver: find the start',
			follow: 'GO',
			at: 2.171e-5,
			window: [2.165e-5, 2.185e-5]
		},
		{
			title: 'Read each bit in its middle',
			text: '`RXCLK` runs 16 times faster than the bits. Four flip-flops count its edges, and their last output `BIT` rises after 8 of them and then after every 16. That is the middle of each bit, as far as possible from the edges on both sides.\n\nFollow `BIT` and compare it with `LINE` above it.',
			section: 'Receiver: count to the middle of a bit',
			follow: 'BIT',
			at: 4.35e-5,
			window: [1.8e-5, 6.5e-5]
		},
		{
			title: 'The start bit ends the work',
			text: 'Each sample moves the register one place. After ten of them the start bit, the only 0 that is certain, arrives at `R0`. Gate `DONE` sees it and stops the counter. The eight bits before it are the letter, and `RECEIVED` reads 65.',
			section: 'Receiver: collect the bits',
			follow: 'DONE',
			at: 1.08e-4,
			window: [2e-5, 1.2e-4]
		},
		{
			title: 'How wrong may a clock be?',
			text: 'The receiver counts from the start bit only, so an error of its clock grows with each bit. In the last bit it may reach half a bit at most. The sweep changes `RXCLK` and reads the letter that arrives. The flat part in the middle is the range in which the letter is still right.',
			view: 'sweep',
			follow: 'BIT',
			ask: {
				question: 'About how far may the two clocks differ over ten bits?',
				answers: ['About 0.5 %', 'About 5 %', 'About 50 %'],
				right: 1,
				why: 'Half a bit in nine and a half is a little more than 5 %. Two devices share this allowance, so each is usually kept within 2 %.'
			}
		}
	],
	faults: [
		{
			symptom: 'The receiver reads 161 and not 65.',
			edits: [{ find: 'RXCLK "1.8432 MHz"', put: 'RXCLK "1.7 MHz"' }],
			why: 'The clock of the receiver was 8 % too slow. Each sample came a little later than the one before, and near the end of the letter the receiver read the next bit in place of the right one.'
		},
		{
			symptom: 'The receiver is busy from the first moment and reads 255.',
			edits: [
				{
					find: 'INV.out -> GO.in1 #violet [ortho net=LOW]',
					put: 'FAR.node -> GO.in1 #cyan [ortho net=LINE]'
				}
			],
			why: 'GO read the wire itself and not its inverse. A wire at rest is 1, so the receiver began at once, although no letter was on its way.'
		}
	],
	limits: [
		'The wire has no length and no noise. A real receiver takes three samples near the middle of each bit and follows the majority.',
		'The start pulse of the receiver depends on gate delays. A real chip uses a clocked state machine for this purpose.'
	]
};

export const DIGITAL = { adder, statechart, lfsr, uart } satisfies Partial<Record<LabId, Lesson>>;
