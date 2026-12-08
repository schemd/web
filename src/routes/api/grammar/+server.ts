/**
 * Raw machine-readable grammar artifacts served directly from `@schemd/core/grammar`.
 *
 * Payloads are deterministic functions of the installed compiler version, so each
 * format is serialized once and cached for the lifetime of the process.
 */
import type { RequestHandler } from './$types';
import {
	buildSchemdEbnf,
	buildSchemdGbnf,
	buildSchemdJsonSchema,
	SCHEMATIC_LANGUAGE_DESCRIPTOR
} from '@schemd/core/grammar';

type GrammarFormat = 'ebnf' | 'gbnf' | 'json-schema' | 'descriptor';

interface GrammarArtifact {
	readonly body: string;
	readonly contentType: string;
	readonly filename: string;
}

const cache = new Map<GrammarFormat, GrammarArtifact>();

function buildArtifact(format: GrammarFormat): GrammarArtifact {
	const existing = cache.get(format);
	if (existing) return existing;

	let artifact: GrammarArtifact;
	switch (format) {
		case 'ebnf':
			artifact = {
				body: buildSchemdEbnf(),
				contentType: 'text/plain; charset=utf-8',
				filename: 'schemd.ebnf'
			};
			break;
		case 'gbnf':
			artifact = {
				body: buildSchemdGbnf(),
				contentType: 'text/plain; charset=utf-8',
				filename: 'schemd.gbnf'
			};
			break;
		case 'json-schema':
			artifact = {
				body: `${JSON.stringify(buildSchemdJsonSchema(), null, 2)}\n`,
				contentType: 'application/schema+json; charset=utf-8',
				filename: 'schemd.schema.json'
			};
			break;
		case 'descriptor':
			artifact = {
				body: `${JSON.stringify(SCHEMATIC_LANGUAGE_DESCRIPTOR, null, 2)}\n`,
				contentType: 'application/json; charset=utf-8',
				filename: 'schemd.descriptor.json'
			};
			break;
	}

	cache.set(format, artifact);
	return artifact;
}

function parseFormat(raw: string | null): GrammarFormat | undefined {
	if (raw === null || raw === '' || raw === 'ebnf') return 'ebnf';
	if (raw === 'gbnf' || raw === 'json-schema' || raw === 'descriptor') return raw;
	return undefined;
}

export const GET: RequestHandler = ({ url }) => {
	const format = parseFormat(url.searchParams.get('format'));
	if (!format) {
		return new Response(
			JSON.stringify({
				ok: false,
				error: 'malformed',
				message: 'Unsupported format. Use ebnf, gbnf, json-schema, or descriptor.'
			}),
			{
				status: 400,
				headers: {
					'content-type': 'application/json; charset=utf-8',
					'cache-control': 'no-store'
				}
			}
		);
	}

	const artifact = buildArtifact(format);
	const headers: Record<string, string> = {
		'content-type': artifact.contentType,
		'cache-control': 'public, max-age=3600'
	};
	if (url.searchParams.get('download') === '1') {
		headers['content-disposition'] = `attachment; filename="${artifact.filename}"`;
	}
	return new Response(artifact.body, { headers });
};
