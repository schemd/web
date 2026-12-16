import { circuitikzFeatures } from '#lib/server/circuitikz-features.ts';
/**
 * Shared plumbing for endpoints backed by optional `@schemd/*` companions.
 *
 * Each companion endpoint (`/api/layout`, `/api/json`, `/api/circuitikz`)
 * answers `501 unavailable` with the package's live publication status until
 * the package is installed, then starts working on the next deploy with no
 * code change. `scripts/sync-ecosystem.ts` and its scheduled workflow are
 * what install it once npm publishes a compatible release.
 */
import { json } from '@sveltejs/kit';
import { compileExecutor, type CompanionJob } from './compile-executor';
import { COMPILE_LIMITS, HOST_COMPILER_LIMITS } from '#lib/compile-contract.ts';
import {
	clientAddress,
	consumeRateLimit,
	NO_STORE,
	rateLimitHeaders,
	readLimitedJson
} from './request-guard';
import { companionModule, getEcosystem, type CapabilityStatus } from './ecosystem';

export type CompanionCapability = 'layout' | 'json' | 'circuitikz';

export interface CompanionFence {
	readonly bounds: 'auto' | { readonly width: number; readonly height: number };
	readonly title: string;
	readonly labels?: 'both' | 'value' | 'id' | 'none';
	readonly standard?: 'ieee' | 'iec';
}

const PACKAGE_OF: Readonly<Record<CompanionCapability, string>> = {
	layout: '@schemd/layout',
	json: '@schemd/json',
	circuitikz: '@schemd/circuitikz'
};

const LABEL_MODES = new Set(['both', 'value', 'id', 'none']);
const STANDARDS = new Set(['ieee', 'iec']);

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parse optional `bounds`/`width`/`height`/`title`/`labels`/`standard` into a compiler fence. */
export function parseCompanionFence(body: Record<string, unknown>): CompanionFence | undefined {
	const { bounds, width, height, title = 'Schematic', labels, standard } = body;
	if (typeof title !== 'string' || title.length > COMPILE_LIMITS.maxTitleCharacters)
		return undefined;
	if (labels !== undefined && (typeof labels !== 'string' || !LABEL_MODES.has(labels))) {
		return undefined;
	}
	if (standard !== undefined && (typeof standard !== 'string' || !STANDARDS.has(standard))) {
		return undefined;
	}
	let resolved: CompanionFence['bounds'] = 'auto';
	if (bounds !== undefined && bounds !== 'auto') return undefined;
	if (bounds === undefined && (width !== undefined || height !== undefined)) {
		if (typeof width !== 'number' || typeof height !== 'number') return undefined;
		if (!Number.isFinite(width) || !Number.isFinite(height)) return undefined;
		const w = Math.trunc(width);
		const h = Math.trunc(height);
		if (w < COMPILE_LIMITS.minDimension || w > COMPILE_LIMITS.maxDimension) return undefined;
		if (h < COMPILE_LIMITS.minDimension || h > COMPILE_LIMITS.maxDimension) return undefined;
		resolved = { width: w, height: h };
	}
	return {
		bounds: resolved,
		title: title.replace(/"/g, '').trim() || 'Schematic',
		...(labels !== undefined && labels !== 'both'
			? { labels: labels as CompanionFence['labels'] }
			: {}),
		...(standard !== undefined && standard !== 'ieee'
			? { standard: standard as CompanionFence['standard'] }
			: {})
	};
}

export function unavailableResponse(
	capability: CompanionCapability,
	status: CapabilityStatus
): Response {
	const reason =
		status.state === 'published'
			? `${status.package}@${status.publishedVersion} is published on npm but not installed on this deployment yet.`
			: `${status.package} has not been published on npm yet.`;
	return json(
		{ ok: false, error: 'unavailable', capability, message: reason, status },
		{ status: 501, headers: NO_STORE }
	);
}

/**
 * Run one companion request: rate limit, size limit, capability probe, then
 * hand the parsed body and the loaded module to `handler`.
 */
export async function handleCompanionRequest(
	capability: CompanionCapability,
	request: Request,
	getClientAddress: () => string
): Promise<Response> {
	const rate = consumeRateLimit(capability, clientAddress(getClientAddress), {
		capacity: 30,
		refillPerSecond: 1
	});
	if (!rate.allowed) {
		return json(
			{ ok: false, error: 'rate-limited', message: 'Rate limit exceeded.' },
			{ status: 429, headers: rateLimitHeaders(rate.retryAfterSeconds) }
		);
	}
	const ecosystem = await getEcosystem();
	const status = ecosystem.capabilities[capability];
	if (!status.installed) return unavailableResponse(capability, status);

	const body = await readLimitedJson(request, COMPILE_LIMITS.maxRequestBytes);
	if (!body.ok) {
		return json(
			{ ok: false, error: 'malformed', message: body.message },
			{ status: body.status, headers: NO_STORE }
		);
	}
	if (!isRecord(body.value)) {
		return json(
			{ ok: false, error: 'malformed', message: 'Request body must be a JSON object.' },
			{ status: 400, headers: NO_STORE }
		);
	}
	const input = body.value;
	const moduleUrl = companionModule(PACKAGE_OF[capability]);
	if (!moduleUrl) return unavailableResponse(capability, status);
	let job: CompanionJob;
	if (capability === 'json' && input.direction === 'to-schemd') {
		if (!isRecord(input.document)) return malformed('Missing JSON IR document.');
		job = { action: 'to-schemd', moduleUrl, document: input.document };
	} else {
		if (capability === 'json' && input.direction !== 'to-json')
			return malformed('Unknown conversion direction.');
		const fence = parseCompanionFence(input),
			source = readSource(input, capability === 'circuitikz' ? 'tex' : 'source');
		if (!source || !fence) return malformed('Invalid source or sheet settings.');
		const spacing = input.spacing;
		if (spacing !== undefined && spacing !== 'compact' && spacing !== 'spacious')
			return malformed('Invalid layout spacing.');
		const direction = input.direction;
		if (
			capability === 'layout' &&
			direction !== undefined &&
			direction !== 'right' &&
			direction !== 'down'
		)
			return malformed('Unknown layout direction.');
		const strict = input.strict;
		if (capability === 'circuitikz' && strict !== undefined && typeof strict !== 'boolean')
			return malformed('Invalid strict option.');
		job = {
			direction: direction === 'down' ? 'down' : 'right',
			action: capability === 'json' ? 'to-json' : capability,
			moduleUrl,
			source,
			fence,
			spacing,
			...(capability === 'circuitikz' && { nativeLabels: circuitikzFeatures.labels }),
			...(capability === 'circuitikz' && typeof strict === 'boolean' ? { strict } : {})
		};
	}
	const result = await compileExecutor.companion(job, HOST_COMPILER_LIMITS);
	if (result.kind !== 'complete') {
		return json(
			{ ok: false, message: 'Companion service ' + result.kind + '.' },
			{ status: result.kind === 'timeout' ? 422 : 503, headers: NO_STORE }
		);
	}
	return json(result.outcome, {
		status: result.outcome.ok || capability === 'circuitikz' ? 200 : 422,
		headers: NO_STORE
	});
}

export function readSource(body: Record<string, unknown>, field = 'source'): string | undefined {
	const value = body[field];
	return typeof value === 'string' &&
		value.length > 0 &&
		value.length <= COMPILE_LIMITS.maxSourceCharacters
		? value
		: undefined;
}

export function malformed(message: string): Response {
	return json({ ok: false, error: 'malformed', message }, { status: 400, headers: NO_STORE });
}

export { NO_STORE };
