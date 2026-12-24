/** The empty board: a lab without a lesson, for a circuit that the reader brings. */
import type { Lesson } from './lesson.ts';

export const BOARD: Lesson = {
	track: 'Analogue',
	title: 'Your own circuit',
	question: 'What does your circuit do?',
	summary: 'An empty lab that runs the source you write.',
	after: [],
	lanes: [],
	views: ['traces', 'state', 'sweep'],
	knobs: [],
	readings: [],
	steps: [
		{
			title: 'Write a circuit and it runs',
			text: 'Edit the source, or replace all of it. The parts choose the engine: resistors and sources are solved as voltages, a drawing made of gates is run as logic, qubits become a state, and states with arrows become a machine.\n\nThe value of a part is its label, such as `"10 kΩ"` or `"5 V 1 kHz"`. Everything stays in this browser unless you copy a link.'
		},
		{
			title: 'Lines that start with //!',
			text: 'These comments configure the run, and every other tool ignores them. `//! run 5 ms step 5 us` sets its length and its smallest step. A capacitor is charged before the run by `//! start C1 5 V`, and `//! gate 10 ns` is the delay of each gate.\n\nA line such as `//! bus SUM S2 S1 S0` reads several nets as one number.'
		},
		{
			title: 'Sections',
			text: 'A line such as `//# Loss` gives the parts below it a name. The buttons above the drawing then show one section at a time, together with the nets that touch it.\n\nThe tab `Part by part` says which equation the engine uses for each part, and the tab with the engine shows the code that solves them.',
			section: 'Loss'
		}
	],
	faults: [],
	limits: [
		'The circuit engine knows resistors, capacitors, inductors, sources, diodes, transistors, switches, amplifiers and motors. It names every part that it does not know.'
	]
};
