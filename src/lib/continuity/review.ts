/** What replacing one compiled document with another would change, in the words a reviewer uses. */
import { diffNetlists, namedReferences } from '../diagram-diff.ts';
import type { CompileRequest, DrawingAnalysis } from '../compile-contract.ts';

export type ReviewName =
	| 'Connections'
	| 'Parts'
	| 'Values and labels'
	| 'Part options'
	| 'Positions'
	| 'Wires'
	| 'Voltages and currents'
	| 'Sheet'
	| 'Drawing'
	| 'Exact text';
export interface ReviewRow {
	readonly name: ReviewName;
	readonly changed: boolean;
	readonly details: readonly string[];
}
export interface ReviewSide {
	readonly settings: Omit<CompileRequest, 'mode'>;
	readonly analysis: DrawingAnalysis;
	/** The compiled drawing. Two that differ are never called the same. */
	readonly svg: string;
}

const sheet = ({ settings: s }: ReviewSide) => [
	s.autoBounds ? 'auto' : s.width + ' × ' + s.height,
	s.labels ?? 'both',
	s.standard ?? 'ieee',
	s.title
];

function connectivity({ analysis }: ReviewSide) {
	return analysis.netlist.nets
		.map((net) =>
			net.terminals
				.map((pin) => pin.componentId + '.' + pin.port)
				.sort()
				.join(' + ')
		)
		.sort();
}

/** What the compiler uses when an option is left out, so writing the default is not a change. */
const DEFAULTS: Readonly<Record<string, string>> = {
	orientation: 'right',
	passiveType: 'fixed',
	labelPos: 'auto',
	dashed: 'false',
	relation: 'signal',
	markerStart: 'none',
	markerEnd: 'none',
	side: 'auto',
	style: 'arrow',
	pos: 'mid'
};
/** Names a reader writes in schemd, where the compiler uses another one. */
const NAMES: Readonly<Record<string, string>> = {
	variant: 'type',
	passiveType: 'type',
	diodeType: 'type',
	transistorType: 'type',
	controlType: 'control',
	groundStyle: 'style',
	labelPos: 'label-pos',
	markerStart: 'marker-start',
	markerEnd: 'marker-end'
};
const readable = (value: unknown): string => {
	if (typeof value !== 'object' || value === null) return String(value);
	const { kind, value: color } = value as { kind?: unknown; value?: unknown };
	return typeof kind === 'string' && typeof color === 'string' ? color : JSON.stringify(value);
};

/** Every property that differs, except those another row reports or the line it was written on. */
function properties(
	[before, after]: readonly [object, object],
	sides: readonly [ReviewSide, ReviewSide],
	reported: readonly string[]
): string[] {
	const [had, has] = [before, after] as Record<string, unknown>[];
	/* A part with no setting of its own takes the sheet's. */
	const unset = (key: string, { settings }: ReviewSide) =>
		key === 'labels'
			? (settings.labels ?? 'both')
			: key === 'standard'
				? (settings.standard ?? 'ieee')
				: (DEFAULTS[key] ?? '(none)');
	return [...new Set([...Object.keys(had!), ...Object.keys(has!)])].flatMap((key) => {
		if (key === 'line' || reported.includes(key)) return [];
		/* Neither says anything of its own, so a new sheet setting is reported once, under Sheet. */
		if (had![key] === undefined && has![key] === undefined) return [];
		const [old, next] = [had![key], has![key]].map((value, side) =>
			value === undefined || value === '' ? unset(key, sides[side]!) : readable(value)
		);
		return old === next ? [] : [(NAMES[key] ?? key) + ': ' + old + ' → ' + next];
	});
}

function options(before: ReviewSide, after: ReviewSide): string[] {
	const had = new Map(before.analysis.components.map((part) => [part.id, part]));
	return after.analysis.components.flatMap((part) => {
		const old = had.get(part.id);
		/* A part of another kind is listed whole under Parts. */
		if (!old || old.kind !== part.kind) return [];
		return properties([old, part], [before, after], ['id', 'kind', 'label', 'x', 'y']).map(
			(change) => part.id + ' ' + change
		);
	});
}

