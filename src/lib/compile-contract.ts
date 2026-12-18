/**
 * The one definition of a compile request.
 *
 * A diagram can be compiled in the browser (`compile-client.ts`) or on the
 * server (`/api/compile`), and a shared link must produce the same bytes either
 * way. That guarantee used to rest on a comment asking the next reader to keep
 * two copies of the same interfaces and the same validation "field for field" —
 * and the copies had already drifted in style, one using named ceilings and the
 * other bare literals in the middle of a condition.
 *
 * Both callers now normalize through `normalizeCompileRequest`, so the promise
 * is structural rather than clerical.
 *
 * Nothing here imports `@schemd/core` at runtime. The compiler is a lazily
 * loaded chunk that the build budget asserts stays dynamic, and a value import
 * in a module the playground loads eagerly would pull it into the entry. The
 * output modes are therefore declared locally and checked against the
 * compiler's own union at type level, which costs nothing at runtime and still
 * fails the build if upstream adds a mode.
 */
import type {
	SchematicCompilation,
	SchematicLabelMode,
	SchemdOutputMode,
	SchematicLimitOptions,
	SchematicSourceMap,
	SchematicStandard
} from '@schemd/core';
import type { PlotterEvidence } from '#lib/plotter-evidence.ts';

/** Ceilings the compiler enforces, applied before it is ever reached. */
export const COMPILE_LIMITS = {
	maxSourceCharacters: 131_072,
	minDimension: 64,
	maxDimension: 4096,
	maxTitleCharacters: 512,
	/** JSON escaping can nearly double a valid source payload in transport. */
	maxRequestBytes: 280 * 1024
} as const;

/**
 * Host budgets for source the public playground did not write.
 *
 * Core 0.4 intentionally defaults component and connection counts to
 * unlimited. That is appropriate for a trusted CLI and reckless for a public
 * endpoint. These limits still allow diagrams far beyond a readable browser
 * canvas while bounding parser, routing, crossing, and response amplification.
 */
export const HOST_COMPILER_LIMITS = {
	components: 1_024,
	connections: 4_096,
	sourceCharacters: COMPILE_LIMITS.maxSourceCharacters,
	wireCrossings: 4_096,
	svgOutputBytes: 2 * 1024 * 1024
} as const satisfies SchematicLimitOptions;

/** Title used when a request omits one or supplies only quotes and spaces. */
export const DEFAULT_COMPILE_TITLE = 'Playground schematic';

/**
 * Output modes, mirrored from the compiler.
 *
 * `satisfies Record<SchemdOutputMode, true>` fails the build in both
 * directions: a mode the compiler adds is a missing key, and a mode it drops is
 * an excess one. The check is erased at runtime.
 */
const OUTPUT_MODES = {
	default: true,
	'embedded-css': true,
	full: true
} as const satisfies Record<SchemdOutputMode, true>;

export const COMPILE_OUTPUT_MODES = Object.keys(OUTPUT_MODES) as readonly SchemdOutputMode[];

const LABEL_MODES = {
	both: true,
	value: true,
	id: true,
	none: true
} as const satisfies Record<SchematicLabelMode, true>;

export const COMPILE_LABEL_MODES = Object.keys(LABEL_MODES) as readonly SchematicLabelMode[];

const STANDARDS = {
	ieee: true,
	iec: true
} as const satisfies Record<SchematicStandard, true>;

export const COMPILE_STANDARDS = Object.keys(STANDARDS) as readonly SchematicStandard[];

export interface CompileRequest {
	readonly technical?: boolean;
	readonly source: string;
	readonly width: number;
	readonly height: number;
	/** Measure the sheet from the drawing (`bounds="auto"`) instead of using width × height. */
	readonly autoBounds?: boolean;
	/** Default label visibility for non-UML components; omitted defaults to `'both'`. */
	readonly labels?: SchematicLabelMode;
	/** Drafting symbol standard for resistors and logic gates; omitted defaults to `'ieee'`. */
	readonly standard?: SchematicStandard;
	readonly title: string;
	readonly mode: SchemdOutputMode;
}

export type DrawingAnalysis = ReturnType<typeof import('./playground-analysis').analyzeDrawing>;
export type FailureAnalysis = ReturnType<typeof import('./playground-analysis').explainFailure>;
export interface FormatResult {
	ok: true;
	source: string;
	changed: boolean;
}

export interface CompileSuccess {
	readonly analysis?: DrawingAnalysis;
	readonly ok: true;
	readonly svg: string;
	readonly metrics: {
		readonly sourceCharacters: number;
		readonly components: number;
		readonly connections: number;
		readonly svgBytes: number;
	};
	readonly sheet?: {
		readonly x: number;
		readonly y: number;
		readonly width: number;
		readonly height: number;
	};
	readonly sourceMap: SchematicSourceMap;
	/** What each relative or drafted declaration resolved to; empty when all explicit. */
	readonly placements: SchematicCompilation['placements'];
	/** Each part's canonical terminals, by ID, so the editor can offer real ports. */
	readonly ports: Readonly<Record<string, readonly string[]>>;
	/**
	 * The compiler's own record of the sheet, keep-outs, drafting order,
	 * congestion and pins, which the Explode plates draw. The browser worker
	 * fills it; the public endpoint leaves it out to keep its payload stable.
	 */
	readonly evidence?: PlotterEvidence;
	readonly ms: number;
}

