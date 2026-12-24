/** Why this site refuses a SPICE netlist that schemd-spice would write. */
import type { translator } from '../i18n/index.ts';
import { mergedDevices, mergedNodes } from '../continuity/spice-cards.ts';

const NODES =
	'SPICE ignores the case of names and reads GND as node 0, so the nets "{0}" and "{1}" would become one. Rename one of them.';
const DEVICES =
	'SPICE ignores the case of names, so the parts "{0}" and "{1}" would have the same one. Rename one of them.';

/** The crate keeps names that differ only in case apart, but whatever reads its netlist does not. */
export function refusal(deck: string, rows: string): string | undefined {
	for (const [message, names] of [
		[NODES, mergedNodes(deck, rows)],
		[DEVICES, mergedDevices(deck)]
	] as const)
		if (names) return message.replace(/\{(\d)\}/g, (_, index: string) => names[Number(index)]!);
	return undefined;
}

/** The packages write their refusals in English and those stay as written. These are translated. */
export function sayRefusal(t: ReturnType<typeof translator>, message: string): string {
	for (const known of [NODES, DEVICES]) {
		const names = new RegExp('^' + known.replace(/\{\d\}/g, '([^"]+)') + '$').exec(message);
		if (names) return t(known, names.slice(1));
	}
	return message;
}
