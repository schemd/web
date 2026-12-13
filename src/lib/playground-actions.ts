import type { ClassifiedSchematicDiagnostic } from '@schemd/core/diagnostics';
import type { CompileRequest } from './compile-contract';

export interface Repair {
	label: string;
	patch: Partial<Pick<CompileRequest, 'source' | 'autoBounds' | 'width' | 'height'>>;
}

/** Edit only the diagnosed declaration. Quoted labels and option values are opaque. */
export function sourceRepairs(source: string, issue: ClassifiedSchematicDiagnostic): Repair[] {
	const lines = source.split('\n');
	const index = (issue.line ?? 0) - 1;
	const original = lines[index];
	if (original === undefined) return [];
	const { data, subcode } = issue;
	const actions: Repair[] = [];
	function propose(label: string, line: string, at = index) {
		if (line === lines[at]) return;
		const next = lines.slice();
		next[at] = line;
		actions.push({ label, patch: { source: next.join('\n') } });
	}
	const tokens = original.split(/("(?:[^"\\]|\\.)*")/);
	function changeUnquoted(from: string, to: string) {
		return tokens
			.map((part, i) =>
				i % 2 ? part : part.replace(/[-\w+.]+/g, (token) => (token === from ? to : token))
			)
			.join('');
	}
	if (subcode === 'invalid-port' || subcode === 'placement-invalid-port') {
		const endpoint = data.componentId + '.' + data.port;
		if (Array.isArray(data.validPorts))
			for (const port of [...data.validPorts]
				.sort(
					(a, b) =>
						Number(b.startsWith(String(data.port))) - Number(a.startsWith(String(data.port)))
				)
				.slice(0, 12)) {
				const next = data.componentId + '.' + port;
				propose('Use ' + next, changeUnquoted(endpoint, next));
			}
	} else if (subcode === 'missing-color') {
		const kind = original.trimStart().split(':')[0];
		const color = kind === 'resistor' ? '#amber' : kind === 'diode' ? '#rose' : '#slate';
		const end = /(?:\s*\[[^\]]*\])?\s*$/.exec(original)!.index;
		propose('Add ' + color, original.slice(0, end) + ' ' + color + original.slice(end));
	} else if (subcode === 'duplicate-id') {
		const id = String(data.componentId);
		const ids = new Set(lines.map((line) => /^\s*[\w-]+:([\w-]+)/.exec(line)?.[1]));
		const stem = id.replace(/\d+$/, '') || id;
		let n = 1;
		while (ids.has(stem + n)) n++;
		propose(
			'Rename declaration to ' + stem + n,
			original.replace(/^(\s*[\w-]+:)[\w-]+/, '$1' + stem + n)
		);
	} else if (subcode === 'unknown-kind' && Array.isArray(data.validKinds)) {
		const kind = String(data.kind).toLowerCase();
		// Bound edit distance work for arbitrary input.
		if (kind.length > 64) return [];
		function cost(candidate: string) {
			let row = Array.from({ length: kind.length + 1 }, (_, i) => i);
			for (const ch of candidate) {
				const next = [row[0]! + 1];
				for (let i = 0; i < kind.length; i++)
					next.push(Math.min(next[i]! + 1, row[i + 1]! + 1, row[i]! + Number(ch !== kind[i])));
				row = next;
			}
			return row[kind.length]!;
		}
		for (const candidate of data.validKinds
			.map((k) => ({ k, score: cost(k) }))
			.filter((r) => r.score <= Math.max(2, kind.length / 3))
			.sort((a, b) => a.score - b.score)
			.slice(0, 4)
			.map((r) => r.k)) {
			propose('Use ' + candidate, original.replace(/^(\s*)[\w-]+:/, '$1' + candidate + ':'));
		}
	} else if (subcode === 'wire-route-intersects') {
		const options = /\[([^\]]*)\]\s*$/.exec(original);
		if (!options) propose('Route orthogonally', original.trimEnd() + ' [ortho]');
		else {
			const changed = options[1]!.replace(/^(line|bezier)\b/, 'ortho');
			propose(
				'Route orthogonally',
				original.slice(0, options.index) +
					'[' +
					(changed === options[1] ? 'ortho ' + changed : changed) +
					']'
			);
		}
	} else if (subcode === 'bus-width-required' || subcode === 'bus-width-mismatch') {
		// Only supply a width when both declarations agree. A default of one
		// would guarantee another error on every multi-bit bus.
		const ids = /^\s*([\w-]+)\.\S+\s*->\s*([\w-]+)\./.exec(original);
		if (ids) {
			const widths = ids.slice(1).map((id) => {
				const line = lines.find((l) => /^\s*[\w-]+:([\w-]+)/.exec(l)?.[1] === id);
				return Number(/\bwidth=(\d+)\b/.exec(line?.replace(/"[^"]*"/g, '') ?? '')?.[1]);
			});
			const width =
				subcode === 'bus-width-mismatch' && data.sourceWidth === data.targetWidth
					? Number(data.sourceWidth)
					: widths[0] === widths[1]
						? widths[0]
						: undefined;
			if (width && width > 0) {
				const option = 'width=' + width;
				const next =
					subcode === 'bus-width-mismatch'
						? original.replace(/\bwidth=\d+(?=[^"]*(?:"[^"]*"[^"]*)*$)/, option)
						: /\]\s*$/.test(original)
							? original.replace(/\](\s*)$/, ' ' + option + ']$1')
							: original.trimEnd() + ' [ortho ' + option + ']';
				propose('Set bus width to ' + width, next);
			}
		}
	} else if (subcode === 'duplicate-option') {
		const options = /\[([^\]]*)\]\s*$/.exec(original);
		if (options) {
			const parts = options[1]!.match(/(?:[^\s"]|"[^"]*")+/g) ?? [];
			const last = parts.findLastIndex((part) => part.split('=')[0] === data.option);
			if (last >= 0) {
				parts.splice(last, 1);
				propose(
					'Remove repeated ' + data.option,
					original.slice(0, options.index) + '[' + parts.join(' ') + ']'
				);
			}
		}
	} else if (subcode === 'placement-negative-gap' && typeof data.gap === 'number') {
		const flip: Record<string, string> = {
			'right-of': 'left-of',
			'left-of': 'right-of',
			above: 'below',
			below: 'above'
		};
		const positive = Math.abs(data.gap);
		const replaced = original.replace(
			/\b(right-of|left-of|above|below)(\s+[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z][A-Za-z0-9_+-]*)?\s+by\s+)-(\d+(?:\.\d+)?)(?=[^"]*(?:"[^"]*"[^"]*)*$)/,
			(_, dir: string, mid: string, amount: string) => `${flip[dir] ?? dir}${mid}${amount}`
		);
		propose(`Flip direction with by ${positive}`, replaced);
	} else if (subcode === 'overlap' && typeof data.target === 'number') {
		const at = lines.findIndex((line) => /^\s*[\w-]+:([\w-]+)/.exec(line)?.[1] === data.moveId);
		const line = lines[at];
		if (line)
			propose(
				'Move ' + data.moveId + ' to ' + data.axis + ' = ' + data.target,
				line.replace(
					/(\bat\s*\(\s*)(-?[\d.]+)(\s*,\s*)(-?[\d.]+)(\s*\))(?=[^"]*(?:"[^"]*"[^"]*)*$)/,
					(_, start, x, sep, y, end) =>
						start +
						(data.axis === 'x' ? data.target : x) +
						sep +
						(data.axis === 'y' ? data.target : y) +
						end
				),
				at
			);
	}
	return actions;
}

// Core 1.6.1 reports the two fixed-sheet messages under the generic subcode.
// Keep installed releases useful while the upstream classifier change rolls out.
export function boundsDiagnostic(
	issue: ClassifiedSchematicDiagnostic
): ClassifiedSchematicDiagnostic {
	if (issue.subcode !== 'other') return issue;
	const m =
		/^(?:Line \d+: )?(\S+) (?:is outside|geometry exceeds) the declared (\d+)x(\d+) bounds:/.exec(
			issue.message
		);
	return m
		? {
				...issue,
				subcode: 'component-out-of-bounds',
				data: { componentId: m[1]!, width: Number(m[2]), height: Number(m[3]) }
			}
		: issue;
}