export interface CompileFailure {
	readonly analysis?: FailureAnalysis;
	readonly ok: false;
	readonly message: string;
	readonly line: number | undefined;
}

export type CompileOutcome = CompileSuccess | CompileFailure;

/** Message both surfaces return for a request that fails validation. */
export const MALFORMED_COMPILE_REQUEST: CompileFailure = {
	ok: false,
	message: 'Malformed compile request.',
	line: undefined
};

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

/** Whether a value is one of the compiler's output modes. */
export function isCompileOutputMode(value: unknown): value is SchemdOutputMode {
	return typeof value === 'string' && Object.hasOwn(OUTPUT_MODES, value);
}

/** Whether a value is one of the compiler's declarative label visibility modes. */
export function isCompileLabelMode(value: unknown): value is SchematicLabelMode {
	return typeof value === 'string' && Object.hasOwn(LABEL_MODES, value);
}

/** Whether a value is one of the compiler's drafting standards. */
export function isCompileStandard(value: unknown): value is SchematicStandard {
	return typeof value === 'string' && Object.hasOwn(STANDARDS, value);
}

/**
 * Validate and canonicalize an untrusted compile request.
 *
 * Accepts `unknown` so the endpoint can hand it parsed JSON and the browser can
 * hand it a typed object, and both get the identical answer.
 *
 * @returns the canonical request, or `undefined` when it must be rejected.
 */
export function normalizeCompileRequest(body: unknown): CompileRequest | undefined {
	if (!isRecord(body)) return undefined;
	const { source, width, height, autoBounds, labels, standard, title, mode, technical } = body;
	if (technical !== undefined && typeof technical !== 'boolean') return undefined;
	if (typeof source !== 'string' || source.length > COMPILE_LIMITS.maxSourceCharacters) {
		return undefined;
	}
	if (autoBounds !== undefined && typeof autoBounds !== 'boolean') return undefined;
	if (labels !== undefined && !isCompileLabelMode(labels)) return undefined;
	if (standard !== undefined && !isCompileStandard(standard)) return undefined;
	if (typeof width !== 'number' || typeof height !== 'number') return undefined;
	if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
	if (width < COMPILE_LIMITS.minDimension || width > COMPILE_LIMITS.maxDimension) return undefined;
	if (height < COMPILE_LIMITS.minDimension || height > COMPILE_LIMITS.maxDimension) {
		return undefined;
	}
	if (typeof title !== 'string' || title.length > COMPILE_LIMITS.maxTitleCharacters) {
		return undefined;
	}
	if (!isCompileOutputMode(mode)) return undefined;
	return {
		source,
		width: Math.trunc(width),
		...(technical ? { technical } : {}),
		height: Math.trunc(height),
		...(autoBounds ? { autoBounds: true } : {}),
		...(labels !== undefined && labels !== 'both' ? { labels } : {}),
		...(standard !== undefined && standard !== 'ieee' ? { standard } : {}),
		title: title.replace(/"/g, '').trim() || DEFAULT_COMPILE_TITLE,
		mode
	};
}

/** Defensively narrow the compiler-supplied source map from the JSON response. */
export function parseSourceMap(value: unknown): SchematicSourceMap | undefined {
	if (!isRecord(value)) return undefined;
	const rawNodes = Array.isArray(value['nodes']) ? value['nodes'] : [];
	const rawWires = Array.isArray(value['wires']) ? value['wires'] : [];
	return {
		nodes: rawNodes.flatMap((node) =>
			isRecord(node) && typeof node['id'] === 'string' && typeof node['line'] === 'number'
				? [{ id: node['id'], line: node['line'] }]
				: []
		),
		wires: rawWires.flatMap((wire) =>
			isRecord(wire) &&
			typeof wire['source'] === 'string' &&
			typeof wire['target'] === 'string' &&
			typeof wire['line'] === 'number'
				? [{ source: wire['source'], target: wire['target'], line: wire['line'] }]
				: []
		)
	};
}

/** Read the measured sheet and placement evidence from either execution path. */
export function parseDrawingMetrics(record: Record<string, unknown>) {
	const raw = isRecord(record['metrics']) ? record['metrics'] : {};
	const metrics = {
		sourceCharacters: Number(raw['sourceCharacters'] ?? 0),
		components: Number(raw['components'] ?? 0),
		connections: Number(raw['connections'] ?? 0),
		svgBytes: Number(raw['svgBytes'] ?? 0)
	};
	const rawSheet = isRecord(record['sheet']) ? record['sheet'] : undefined;
	const sheet =
		rawSheet && typeof rawSheet['width'] === 'number' && typeof rawSheet['height'] === 'number'
			? {
					x: Number(rawSheet['x'] ?? 0),
					y: Number(rawSheet['y'] ?? 0),
					width: rawSheet['width'],
					height: rawSheet['height']
				}
			: undefined;
	const rawPlacements = Array.isArray(record['placements']) ? record['placements'] : [];
	const placements = rawPlacements.flatMap((entry) =>
		isRecord(entry) &&
		typeof entry['id'] === 'string' &&
		typeof entry['line'] === 'number' &&
		isRecord(entry['resolved']) &&
		typeof entry['resolved']['x'] === 'number' &&
		typeof entry['resolved']['y'] === 'number'
			? [
					{
						id: entry['id'],
						line: entry['line'],
						resolved: { x: entry['resolved']['x'], y: entry['resolved']['y'] }
					}
				]
			: []
	);

	return { metrics, sheet, placements };
}
