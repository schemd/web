/**
 * Bring an edited JSON document back into the source it was made from.
 *
 * Converting JSON writes a whole new schemd document, which drops comments,
 * spacing and relative placement even when the edit only changed one value.
 * When the edit is limited to labels, colours and positions, those words are
 * changed in the author's own lines instead. The result is then converted
 * again: if it does not describe exactly the edited document, it is discarded
 * and the caller uses the full conversion.
 */
import type { SchemdJsonComponent, SchemdJsonDocument } from '@schemd/json';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What this merge cannot edit: everything except a label, a colour and a position. */
const rest = (part: SchemdJsonComponent) => ({
	...part,
	label: undefined,
	color: undefined,
	at: undefined
});

function editLine(line: string, before: SchemdJsonComponent, after: SchemdJsonComponent) {
	let next = line;
	if (before.label !== after.label) {
		if (before.label === undefined || after.label === undefined) return undefined;
		if (/["\n]/.test(after.label) || !next.includes('"' + before.label + '"')) return undefined;
		next = next.replace('"' + before.label + '"', () => '"' + after.label + '"');
	}
	if (!same(before.at, after.at)) {
		const place = /\bat\s*\(\s*-?[\d.]+\s*,\s*-?[\d.]+\s*\)(?=[^"]*(?:"[^"]*"[^"]*)*$)/;
		if (!after.at || !place.test(next)) return undefined;
		next = next.replace(place, `at (${after.at.x}, ${after.at.y})`);
	}
	if (before.color !== after.color) {
		if (!before.color || !after.color) return undefined;
		const at = next.lastIndexOf(before.color);
		if (at < 0) return undefined;
		next = next.slice(0, at) + after.color + next.slice(at + before.color.length);
	}
	return next;
}

export function mergeJson(
	source: string,
	before: SchemdJsonDocument,
	after: SchemdJsonDocument,
	lineOf: ReadonlyMap<string, number>,
	read: (source: string, document: SchemdJsonDocument) => SchemdJsonDocument
): string | undefined {
	if (
		!same(before.connections ?? [], after.connections ?? []) ||
		!same(before.annotations ?? [], after.annotations ?? []) ||
		!same(before.components.map(rest), after.components.map(rest))
	)
		return undefined;
	const lines = source.split('\n');
	for (const [index, part] of after.components.entries()) {
		const old = before.components[index]!;
		if (same(old, part)) continue;
		const line = lineOf.get(part.id);
		const edited = line === undefined ? undefined : editLine(lines[line - 1] ?? '', old, part);
		if (line === undefined || edited === undefined) return undefined;
		lines[line - 1] = edited;
	}
	const merged = lines.join('\n');
	try {
		const result = read(merged, after);
		return same(result.components, after.components) &&
			same(result.connections ?? [], after.connections ?? []) &&
			same(result.annotations ?? [], after.annotations ?? [])
			? merged
			: undefined;
	} catch {
		return undefined;
	}
}
