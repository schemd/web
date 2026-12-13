/**
 * Design-rule, structured-diagnostic, and label-overlap checking as a service.
 *
 * The conformance page proves the rules on this site's own corpus; this lets
 * any project run the same check on its own diagrams — in CI, in a pre-commit
 * hook, from an editor, or in an agent repair loop — without installing the
 * compiler. Same rules, same sub-codes, same label-overlap geometry as
 * `@schemd/core` 1.6 ships.
 *
 * The endpoint is stateless: it audits and forgets. Nothing is stored and no
 * source leaves this process.
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { HOST_COMPILER_LIMITS } from '#lib/compile-contract.ts';
import {
	clientAddress,
	consumeRateLimit,
	NO_STORE,
	rateLimitHeaders,
	readLimitedJson
} from '#lib/server/request-guard.ts';
import {
	SCHEMATIC_LABEL_MODES,
	SCHEMATIC_RULES,
	SCHEMATIC_STANDARDS,
	type SchematicDiagnostic,
	type SchematicLabelMode,
	type SchematicStandard
} from '@schemd/core';
import { auditSchematic } from '@schemd/core/diagnostics';

/** Mirrors `/api/compile`: JSON escaping can nearly double a valid payload. */
const MAX_REQUEST_BYTES = 280 * 1024;
const MAX_SOURCE_CHARACTERS = 131_072;
const MIN_DIMENSION = 64;
const MAX_DIMENSION = 4096;
const VALID_LABEL_MODES = new Set<string>(SCHEMATIC_LABEL_MODES);
const VALID_STANDARDS = new Set<string>(SCHEMATIC_STANDARDS);

interface VerifyRequest {
	readonly source: string;
	readonly bounds: 'auto' | { readonly width: number; readonly height: number };
	readonly title: string;
	readonly labels?: SchematicLabelMode;
	readonly standard?: SchematicStandard;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function parseRequest(body: unknown): VerifyRequest | undefined {
	if (!isRecord(body)) return undefined;
	const {
		source,
		bounds,
		width = 960,
		height = 540,
		title = 'Verified schematic',
		labels,
		standard
	} = body;
	if (typeof source !== 'string' || source.length === 0) return undefined;
	if (source.length > MAX_SOURCE_CHARACTERS) return undefined;
	if (typeof title !== 'string' || title.length > 512) return undefined;
	if (labels !== undefined && (typeof labels !== 'string' || !VALID_LABEL_MODES.has(labels))) {
		return undefined;
	}
	if (standard !== undefined && (typeof standard !== 'string' || !VALID_STANDARDS.has(standard))) {
		return undefined;
	}

	let resolvedBounds: VerifyRequest['bounds'];
	if (bounds === 'auto') {
		resolvedBounds = 'auto';
	} else if (bounds !== undefined) {
		return undefined;
	} else {
		if (typeof width !== 'number' || typeof height !== 'number') return undefined;
		if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
		if (width < MIN_DIMENSION || width > MAX_DIMENSION) return undefined;
		if (height < MIN_DIMENSION || height > MAX_DIMENSION) return undefined;
		resolvedBounds = { width: Math.trunc(width), height: Math.trunc(height) };
	}

	return {
		source,
		bounds: resolvedBounds,
		title: title.replace(/"/g, '').trim() || 'Verified schematic',
		...(labels === undefined ? {} : { labels: labels as SchematicLabelMode }),
		...(standard === undefined ? {} : { standard: standard as SchematicStandard })
	};
}

/** `ok` answers the only question CI asks: may this build proceed? */
function verdict(diagnostics: readonly SchematicDiagnostic[]) {
	const errors = diagnostics.filter((entry) => entry.severity === 'error').length;
	const warnings = diagnostics.filter((entry) => entry.severity === 'warning').length;
	return {
		ok: errors === 0,
		counts: { errors, warnings, notes: diagnostics.length - errors - warnings }
	};
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const rate = consumeRateLimit('verify', clientAddress(getClientAddress), {
		capacity: 60,
		refillPerSecond: 2
	});
	if (!rate.allowed) {
		return json(
			{ ok: false, error: 'rate-limited', message: 'Verification rate limit exceeded.' },
			{
				status: 429,
				headers: rateLimitHeaders(rate.retryAfterSeconds)
			}
		);
	}

	const body = await readLimitedJson(request, MAX_REQUEST_BYTES);
	if (!body.ok) {
		return json(
			{ ok: false, error: 'malformed', message: body.message },
			{ status: body.status, headers: NO_STORE }
		);
	}
	const parsed = parseRequest(body.value);
	if (!parsed) {
		return json(
			{ ok: false, error: 'malformed', message: 'Malformed verify request.' },
			{ status: 400, headers: NO_STORE }
		);
	}

	try {
		const audit = auditSchematic(parsed.source, {
			bounds: parsed.bounds,
			title: parsed.title,
			...(parsed.labels === undefined ? {} : { labels: parsed.labels }),
			...(parsed.standard === undefined ? {} : { standard: parsed.standard }),
			limits: HOST_COMPILER_LIMITS
		});
		if (!audit.ok) {
			const first = audit.diagnostics[0];
			return json(
				{
					ok: false,
					error: 'compile',
					message: first?.message ?? 'Document could not be compiled.',
					...(first?.line === undefined ? {} : { line: first.line }),
					...(first?.column === undefined ? {} : { column: first.column }),
					...(first?.endColumn === undefined ? {} : { endColumn: first.endColumn }),
					...(first?.subcode === undefined ? {} : { subcode: first.subcode }),
					counts: { errors: Math.max(1, audit.diagnostics.length), warnings: 0, notes: 0 },
					diagnostics: [],
					structuredDiagnostics: audit.diagnostics
				},
				{ status: 422, headers: NO_STORE }
			);
		}
		return json(
			{
				...verdict(audit.rules),
				diagnostics: audit.rules,
				labelOverlaps: audit.labelOverlaps,
				sheet: audit.sheet,
				netlist: {
					components: audit.netlist.nodes.length,
					nets: audit.netlist.nets.length,
					connections: audit.netlist.edges.length
				},
				rules: SCHEMATIC_RULES
			},
			{ headers: NO_STORE }
		);
	} catch {
		return json(
			{ ok: false, error: 'internal', message: 'Verification failed unexpectedly.' },
			{ status: 500, headers: NO_STORE }
		);
	}
};
