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
	p: 1e-12,
	f: 1e-15
};
const UNIT =
	/(?:([TGMkmu\u00b5\u03bcnpf])?(\u03a9|\u2126|\\Omega|Hz|F|H|V|A|s)(?![A-Za-z0-9])|(%|°))/gu;
/** `4700`, `.5`, `1e3` or `−2.5`. A `±` may stand in front, as in `±12 V`. */
const NUMBER = /^(?:±\s*)?([+\-−]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)$/;
/** A word made only of what a number or a sum is made of, such as `1`, `/`, `1e-` or `(2+3)`. */
const FIGURES = /^[\p{Nd}\p{No}.,+\-−–±×·*/÷⁄√^()][\p{Nd}\p{No}.,+\-−–±×·*/÷⁄√^()eExX]*$/u;
/** The rest of a number whose exponent or factor stands apart, such as `e3` or `x10^3`. */
const REST = /^[eExX][\d.,+\-−–×·*/^()]*$/;

interface Word {
	readonly text: string;
	readonly from: number;
}
const wordsOf = (text: string): Word[] =>
	[...text.matchAll(/\S+/g)].map((found) => ({ text: found[0], from: found.index }));
const isFigures = (words: readonly Word[], at: number): boolean => {
	const word = words[at]?.text ?? '';
	return FIGURES.test(word) || (REST.test(word) && at > 0 && isFigures(words, at - 1));
};
/** Where the figures begin that end with the last of these words. They are read whole or not at all. */
function beginOf(words: readonly Word[]): number {
	let at = words.length - 1;
	while (at > 0 && isFigures(words, at - 1)) at -= 1;
	return words[at]!.from;
}

