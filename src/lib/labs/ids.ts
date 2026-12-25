/** Every lab, in the order it is taught. An address keeps its name when a lab changes. */
export const LAB_IDS = [
	'adder',
	'rc',
	'bell',
	'timer',
	'teleport',
	'buck',
	'statechart',
	'qec',
	'wien',
	'lfsr',
	'grover',
	'tdr',
	'pll',
	'classd',
	'pid',
	'sigmadelta',
	'uart',
	'kickback'
] as const;
export type LabId = (typeof LAB_IDS)[number];
export const isLabId = (id: string): id is LabId => (LAB_IDS as readonly string[]).includes(id);
