/** What the server sends to a lab page. Every text is already in the reader's language. */
import type { Change } from './bench.ts';
import type { OpenLab } from './open.ts';
import type { Reading } from './readings.ts';

export interface Knob {
	readonly part: string;
	readonly unit: string;
	readonly from: number;
	readonly to: number;
	/** Equal steps, or equal ratios. */
	readonly scale: 'even' | 'ratio';
	/** The smallest change, for an even scale. */
	readonly step?: number;
}
export interface LabStep {
	readonly title: string;
	/** HTML, with formulas already typeset. */
	readonly html: string;
	/** The section of the drawing to show, by its name in the source. */
	readonly section?: string;
	/**
	 * Parts that the text names, with the first one to look at in front. A drawing that is too large
	 * to read as a whole opens there. Without them it opens at the followed net.
	 */
	readonly frame?: readonly string[];
	/** The net to follow. */
	readonly follow?: string;
	/** Where to put the cursor, in seconds or steps. */
	readonly at?: number;
	/** The stretch of time to show. */
	readonly window?: readonly [number, number];
	readonly view?: LabView;
	readonly change?: { readonly label: string; readonly edits: readonly Change[] };
	readonly ask?: {
		readonly question: string;
		readonly answers: readonly string[];
		readonly right: number;
		readonly why: string;
	};
}
export interface LabFault {
	readonly symptom: string;
	readonly edits: readonly Change[];
	readonly why: string;
}
export type LabView = 'traces' | 'state' | 'sweep' | 'spectrum' | 'along' | 'notes';
export interface LabPage {
	readonly id: string;
	readonly title: string;
	readonly question: string;
	readonly source: string;
	/** Names of nets that share one trace. An entry such as `bus SUM` shows a number. */
	readonly lanes: readonly string[];
	readonly views: readonly LabView[];
	readonly knobs: readonly Knob[];
	readonly readings: readonly Reading[];
	/** Which knob and which reading the sweep starts with. */
	readonly sweep?: { readonly knob: number; readonly reading: number };
	/** Nets in the order they stand along the cable, or the net whose spectrum to show. */
	readonly along?: readonly string[];
	readonly spectrum?: { readonly net: string; readonly upto: number };
	readonly steps: readonly LabStep[];
	readonly faults: readonly LabFault[];
	readonly limits: readonly string[];
	readonly opened: OpenLab;
	/** Set for a circuit from a link: where this browser keeps the reader's changes to it. */
	readonly linked?: string;
	/** A message about how the link was read. */
	readonly notice?: string;
}
