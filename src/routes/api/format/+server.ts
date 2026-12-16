/**
 * Canonical formatting, placement materialization, and semantic patching as a service.
 *
 * Exposes `@schemd/core/format` behind the same stateless rate-limited request
 * guard as `/api/verify`, keeping the formatting subpath strictly server-side
 * so browser bundles stay untouched.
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
	compileSchematic,
	SCHEMATIC_LABEL_MODES,
	SCHEMATIC_STANDARDS,
	SchematicSyntaxError,
	type SchematicLabelMode,
	type SchematicStandard
} from '@schemd/core';
import { auditSchematic, diagnoseSchematicStructured } from '@schemd/core/diagnostics';
import {
	formatSchematicDocument,
	materializePlacements,
	patchSchematicSource,
	type SchematicSourceEdit
} from '@schemd/core/format';

const MAX_REQUEST_BYTES = 280 * 1024;
const MAX_SOURCE_CHARACTERS = 131_072;
const MAX_EDITS = 100;
const MIN_DIMENSION = 64;
const MAX_DIMENSION = 4096;
const VALID_LABEL_MODES = new Set<string>(SCHEMATIC_LABEL_MODES);
const VALID_STANDARDS = new Set<string>(SCHEMATIC_STANDARDS);

type FormatAction = 'canonical' | 'materialize' | 'patch';

interface FormatRequest {
	readonly source: string;
	readonly action: FormatAction;
	readonly includeRelative: boolean;
	readonly edits: readonly SchematicSourceEdit[];
	readonly bounds: 'auto' | { readonly width: number; readonly height: number };
	readonly title: string;
	readonly labels?: SchematicLabelMode;
	readonly standard?: SchematicStandard;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown, maxLength = 256): value is string {
	return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function parseStringOrNumberRecord(
	value: unknown
): Readonly<Record<string, string | number>> | undefined {
	if (!isRecord(value)) return undefined;
	const entries = Object.entries(value);
	if (entries.length > 32) return undefined;
	const out: Record<string, string | number> = {};
	for (const [key, item] of entries) {
		if (!isNonEmptyString(key, 64)) return undefined;
		if (typeof item === 'string') {
			if (item.length > 256) return undefined;
			out[key] = item;
		} else if (isFiniteNumber(item)) {
			out[key] = item;
		} else {
			return undefined;
		}
	}
	return out;
}

function parseEdit(value: unknown): SchematicSourceEdit | undefined {
	if (!isRecord(value) || typeof value.op !== 'string') return undefined;
	switch (value.op) {
		case 'add-component': {
			if (
				!isNonEmptyString(value.kind, 64) ||
				!isNonEmptyString(value.id, 64) ||
				!isNonEmptyString(value.color, 64)
			) {
				return undefined;
			}
			if (
				value.label !== undefined &&
				(typeof value.label !== 'string' || value.label.length > 256)
			) {
				return undefined;
			}
			let at: { readonly x: number; readonly y: number } | undefined;
			if (value.at !== undefined) {
				if (!isRecord(value.at) || !isFiniteNumber(value.at.x) || !isFiniteNumber(value.at.y)) {
					return undefined;
				}
				at = { x: value.at.x, y: value.at.y };
			}
			const options =
				value.options === undefined ? undefined : parseStringOrNumberRecord(value.options);
			if (value.options !== undefined && options === undefined) return undefined;
			return {
				op: 'add-component',
				kind: value.kind,
				id: value.id,
				color: value.color,
				...(value.label === undefined ? {} : { label: value.label }),
				...(at === undefined ? {} : { at }),
				...(options === undefined ? {} : { options })
			};
		}
		case 'remove-component': {
			if (!isNonEmptyString(value.id, 64)) return undefined;
			if (value.removeConnections !== undefined && typeof value.removeConnections !== 'boolean') {
				return undefined;
			}
			return {
				op: 'remove-component',
				id: value.id,
				...(value.removeConnections === undefined
					? {}
					: { removeConnections: value.removeConnections })
			};
		}
		case 'move-component': {
			if (!isNonEmptyString(value.id, 64) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y)) {
				return undefined;
			}
			return { op: 'move-component', id: value.id, x: value.x, y: value.y };
		}
		case 'set-label': {
			if (!isNonEmptyString(value.id, 64)) return undefined;
			if (
				value.label !== undefined &&
				(typeof value.label !== 'string' || value.label.length > 256)
			) {
				return undefined;
			}
			return {
				op: 'set-label',
				id: value.id,
				...(value.label === undefined ? {} : { label: value.label })
			};
		}
		case 'set-option': {
			if (!isNonEmptyString(value.id, 64) || !isNonEmptyString(value.key, 64)) return undefined;
			if (value.value !== undefined) {
				const validString = typeof value.value === 'string' && value.value.length <= 256;
				if (!validString && !isFiniteNumber(value.value)) return undefined;
			}
			return {
				op: 'set-option',
				id: value.id,
				key: value.key,
				...(value.value === undefined ? {} : { value: value.value as string | number })
			};
		}
		case 'add-connection': {
			if (
				!isNonEmptyString(value.from, 128) ||
				!isNonEmptyString(value.to, 128) ||
				!isNonEmptyString(value.color, 64)
			) {
				return undefined;
			}
			let options: string[] | undefined;
			if (value.options !== undefined) {
				if (!Array.isArray(value.options) || value.options.length > 32) return undefined;
				if (!value.options.every((entry) => isNonEmptyString(entry, 256))) return undefined;
				options = value.options;
			}
			return {
				op: 'add-connection',
				from: value.from,
				to: value.to,
				color: value.color,
				...(options === undefined ? {} : { options })
			};
		}
		case 'remove-connection': {
			if (!isNonEmptyString(value.from, 128) || !isNonEmptyString(value.to, 128)) return undefined;
			return { op: 'remove-connection', from: value.from, to: value.to };
		}
		default:
			return undefined;
	}
}

function parseRequest(body: unknown): FormatRequest | undefined {
	if (!isRecord(body)) return undefined;
	const {
		source,
		action = 'canonical',
		includeRelative = false,
		edits = [],
		bounds = 'auto',
		width,
		height,
		title = 'Formatted schematic',
		labels,
		standard
	} = body;

	if (typeof source !== 'string' || source.length === 0 || source.length > MAX_SOURCE_CHARACTERS) {
		return undefined;
	}
	if (action !== 'canonical' && action !== 'materialize' && action !== 'patch') return undefined;
	if (typeof includeRelative !== 'boolean') return undefined;
	if (typeof title !== 'string' || title.length > 512) return undefined;
	if (labels !== undefined && (typeof labels !== 'string' || !VALID_LABEL_MODES.has(labels))) {
		return undefined;
	}
	if (standard !== undefined && (typeof standard !== 'string' || !VALID_STANDARDS.has(standard))) {
		return undefined;
	}

	const parsedEdits: SchematicSourceEdit[] = [];
	if (action === 'patch') {
		if (!Array.isArray(edits) || edits.length === 0 || edits.length > MAX_EDITS) return undefined;
		for (const item of edits) {
			const parsed = parseEdit(item);
			if (!parsed) return undefined;
			parsedEdits.push(parsed);
		}
	}

	let resolvedBounds: FormatRequest['bounds'];
	if (width !== undefined || height !== undefined) {
		if (!isFiniteNumber(width) || !isFiniteNumber(height)) return undefined;
		if (width < MIN_DIMENSION || width > MAX_DIMENSION) return undefined;
		if (height < MIN_DIMENSION || height > MAX_DIMENSION) return undefined;
		resolvedBounds = { width: Math.trunc(width), height: Math.trunc(height) };
	} else if (bounds === 'auto') {
		resolvedBounds = 'auto';
	} else {
		return undefined;
	}

	return {
		source,
		action,
		includeRelative,
		edits: parsedEdits,
		bounds: resolvedBounds,
		title: title.replace(/"/g, '').trim() || 'Formatted schematic',
		...(labels === undefined ? {} : { labels: labels as SchematicLabelMode }),
		...(standard === undefined ? {} : { standard: standard as SchematicStandard })
	};
}

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const rate = consumeRateLimit('format', clientAddress(getClientAddress), {
		capacity: 60,
		refillPerSecond: 2
	});
	if (!rate.allowed) {
		return json(
			{ ok: false, error: 'rate-limited', message: 'Format rate limit exceeded.' },
			{ status: 429, headers: rateLimitHeaders(rate.retryAfterSeconds) }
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
			{ ok: false, error: 'malformed', message: 'Malformed format request.' },
			{ status: 400, headers: NO_STORE }
		);
	}

	const compileOptions = {
		bounds: parsed.bounds,
		title: parsed.title,
		...(parsed.labels === undefined ? {} : { labels: parsed.labels }),
		...(parsed.standard === undefined ? {} : { standard: parsed.standard }),
		limits: HOST_COMPILER_LIMITS
	};

	try {
		let formatted: string;
		if (parsed.action === 'patch') {
			formatted = patchSchematicSource(parsed.source, parsed.edits);
		} else {
			const compiled = compileSchematic(parsed.source, { ...compileOptions, render: false });
			formatted =
				parsed.action === 'canonical'
					? formatSchematicDocument(compiled.document)
					: materializePlacements(parsed.source, compiled.placements, {
							includeRelative: parsed.includeRelative
						});
		}

		const audit = auditSchematic(formatted, compileOptions);
		if (!audit.ok) {
			return json(
				{
					ok: false,
					error: 'compile',
					source: formatted,
					changed: formatted !== parsed.source,
					message: audit.diagnostics[0]?.message ?? 'Resulting document did not compile.',
					structuredDiagnostics: audit.diagnostics
				},
				{ status: 422, headers: NO_STORE }
			);
		}

		return json(
			{
				ok: true,
				action: parsed.action,
				source: formatted,
				changed: formatted !== parsed.source,
				sheet: audit.sheet,
				labelOverlaps: audit.labelOverlaps,
				diagnostics: audit.rules
			},
			{ headers: NO_STORE }
		);
	} catch (failure) {
		if (failure instanceof SchematicSyntaxError) {
			const structuredDiagnostics = diagnoseSchematicStructured(parsed.source, compileOptions);
			return json(
				{
					ok: false,
					error: 'compile',
					message: failure.message,
					...(failure.line === undefined ? {} : { line: failure.line }),
					structuredDiagnostics
				},
				{ status: 422, headers: NO_STORE }
			);
		}
		if (failure instanceof Error && parsed.action === 'patch') {
			return json(
				{ ok: false, error: 'patch', message: failure.message },
				{ status: 422, headers: NO_STORE }
			);
		}
		return json(
			{ ok: false, error: 'internal', message: 'Formatting failed unexpectedly.' },
			{ status: 500, headers: NO_STORE }
		);
	}
};
