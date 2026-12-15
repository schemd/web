import type { SchemdJsonConversion, SchemdJsonDocument } from '@schemd/json';
import type { WorkspaceQueryState } from './state-uri';

export type StudioPatch = Required<Omit<WorkspaceQueryState, 'mode'>>;
export function jsonPatch(result: Extract<SchemdJsonConversion, { ok: true }>): StudioPatch {
	const { bounds = 'auto', title = 'Schematic', standard = 'ieee', labels = 'both' } = result.fence;
	return {
		source: result.source,
		title,
		standard,
		labels,
		autoBounds: bounds === 'auto',
		width: bounds === 'auto' ? 760 : bounds.width,
		height: bounds === 'auto' ? 440 : bounds.height
	};
}

export async function convertJson(input: WorkspaceQueryState | string, signal: AbortSignal) {
	const body =
		typeof input === 'string'
			? { direction: 'to-schemd', document: JSON.parse(input) }
			: {
					direction: 'to-json',
					source: input.source,
					title: input.title,
					labels: input.labels,
					standard: input.standard,
					...(input.autoBounds ? { bounds: 'auto' } : { width: input.width, height: input.height })
				};
	const response = await fetch('/api/json', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
		signal
	});
	const result = (await response.json()) as
		| SchemdJsonConversion
		| { ok: true; document: SchemdJsonDocument }
		| { ok: false; message: string };
	if (!result.ok && !('issues' in result)) throw new Error(result.message || response.statusText);
	return result;
}