function wires(before: ReviewSide, after: ReviewSide): string[] {
	const named = ({ analysis }: ReviewSide) => {
		const seen = new Map<string, number>();
		return new Map(
			analysis.connections.map((wire) => {
				const ends = [wire.from, wire.to]
					.map((pin) => pin.componentId + '.' + pin.port)
					.join(' -> ');
				/* The same two pins may be joined twice. */
				const count = (seen.get(ends) ?? 0) + 1;
				seen.set(ends, count);
				return [count > 1 ? ends + ' (' + count + ')' : ends, wire] as const;
			})
		);
	};
	const [had, has] = [named(before), named(after)];
	return [
		...[...had.keys()].filter((name) => !has.has(name)).map((name) => '− ' + name),
		...[...has.keys()].filter((name) => !had.has(name)).map((name) => '+ ' + name),
		...[...has].flatMap(([name, wire]) => {
			const old = had.get(name);
			/* `netId` is a number the compiler gives an unnamed net, or the name `net` already holds. */
			return old
				? properties([old, wire], [before, after], ['from', 'to', 'netId']).map(
						(change) => name + ' ' + change
					)
				: [];
		})
	];
}

function references(before: ReviewSide, after: ReviewSide): string[] {
	const [had, has] = [before, after].map(({ analysis }) => namedReferences(analysis.references));
	return [
		...[...had!.keys()].filter((name) => !has!.has(name)).map((name) => '− ' + name),
		...[...has!].flatMap(([name, mark]) => {
			const old = had!.get(name);
			if (!old) return ['+ ' + name];
			/* `connectionIndex` counts the wires above it, which another row reports. */
			return properties(
				[old, mark],
				[before, after],
				['quantity', 'from', 'to', 'connectionIndex']
			).map((change) => name + ' ' + change);
		})
	];
}

/**
 * The drawing without what comes from the text alone: line numbers, a default that was written out,
 * and ids made from its hash.
 */
function drawn(svg: string): string {
	const prefix = /<title id="([^"]+)-title"/.exec(svg)?.[1];
	const plain = svg.replace(/ data-(?:source-line="\d+"|orientation="right")/g, '');
	return prefix ? plain.replaceAll(prefix, 'drawing') : plain;
}

export function reviewDocuments(before: ReviewSide, after: ReviewSide): ReviewRow[] {
	const { changes } = diffNetlists(before.analysis.netlist, after.analysis.netlist);
	const pick = (...kinds: string[]) =>
		changes
			.filter((change) => kinds.includes(change.kind))
			.map((change) => [change.summary, ...change.details].join(': '));
	const [had, has] = [connectivity(before), connectivity(after)];
	const lost = had.filter((net) => !has.includes(net));
	const gained = has.filter((net) => !had.includes(net));
	const rows: [ReviewName, string[]][] = [
		['Connections', [...lost.map((net) => '− ' + net), ...gained.map((net) => '+ ' + net)]],
		['Parts', pick('component-added', 'component-removed', 'component-retyped')],
		['Values and labels', pick('component-relabelled')],
		['Part options', options(before, after)],
		['Positions', pick('component-moved')],
		['Wires', wires(before, after)],
		['Voltages and currents', references(before, after)],
		[
			'Sheet',
			sheet(before).flatMap((value, index) => {
				const next = sheet(after)[index]!;
				return value === next ? [] : [value + ' → ' + next];
			})
		]
	];
	const listed = rows.map(([name, details]) => ({ name, changed: details.length > 0, details }));
	return [
		...listed,
		{
			/* Nothing above explains it, so say that much and do not call the two the same. */
			name: 'Drawing',
			changed: !listed.some((row) => row.changed) && drawn(before.svg) !== drawn(after.svg),
			details: []
		},
		{
			name: 'Exact text',
			changed: before.settings.source !== after.settings.source,
			details: []
		}
	];
}
