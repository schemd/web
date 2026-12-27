import * as core from '@schemd/core';
import { diagnoseSchematicStructured, checkLabelOverlaps } from '@schemd/core/diagnostics';
import {
	patchSchematicSource,
	type SchematicSourceEdit,
	formatSchematicDocument,
	materializePlacements
} from '@schemd/core/format';
import { boundsDiagnostic, sourceRepairs, type Repair } from './playground-actions';
import type { CompileRequest } from './compile-contract';
import { HOST_COMPILER_LIMITS } from './compile-contract';

export function analyzeDrawing(compiled: core.SchematicCompilation, options: core.SchematicFence) {
	const { netlist, diagnostics } = core.inspectSchematic(compiled.document);
	const parts = new Map(compiled.document.components.map((part) => [part.id, part]));
	const pins = netlist.nodes.flatMap((node) =>
		node.ports.map((port) => ({
			id: node.id + '.' + port,
			...core.resolvePortPoint(parts.get(node.id)!, port)
		}))
	);
	return {
		netlist,
		diagnostics,
		pins,
		/** Every property of each part, wire and reference, so a review cannot miss one. */
		components: compiled.document.components,
		connections: compiled.document.connections,
		references: compiled.document.annotations ?? [],
		orientations: Object.fromEntries(
			compiled.document.components.map((p) => [
				p.id,
				'orientation' in p ? (p.orientation ?? 'right') : 'right'
			])
		),
		labelOverlaps: checkLabelOverlaps(compiled.document, options)
	};
}

