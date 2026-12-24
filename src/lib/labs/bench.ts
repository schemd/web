/**
 * What a lab's source says besides the drawing.
 *
 * A lab is one schemd file, and everything the simulation needs is in it. A label carries a part's
 * value, `//# Name` opens a section that the page frames on the drawing, and `//! run 4 ms` sets up
 * the run. The compiler reads the last two as comments, so the same file opens anywhere.
 */

export interface Quantity {
	readonly value: number;
	readonly unit: string;
	/** Where the number and its unit stand in the text. */
	readonly from: number;
	readonly to: number;
}

const PREFIX: Record<string, number> = {
	T: 1e12,
	G: 1e9,
	M: 1e6,
	k: 1e3,
	'': 1,
	m: 1e-3,
	u: 1e-6,
	µ: 1e-6,
	μ: 1e-6,
	n: 1e-9,
	p: 1e-12
};
const UNIT = String.raw`(?:([TGMkmu\u00b5\u03bcnp])?(\u03a9|\u2126|\\Omega|Hz|F|H|V|A|s)(?![A-Za-z0-9])|(%|°))`;
/** `4700`, `.5`, `1e3` or `−2.5`, but never the end of a longer token such as `1.2.3` or `5,000`. */
const NUMBER = String.raw`(?<![\w.^×*][+\-−–]?|\d[,/]|(?:^|[\s,])[\d.]+\s+)([+\-−]?(?:\d+\.?\d*|\.\d+)(?:[eE][+\-]?\d+)?)`;
const QUANTITY = new RegExp(NUMBER + String.raw`\s*` + UNIT, 'g');
/** Anything that ends in a unit and holds a figure, whether or not it can be read. */
const WRITTEN = new RegExp(
	String.raw`(?<![\p{L}_\d.])[+\-−±]?[\d.][^\s"]*?\s*[A-Za-z]?` + UNIT,
	'gu'
);

/** Every number with a unit in a label, in the order written. */
export function quantities(text: string): Quantity[] {
	return [...text.matchAll(QUANTITY)]
		.map((found) => ({
			value: Number(found[1]!.replace('−', '-')) * PREFIX[found[2] ?? '']!,
			unit: found[4] ?? (/^(?:\\Omega|\u2126)$/.test(found[3]!) ? 'Ω' : found[3]!),
			from: found.index,
			to: found.index + found[0].length
		}))
		.filter((item) => Number.isFinite(item.value));
}

/** The first thing in a text that looks like a value and cannot be read as one. */
export function unread(text: string): string | undefined {
	const ends = new Set(quantities(text).map((item) => item.to));
	return [...text.matchAll(WRITTEN)].find((found) => !ends.has(found.index + found[0].length))?.[0];
}

/** The only plain number in a text, such as a gain. */
export function plainNumber(text: string): number | undefined {
	const found = new RegExp(NUMBER + String.raw`(?![\w.,])`).exec(text);
	const value = Number(found?.[1]!.replace('−', '-') ?? NaN);
	return Number.isFinite(value) ? value : undefined;
}

/** The first number with this unit, or the one that follows a word such as `after`. */
export function quantity(text: string, unit: string, after?: string): number | undefined {
	let from = 0;
	if (after) {
		const word = new RegExp('(?:^|[\\s,])' + after + '\\s+', 'i').exec(text);
		if (!word) return undefined;
		from = word.index + word[0].length;
	}
	const found = quantities(text).find((item) => item.unit === unit && item.from >= from);
	return found && !(after && found.from > from) ? found.value : undefined;
}

/** Three figures, a prefix and the unit: `4.70 kΩ`. */
export function say(value: number, unit: string, figures = 3): string {
	if (!Number.isFinite(value)) return '–';
	if (unit === '%' || unit === '°') return Number(value.toPrecision(figures)) + ' ' + unit;
	const size = Math.abs(value);
	if (size < 1e-13) return '0 ' + unit;
	const steps = [
		[1e6, 'M'],
		[1e3, 'k'],
		[1, ''],
		[1e-3, 'm'],
		[1e-6, 'µ'],
		[1e-9, 'n'],
		[1e-12, 'p']
	] as const;
	const [scale, prefix] = steps.find(([step]) => size >= step * 0.9995) ?? steps.at(-1)!;
	return Number((value / scale).toPrecision(figures)) + ' ' + prefix + unit;
}

const DECLARATION = /^\s*[\w-]+:([A-Za-z_][\w-]*)\s*(?:"((?:[^"\\]|\\.)*)")?/;
const HEADING = /^\s*\/\/#\s*(.+?)\s*$/;
const DIRECTIVE = /^\s*\/\/!\s*(\S+)\s*(.*?)\s*$/;

