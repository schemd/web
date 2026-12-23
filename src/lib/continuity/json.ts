/** JSON conversion for the compiler worker. Kept out of the document's own scripts. */
import { compileSchematic } from '@schemd/core';
import { jsonToSchemd, schemdToJson } from '@schemd/json';
import type { CompileRequest } from '../compile-contract.ts';
import type { JsonRead, JsonWrite } from '../json-studio.ts';
import { mergeJson } from './merge.ts';

const fenceOf = (request: CompileRequest) => ({
	title: request.title,
	bounds: request.autoBounds ? ('auto' as const) : { width: request.width, height: request.height },
	...(request.labels && request.labels !== 'both' ? { labels: request.labels } : {}),
	...(request.standard && request.standard !== 'ieee' ? { standard: request.standard } : {})
});

export function readJson(request: CompileRequest): JsonRead {
	try {
		return { ok: true, document: schemdToJson(request.source, fenceOf(request)) };
	} catch (error) {
		return { ok: false, message: error instanceof Error ? error.message : 'Conversion failed' };
	}
}

export function writeJson(document: unknown, base: CompileRequest): JsonWrite {
	const converted = jsonToSchemd(document);
	if (!converted.ok || !base.source.trim()) return converted;
	try {
		const fence = fenceOf(base);
		const before = schemdToJson(base.source, fence);
		const lines = compileSchematic(base.source, fence).sourceMap.nodes;
		const source = mergeJson(
			base.source,
			before,
			schemdToJson(converted.source, converted.fence),
			new Map(lines.map((node) => [node.id, node.line])),
			(text) => schemdToJson(text, fence)
		);
		return source === undefined ? converted : { ...converted, source };
	} catch {
		/* The source it came from no longer compiles; the whole conversion still stands. */
		return converted;
	}
}
