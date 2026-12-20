import runtimes from './browser-snapshot.json';
import { MAX_WORKSPACE_URL_CHARACTERS } from '../state-uri';
import type { CompileOutcome, CompileRequest } from '../compile-contract';
import { compileInBrowser } from '../compile-client';

export const engines = runtimes.map((r) => ({ ...r, id: r.language.toLowerCase() }));
export const port = (id: string) => engines.find((e) => e.id === id);
export function preferred(explicit: string | null) {
	let id = explicit;
	try {
		id ??= localStorage.getItem('schemd:compiler');
	} catch {
		/* Private browsing */
	}
	return id && port(id) ? id : 'typescript';
}
export function remember(id: string) {
	try {
		localStorage.setItem('schemd:compiler', id);
	} catch {
		/* Session selection remains usable */
	}
}
export function shareEngine(href: string | undefined, engine: string, compare: string) {
	if (!href) return;
	const url = new URL(href);
	url.searchParams.set('engine', engine);
	if (compare) url.searchParams.set('compare', compare);
	return url.href.length <= MAX_WORKSPACE_URL_CHARACTERS ? url.href : undefined;
}
export async function compileSelected(
	request: CompileRequest,
	signal: AbortSignal,
	engine: string,
	compare = ''
): Promise<{ result: CompileOutcome | undefined; report: import('./compare').Report | undefined }> {
	const selected = engine === 'typescript' ? compare : engine;
	if (!selected) return { result: await compileInBrowser(request, signal), report: undefined };
	const module = await import('./compare').catch(() => undefined);
	if (!module)
		return {
			result: { ok: false as const, message: 'Browser compiler unavailable.', line: undefined },
			report: { engine: selected }
		};
	const { compilePort } = module;
	if (signal.aborted) return { result: undefined, report: undefined };
	return compilePort(request, signal, selected, engine !== 'typescript');
}
