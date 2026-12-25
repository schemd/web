/** How a lab is written down. The text is English here, and the page translates it. */
import type { LabId } from '../../labs/ids.ts';
import type { Reading } from '../../labs/readings.ts';
import type { Knob, LabFault, LabStep, LabView } from '../../labs/types.ts';

export interface Lesson {
	readonly track: 'Digital' | 'Analogue' | 'Quantum';
	readonly title: string;
	/** What the lab answers, as the reader would ask it. */
	readonly question: string;
	/** One sentence for the list of labs. */
	readonly summary: string;
	/** The labs that this one builds on. */
	readonly after: readonly LabId[];
	readonly lanes: readonly string[];
	readonly views: readonly LabView[];
	readonly knobs: readonly Knob[];
	readonly readings: readonly Reading[];
	readonly sweep?: { readonly knob: number; readonly reading: number };
	readonly along?: readonly string[];
	readonly spectrum?: { readonly net: string; readonly upto: number };
	/** `$…$` is a formula, and `code` stands between backticks. */
	readonly steps: readonly (Omit<LabStep, 'html'> & { readonly text: string })[];
	readonly faults: readonly LabFault[];
	/** What the model leaves out. */
	readonly limits: readonly string[];
}
