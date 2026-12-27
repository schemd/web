/**
 * Native browser-worker boundary for the local compiler.
 *
 * The playground can legally produce a 2 MiB SVG. Even a linear compiler
 * blocks interaction when that work runs on the document's main thread, and a
 * stale-generation check cannot interrupt synchronous JavaScript. This module
 * keeps parsing, routing, netlist inspection, and SVG serialization off the UI
 * thread without adding an editor or worker dependency.
 */
import type { SchematicAnnotation, SchematicDiagnostic, SchematicNetlist } from '@schemd/core';
import {
	HOST_COMPILER_LIMITS,
	MALFORMED_COMPILE_REQUEST,
	normalizeCompileRequest,
	type CompileFailure,
	type CompileOutcome,
	type FormatResult,
	type CompileRequest
} from '#lib/compile-contract.ts';
import type { JsonRead, JsonWrite } from '#lib/json-studio.ts';
import { plotterEvidence } from '#lib/plotter-evidence.ts';

interface WorkerRequest {
	readonly reference?: boolean;
	readonly id: number;
	readonly kind:
		| 'compile'
		| 'inspect'
		| 'canonical'
		| 'materialize'
		| 'patch'
		| 'export-csp'
		| 'to-json'
		| 'from-json';
	/** The edited JSON document, for `from-json`. */
	readonly document?: unknown;
	readonly edit?: import('@schemd/core/format').SchematicSourceEdit;
	readonly palette?: 'light' | 'dark';
	readonly description?: string;
	readonly request: CompileRequest;
}

type InspectionOutcome =
	| {
			readonly ok: true;
			readonly svg: string;
			readonly netlist: SchematicNetlist;
			readonly diagnostics: readonly SchematicDiagnostic[];
			readonly references: readonly SchematicAnnotation[];
	  }
	| CompileFailure;

interface WorkerResponse {
	readonly id: number;
	readonly result:
		| CompileOutcome
		| InspectionOutcome
		| FormatResult
		| { readonly ok: true; readonly svg: string }
		| JsonRead
		| JsonWrite
		| undefined;
}

const corePromise = import('@schemd/core').catch(() => undefined);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

async function execute(message: WorkerRequest): Promise<WorkerResponse> {
	const core = await corePromise;
	if (!core) return { id: message.id, result: undefined };
	if (message.kind === 'to-json' || message.kind === 'from-json') {
		const { readJson, writeJson } = await import('#lib/continuity/json.ts');
		return {
			id: message.id,
			result:
				message.kind === 'to-json'
					? readJson(message.request)
					: writeJson(message.document, message.request)
		};
	}
	const normalized = normalizeCompileRequest(message.request);
	if (!normalized) return { id: message.id, result: MALFORMED_COMPILE_REQUEST };

	/* Pass structured options directly. Synthesizing a Markdown fence would
	 * create a second parser boundary where a title containing a newline could
	 * alter syntax instead of remaining inert data. */
	const options = {
		bounds: normalized.autoBounds
			? ('auto' as const)
			: { width: normalized.width, height: normalized.height },
		...(normalized.labels ? { labels: normalized.labels } : {}),
		...(normalized.standard ? { standard: normalized.standard } : {}),
		title: normalized.title,
		limits: HOST_COMPILER_LIMITS
	};

	try {
		if (message.kind === 'export-csp') {
			const compiled = core.compileSchematic(normalized.source, {
				...options,
				mode: 'default',
				standalone: true,
				palette: message.palette === 'dark' ? 'dark' : 'light',
				...(message.description ? { description: message.description } : {})
			});
			return { id: message.id, result: { ok: true, svg: compiled.svg } };
		}
		if (message.kind === 'inspect') {
			const document = core.parseSchematic(normalized.source, options);
			const svg = core.renderSchematic(document, {
				...options,
				mode: normalized.mode,
				idPrefix: 'review'
			});
			const { netlist, diagnostics } = core.inspectSchematic(document);
			return {
				id: message.id,
				result: { ok: true, svg, netlist, diagnostics, references: document.annotations ?? [] }
			};
		}

		const { analyzeDrawing, formatDrawing } = await import('./playground-analysis');
		if (message.kind === 'patch' || message.kind === 'canonical' || message.kind === 'materialize')
			return {
				id: message.id,
				result: formatDrawing(normalized, options, message.kind, message.edit)
			};
		const startedAt = performance.now();
		const compiled = core.compileSchematic(normalized.source, {
			...options,
			mode: normalized.mode,
			idPrefix: 'play'
		});
		/* Timed before the evidence pass, which reads geometry back for the
		   plates and is not part of what a reader's compile costs. */
		const ms = Math.round((performance.now() - startedAt) * 100) / 100;
		const analysis = analyzeDrawing(compiled, options);
		return {
			id: message.id,
			result: {
				ok: true,
				analysis,
				...(message.reference
					? {
							reference: {
								json: JSON.stringify(compiled.document),
								snapshot: (await import('@schemd/core/snapshot')).snapshotSchematic(
									compiled.document,
									options
								)
							}
						}
					: {}),
				svg: compiled.svg,
				metrics: { ...compiled.metrics },
				sheet: { ...compiled.sheet },
				sourceMap: compiled.sourceMap,
				placements: compiled.placements,
				ports: Object.fromEntries(analysis.netlist.nodes.map((node) => [node.id, node.ports])),
				evidence: plotterEvidence(core, compiled, options),
				ms
			}
		};
	} catch (failure) {
		if (failure instanceof core.SchematicSyntaxError) {
			return {
				id: message.id,
				result: {
					ok: false,
					message: failure.message,
					line: failure.line,
					analysis: (await import('./playground-analysis')).explainFailure(normalized, options)
				}
			};
		}
		return {
			id: message.id,
			result: {
				ok: false,
				message:
					message.kind === 'inspect'
						? 'Inspection failed unexpectedly.'
						: 'Compilation failed unexpectedly.',
				line: undefined
			}
		};
	}
}

globalThis.onmessage = (event: MessageEvent<unknown>): void => {
	const value = event.data;
	if (
		!isRecord(value) ||
		typeof value['id'] !== 'number' ||
		(value['kind'] !== 'compile' &&
			value['kind'] !== 'inspect' &&
			value['kind'] !== 'patch' &&
			value['kind'] !== 'canonical' &&
			value['kind'] !== 'materialize' &&
			value['kind'] !== 'export-csp' &&
			value['kind'] !== 'to-json' &&
			value['kind'] !== 'from-json') ||
		!isRecord(value['request'])
	) {
		return;
	}
	const message: WorkerRequest = {
		id: value['id'],
		kind: value['kind'],
		reference: value['reference'] === true,
		document: value['document'],
		edit: value.edit as WorkerRequest['edit'],
		palette:
			value['palette'] === 'dark' ? 'dark' : value['palette'] === 'light' ? 'light' : undefined,
		description: typeof value['description'] === 'string' ? value['description'] : undefined,
		request: value['request'] as unknown as CompileRequest
	};
	void execute(message)
		.then((response) => globalThis.postMessage(response))
		.catch(() => globalThis.postMessage({ id: message.id, result: undefined }));
};
