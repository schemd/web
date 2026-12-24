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

export type JsonRead =
	| { readonly ok: true; readonly document: SchemdJsonDocument }
	| { readonly ok: false; readonly message: string };
export type JsonWrite = SchemdJsonConversion;

/**
 * Convert in the browser worker, so neither the drawing nor a draft of it
 * leaves the page. The endpoint is used only where a worker cannot start, the
 * same rule the compiler follows.
 */
export async function convertJson(
	input: WorkspaceQueryState | string,
	signal: AbortSignal,
	base?: WorkspaceQueryState
) {
	const { browserCompilerAvailable, readJsonInBrowser, writeJsonInBrowser } =
		await import('./compile-client.ts');
	const document: unknown = typeof input === 'string' ? JSON.parse(input) : undefined;
	const blank = { source: '', width: 760, height: 440, title: 'Schematic', mode: 'full' as const };
	/* A newer edit restarts the shared worker and drops what it was doing. Ask
	 * again rather than treating that as a browser without workers. */
	for (let attempt = 0; attempt < 3 && browserCompilerAvailable(); attempt += 1) {
		const local =
			typeof input === 'string'
				? await writeJsonInBrowser(document, base ?? blank)
				: await readJsonInBrowser(input);
		signal.throwIfAborted();
		if (!local) continue;
		if (!local.ok && !('issues' in local)) throw new Error(local.message);
		return local;
	}
	if (browserCompilerAvailable()) throw new Error('Conversion took too long.');
	const body =
		typeof input === 'string'
			? { direction: 'to-schemd', document }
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