export interface Section {
	readonly name: string;
	/** Part ids declared under this heading. */
	readonly parts: readonly string[];
	/** One-based, from the heading to the line before the next one. */
	readonly from: number;
	readonly to: number;
}

export interface Bench {
	readonly sections: readonly Section[];
	/** `//! word rest` lines, by word. */
	readonly settings: ReadonlyMap<string, { readonly text: string; readonly line: number }>;
	/** One-based line of each declaration. */
	readonly lines: ReadonlyMap<string, number>;
}

export function readBench(source: string): Bench {
	const rows = source.split('\n');
	const settings = new Map<string, { text: string; line: number }>();
	const lines = new Map<string, number>();
	const sections: { name: string; parts: string[]; from: number; to: number }[] = [];
	rows.forEach((row, index) => {
		const heading = HEADING.exec(row);
		if (heading) {
			sections.push({ name: heading[1]!, parts: [], from: index + 1, to: rows.length });
			const before = sections.at(-2);
			if (before) before.to = index;
			return;
		}
		const setting = DIRECTIVE.exec(row);
		if (setting) {
			/* A source can name several buses, so each is kept under its own name. */
			const [word, name = '', ...rest] = setting.slice(1).join(' ').trim().split(/\s+/);
			if (word === 'bus') settings.set('bus ' + name, { text: rest.join(' '), line: index + 1 });
			else settings.set(word!, { text: setting[2]!, line: index + 1 });
			return;
		}
		const part = DECLARATION.exec(row)?.[1];
		if (!part) return;
		lines.set(part, index + 1);
		sections.at(-1)?.parts.push(part);
	});
	return { sections: sections.filter((section) => section.parts.length), settings, lines };
}

/** The label a part's line carries now. */
export function labelOf(source: string, part: string): string | undefined {
	for (const row of source.split('\n')) {
		const found = DECLARATION.exec(row);
		if (found?.[1] === part) return found[2] ?? '';
	}
	return undefined;
}

/** Rewrite one part's line and leave every other character alone. */
function editPart(source: string, part: string, edit: (row: string) => string): string {
	return source
		.split('\n')
		.map((row) => (DECLARATION.exec(row)?.[1] === part ? edit(row) : row))
		.join('\n');
}

/** Write a new value over the first number with that unit in a part's label. */
export function setQuantity(source: string, part: string, unit: string, value: number): string {
	return editPart(source, part, (row) => {
		const open = row.indexOf('"') + 1;
		const close = row.indexOf('"', open);
		if (!open || close < 0) return row;
		const found = quantities(row.slice(open, close)).find((item) => item.unit === unit);
		if (!found) return row;
		return row.slice(0, open + found.from) + say(value, unit) + row.slice(open + found.to);
	});
}

/** Replace a `type=` option, such as the level of a logic input. */
export function setType(source: string, part: string, type: string): string {
	return editPart(source, part, (row) => row.replace(/\btype=[\w-]+/, 'type=' + type));
}

/** Write a `//!` line, or add it above the first section when the source has none. */
export function setSetting(source: string, word: string, text: string): string {
	const row = '//! ' + word + ' ' + text;
	const line = readBench(source).settings.get(word)?.line;
	const rows = source.split('\n');
	if (line) rows[line - 1] = row;
	else
		rows.splice(
			Math.max(
				0,
				rows.findIndex((item) => HEADING.test(item))
			),
			0,
			row
		);
	return rows.join('\n');
}

export interface Change {
	/** The exact text to find, and what takes its place. */
	readonly find: string;
	readonly put: string;
}
/** Apply a step's edits. Undefined when the source no longer holds the text to change. */
export function applyChanges(source: string, changes: readonly Change[]): string | undefined {
	let next = source;
	for (const { find, put } of changes) {
		const at = next.indexOf(find);
		if (at < 0) return undefined;
		next = next.slice(0, at) + put + next.slice(at + find.length);
	}
	return next;
}

/** The edits that take the same edits back, whatever else has changed in the source. */
export const reverse = (changes: readonly Change[]): Change[] =>
	changes.map(({ find, put }) => ({ find: put, put: find })).reverse();

/** Zero-based lines of `after` that the original does not have, for marking what changed. */
export function changedLines(before: string, after: string): number[] {
	const left = new Map<string, number>();
	for (const row of before.split('\n')) left.set(row, (left.get(row) ?? 0) + 1);
	return after.split('\n').flatMap((row, index) => {
		const count = left.get(row) ?? 0;
		if (count) left.set(row, count - 1);
		return count || !row.trim() ? [] : [index];
	});
}