interface Written {
	/** The figures as written, with every sign and operator that belongs to them. */
	readonly figures: string;
	readonly from: number;
	readonly to: number;
	readonly unit: string;
	/** Undefined when the figures are not one number. */
	readonly value?: number;
}
/** Everything in a text that puts figures before a unit. */
function written(text: string): Written[] {
	return [...text.matchAll(UNIT)].flatMap((found): Written[] => {
		const words = wordsOf(text.slice(0, found.index));
		const last = words.at(-1);
		if (!last) return [];
		/* A name, a bracket or a separator can touch the number: `R=10 kΩ`, `(5 V)`. */
		const lead = /^(?:.*(?:[=~≈<>"[{|;]|(?<!^[\d.]+)[:'’]|(?<!\d),))?\(*/u.exec(last.text)![0];
		const own = last.text.slice(lead.length);
		const apart = /^[TGMKkmu\u00b5\u03bcnpf]$/.test(own) && isFigures(words, words.length - 2);
		if (
			!apart &&
			!/^[\p{Nd}\p{No}.+\-−–±×·*/÷⁄√^()]/u.test(own) &&
			!isFigures(words, words.length - 1)
		)
			return [];
		const from =
			lead && !/^\(*$/.test(lead)
				? last.from + lead.length
				: Math.max(
						beginOf([...words.slice(0, -1), { text: own, from: last.from + lead.length }]),
						0
					);
		const figures = text.slice(from, found.index).trimEnd();
		if (!/[\p{Nd}\p{No}]/u.test(figures)) return [];
		const to = found.index + found[0].length;
		const unit = found[3] ?? (/^(?:\\Omega|\u2126)$/.test(found[2]!) ? 'Ω' : found[2]!);
		const number = NUMBER.exec(figures)?.[1];
		const value = Number(number?.replace('−', '-') ?? NaN) * PREFIX[found[1] ?? '']!;
		const more = restOf(text.slice(to));
		if (!Number.isFinite(value) || more) return [{ figures, from, to: to + more.length, unit }];
		return [{ figures, from: from + figures.length - number!.length, to, unit, value }];
	});
}

/** `+ 2 kΩ`, `-5`, `/2`, `∥ R2`, `plus 2 kΩ`: whatever makes a value one part of a larger sum. */
const JOINED =
	/^\s*(?:[+*/×·÷⁄^∥&±]|\|+|(?:plus|minus|times|over|parallel)\b|(?:and|or|to)\b(?=\s*[\d.(+\-−])|[-−–](?=\s*[\p{Nd}\p{No}.(√+\-−]|\S|\s+\p{L}+\d))\s*\S*/iu;
/** The part of a sum that follows a value. A tolerance such as `± 5 %` is not one. */
function restOf(text: string): string {
	if (/^\s*±\s*[\d.]+\s*%/.test(text)) return '';
	const start = JOINED.exec(text)?.[0];
	if (!start) return '';
	/* The unit of the second value belongs to the text that is named. */
	const unit =
		/^\s*(?:[TGMkmu\u00b5\u03bcnpf]?(?:Ω|\u2126|\\Omega|Hz|[FHVAs])(?![A-Za-z0-9])|[%°])/u;
	return start + (/\d$/.test(start) ? (unit.exec(text.slice(start.length))?.[0] ?? '') : '');
}

/** Every number with a unit in a label, in the order written. */
export function quantities(text: string): Quantity[] {
	const all = written(text);
	return all.flatMap(({ value, unit, from, to }) =>
		/* The second half of a sum is no value of its own. */
		value === undefined ||
		all.some((item) => item.value === undefined && from < item.to && item.from <= from)
			? []
			: [{ value, unit, from, to }]
	);
}

/** A word that says what a second value of the same unit is for, as in `1 V on 2 V`. */
const ROLE = /(?:^|[\s,])(?:on|at|after|for|rise)\s*$/i;
/**
 * The first text in a part's label that leaves its value open: two values of one unit, or a number
 * that is stuck to a name, as in `R2+5 kΩ`.
 */
export function unclear(label: string): string | undefined {
	const bad = unread(label);
	if (bad) return bad;
	const all = quantities(label);
	for (const [index, item] of all.entries()) {
		const twin = all.slice(0, index).findLast((other) => other.unit === item.unit);
		if (twin && !ROLE.test(label.slice(0, item.from))) return label.slice(twin.from, item.to);
	}
	for (const found of label.matchAll(UNIT)) {
		const at = found.index;
		const to = at + found[0].length;
		if (all.some((item) => item.from < to && at < item.to)) continue;
		const word = /\S*\d\s*$/.exec(label.slice(0, at))?.[0];
		/* `U1 A` names one half of a chip. */
		if (word && (/[+\-−*/×]/.test(word) || !/\s$/.test(word) || !/^[AHFs]$/.test(found[0])))
			return label.slice(at - word.length, to);
	}
	return undefined;
}

/** The first thing in a text that looks like a value and cannot be read as one. */
export function unread(text: string): string | undefined {
	const found = written(text).find((item) => item.value === undefined);
	return found && text.slice(found.from, found.to);
}

/** The only number in a text without units, such as a gain. */
export function plainNumber(text: string): number | undefined {
	const words = wordsOf(text.replace(/[=:]/g, ' '));
	const ends = words.flatMap((word, at) =>
		isFigures(words, at) && !isFigures(words, at + 1) ? [at] : []
	);
	if (ends.length !== 1) return undefined;
	const last = words[ends[0]!]!;
	const figures = text.slice(beginOf(words.slice(0, ends[0]! + 1)), last.from + last.text.length);
	const value = Number(NUMBER.exec(figures)?.[1]!.replace('−', '-') ?? NaN);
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
	if (size < 1e-16) return '0 ' + unit;
	const steps = [
		[1e6, 'M'],
		[1e3, 'k'],
		[1, ''],
		[1e-3, 'm'],
		[1e-6, 'µ'],
		[1e-9, 'n'],
		[1e-12, 'p'],
		[1e-15, 'f']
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
	const rows = source.split(/\r?\n/);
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
	for (const row of source.split(/\r?\n/)) {
		const found = DECLARATION.exec(row);
		if (found?.[1] === part) return found[2] ?? '';
	}
	return undefined;
}

/** Rewrite one part's line and leave every other character alone. */
function editPart(source: string, part: string, edit: (row: string) => string): string {
	const eol = source.includes('\r\n') ? '\r\n' : '\n';
	return source
		.split(/\r?\n/)
		.map((row) => (DECLARATION.exec(row)?.[1] === part ? edit(row) : row))
		.join(eol);
}

/** Write a new value over the first number with that unit in a part's label. */
export function setQuantity(source: string, part: string, unit: string, value: number): string {
	return editPart(source, part, (row) => {
		const [head, , label] = DECLARATION.exec(row)!;
		if (label === undefined) return row;
		const close = head.length - 1;
		const open = close - label.length;
		/* A control never moves one half of a value that nobody can read. */
		if (unclear(label)) return row;
		const found = quantities(label).find((item) => item.unit === unit);
		if (!found) return row;
		return row.slice(0, open + found.from) + say(value, unit) + row.slice(open + found.to);
	});
}

/** Replace a `type=` option, or add one when the part uses its default. */
export function setType(source: string, part: string, type: string): string {
	return editPart(source, part, (row) => {
		/* A label can hold brackets and even `type=`, so quoted text is hidden from the search. */
		const bare = row.replace(
			/"(?:[^"\\]|\\.)*"/g,
			(text) => '"' + '_'.repeat(text.length - 2) + '"'
		);
		const list = /\[([^[\]]*)\]\s*$/.exec(bare);
		if (!list) return row.trimEnd() + ' [type=' + type + ']';
		const from = list.index + 1;
		const own = /(?:^|\s)type=("_*"|[\w-]+)/.exec(list[1]!);
		if (own) {
			const end = from + own.index + own[0].length;
			return row.slice(0, end - own[1]!.length) + type + row.slice(end);
		}
		const end = from + list[1]!.length;
		return row.slice(0, end) + (list[1]!.trim() ? ' ' : '') + 'type=' + type + row.slice(end);
	});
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
/**
 * Where an exact text stands in the circuit. Undefined when it is not there, and also when it is
 * there more than once, because then nobody can say which one is meant.
 */
export function placeOf(source: string, find: string): number | undefined {
	/* A comment can quote a line. Only a change to a comment looks at comments. */
	const seen = find.startsWith('//')
		? source
		: source.replace(/^[ \t]*\/\/.*$/gm, (row) => ' '.repeat(row.length));
	const name = /[\w-]/;
	const places: number[] = [];
	for (let at = seen.indexOf(find); find && at >= 0; at = seen.indexOf(find, at + 1)) {
		const end = at + find.length;
		/* `or:Y1` is not a part of `xor:Y1`. */
		if (name.test(find[0]!) && name.test(seen[at - 1] ?? '')) continue;
		if (name.test(find.at(-1)!) && name.test(seen[end] ?? '')) continue;
		places.push(at);
	}
	return places.length === 1 ? places[0] : undefined;
}
/** Apply a step's edits. Undefined when the source does not hold each text exactly once. */
export function applyChanges(source: string, changes: readonly Change[]): string | undefined {
	let next = source;
	for (const { find, put } of changes) {
		const at = placeOf(next, find);
		if (at === undefined) return undefined;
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
	for (const row of before.split(/\r?\n/)) left.set(row, (left.get(row) ?? 0) + 1);
	return after.split(/\r?\n/).flatMap((row, index) => {
		const count = left.get(row) ?? 0;
		if (count) left.set(row, count - 1);
		return count || !row.trim() ? [] : [index];
	});
}
