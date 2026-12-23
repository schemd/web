/** What replacing one compiled document with another would change, in the words a reviewer uses. */
import { diffNetlists } from '../diagram-diff.ts';
import type { CompileRequest, DrawingAnalysis } from '../compile-contract.ts';

export type ReviewName =
	'Connections' | 'Parts' | 'Values and labels' | 'Positions' | 'Sheet' | 'Exact text';
export interface ReviewRow {
	readonly name: ReviewName;
	readonly changed: boolean;
	readonly details: readonly string[];
}
export interface ReviewSide {
	readonly settings: Omit<CompileRequest, 'mode'>;
	readonly analysis: DrawingAnalysis;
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
		['Positions', pick('component-moved')],
		[
			'Sheet',
			sheet(before).flatMap((value, index) => {
				const next = sheet(after)[index]!;
				return value === next ? [] : [value + ' → ' + next];
			})
		]
	];
	return [
		...rows.map(([name, details]) => ({ name, changed: details.length > 0, details })),
		{
			name: 'Exact text',
			changed: before.settings.source !== after.settings.source,
			details: []
		}
	];
}
