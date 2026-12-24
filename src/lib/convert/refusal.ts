/** Why this site refuses a SPICE netlist that schemd-spice would write. */
import type { translator } from '../i18n/index.ts';

const MERGED =
	'SPICE ignores the case of names and reads GND as node 0, so the nets "{0}" and "{1}" would become one. Rename one of them.';

export const mergedMessage = ([first, second]: readonly [string, string]) =>
	MERGED.replace('{0}', () => first).replace('{1}', () => second);

const FOUND = new RegExp('^' + MERGED.replace(/\{\d\}/g, '([^"]+)') + '$');

/** The packages write their refusals in English and those stay as written. This one is translated. */
export function sayRefusal(t: ReturnType<typeof translator>, message: string): string {
	const names = FOUND.exec(message);
	return names ? t(MERGED, names.slice(1)) : message;
}