export function explainFailure(request: CompileRequest, options: core.SchematicFence) {
	const lines = request.source.split('\n');
	// A bare declaration without a trailing colour never reaches core's
	// tail parser. Reclassify only when adding a colour makes that line valid.
	const issues = diagnoseSchematicStructured(request.source, options)
		.map(boundsDiagnostic)
		.map((issue, index) => {
			if (index >= 64 || !issue.line || issue.message !== 'Unrecognized schematic declaration.')
				return issue;
			const line = lines[issue.line - 1] ?? '';
			if (!/^\s*[\w-]+:[\w-]+/.test(line)) return issue;
			const missing = {
				...issue,
				subcode: 'missing-color' as const,
				message: 'A declaration color is required.'
			};
			const suggestion = sourceRepairs(line, { ...missing, line: 1 })[0]?.patch.source;
			if (!suggestion) return issue;
			try {
				core.parseSchematic(suggestion, { ...options, bounds: 'auto' });
				return missing;
			} catch {
				return issue;
			}
		});
	const repairs: Repair[] = issues
		.slice(0, 8)
		.flatMap((issue) => sourceRepairs(request.source, issue))
		.slice(0, 24);
	// Combine unambiguous edits only. A conflicting repeated value or a terminal
	// substitution needs the author to choose which meaning to keep.
	let corrected = request.source,
		count = 0;
	for (const issue of issues.slice(0, 64)) {
		if (issue.subcode !== 'missing-color' && issue.subcode !== 'duplicate-option') continue;
		if (issue.subcode === 'duplicate-option') {
			const line = corrected.split('\n')[(issue.line ?? 0) - 1] ?? '';
			const tokens = /\[([^\]]*)\]\s*$/.exec(line)?.[1]?.match(/(?:[^\s"]|"[^"]*")+/g) ?? [];
			const repeated = tokens.filter((token) => token.split('=')[0] === issue.data.option);
			if (repeated.length < 2 || new Set(repeated).size !== 1) continue;
		}
		const edit = sourceRepairs(corrected, issue)[0]?.patch.source;
		if (edit && edit !== corrected) {
			corrected = edit;
			count++;
		}
	}
	if (count > 1) {
		try {
			core.compileSchematic(corrected, { ...options, render: false });
			repairs.unshift({ label: 'Apply ' + count + ' safe fixes', patch: { source: corrected } });
		} catch {
			/* Other errors still need individual decisions. */
		}
	}
	let ghost: string | undefined;
	if (
		!request.autoBounds &&
		issues.length &&
		issues.every(
			(i) => i.subcode === 'component-out-of-bounds' || i.subcode === 'wire-out-of-bounds'
		)
	) {
		try {
			const preview = core.compileSchematic(request.source, {
				...options,
				bounds: 'auto',
				mode: request.mode,
				idPrefix: 'overflow'
			});
			const { x, y, width, height } = preview.sheet;
			const right = Math.max(request.width, Math.ceil(x + width)),
				bottom = Math.max(request.height, Math.ceil(y + height));
			const left = Math.min(0, x),
				top = Math.min(0, y);
			// Keep the intrinsic aspect ratio in sync with the union viewBox.
			const w = right - left + 12,
				h = bottom - top + 12;
			ghost = preview.svg
				.replace(/<svg\b[^>]*>/, (tag) =>
					tag
						.replace(/viewBox="[^"]+"/, `viewBox="${left - 6} ${top - 6} ${w} ${h}"`)
						.replace(/ width="[^"]+"/, ` width="${w}"`)
						.replace(/ height="[^"]+"/, ` height="${h}"`)
				)
				.replace(
					'</svg>',
					'<rect x="0" y="0" width="' +
						request.width +
						'" height="' +
						request.height +
						'" stroke="crimson" stroke-width="3" stroke-dasharray="8 5" fill="none"/></svg>'
				);
			repairs.unshift({ label: 'Fit sheet automatically', patch: { autoBounds: true } });
			if (right <= 4096 && bottom <= 4096) {
				try {
					core.compileSchematic(request.source, {
						...options,
						render: false,
						bounds: { width: right, height: bottom }
					});
					repairs.push({
						label: 'Expand sheet to ' + right + ' × ' + bottom,
						patch: { width: right, height: bottom }
					});
				} catch {
					/* Expansion cannot repair negative coordinates. */
				}
			}
			const componentId = issues[0]?.data.componentId;
			const part = preview.document.components.find((p) => p.id === componentId);
			const line = preview.sourceMap.nodes.find((n) => n.id === part?.id)?.line;
			if (part && line) {
				const rect = core.componentRectangle(part);
				const dx = Math.max(0, -rect.minX) - Math.max(0, rect.maxX - request.width);
				const dy = Math.max(0, -rect.minY) - Math.max(0, rect.maxY - request.height);
				const lines = request.source.split('\n');
				const px = Math.round(part.x + dx),
					py = Math.round(part.y + dy);
				lines[line - 1] = lines[line - 1]!.replace(
					/\bat\s*\(-?[\d.]+,\s*-?[\d.]+\)(?=[^"]*(?:"[^"]*"[^"]*)*$)/,
					'at (' + px + ', ' + py + ')'
				);
				const source = lines.join('\n');
				if (source !== request.source) {
					core.compileSchematic(source, { ...options, render: false });
					repairs.push({
						label: 'Move ' + part.id + ' to (' + px + ', ' + py + ')',
						patch: { source }
					});
				}
			}
		} catch {
			/* Only offer candidates proved by a successful compilation. */
		}
	}
	return { issues, repairs, ghost };
}

export function formatDrawing(
	request: CompileRequest,
	options: core.SchematicFence,
	action: 'canonical' | 'materialize' | 'patch',
	edit?: SchematicSourceEdit
) {
	if (action === 'patch' && !edit) throw new Error('Missing edit.');
	const compiled = core.compileSchematic(request.source, { ...options, render: false });
	const source =
		action === 'patch' && edit
			? patchSchematicSource(request.source, [edit])
			: action === 'canonical'
				? formatSchematicDocument(compiled.document)
				: materializePlacements(request.source, compiled.placements, { includeRelative: true });
	core.compileSchematic(source, { ...options, limits: HOST_COMPILER_LIMITS, render: false });
	return { ok: true as const, source, changed: source !== request.source };
}
