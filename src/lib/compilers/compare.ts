import type { CompileOutcome, CompileRequest } from '../compile-contract';
import type { SchematicDocument } from '@schemd/core';
import type { Output } from './abi';
import { compileInBrowser } from '../compile-client';

let worker: Worker | undefined;
let lastEngine: string | undefined;
let requestId = 0;
let cancel: (() => void) | undefined;
function native(engine: string, request: CompileRequest, signal: AbortSignal) {
	cancel?.();
	return new Promise<Output | undefined>((resolve) => {
		if (signal.aborted) return resolve(undefined);
		const id = ++requestId;
		const cold = !worker || lastEngine !== engine;
		lastEngine = engine;
		const abort = () => finish(undefined, false);
		const fail = () => finish(undefined, true);
		const timer = setTimeout(fail, cold ? 9000 : 3000);
		function finish(output: Output | undefined, reset: boolean) {
			clearTimeout(timer);
			signal.removeEventListener('abort', abort);
			if (cancel === abort) cancel = undefined;
			if (reset) {
				worker?.terminate();
				worker = undefined;
			} else if (worker) {
				worker.onmessage = null;
				worker.onerror = null;
			}
			resolve(output);
		}
		try {
			worker ??= new Worker(new URL('./native.worker.ts', import.meta.url), { type: 'module' });
			cancel = abort;
			signal.addEventListener('abort', abort, { once: true });
			worker.onmessage = (event: MessageEvent<{ id: number; output?: Output | null }>) => {
				if (event.data?.id !== id) return;
				finish(event.data.output ?? undefined, !event.data.output);
			};
			worker.onerror = fail;
			worker.postMessage({ id, engine, request });
		} catch {
			fail();
		}
	});
}

// Compare connected terminal sets independently of generated net names and wire order.
export function connectivity(doc: SchematicDocument) {
	const nets = new Map<string, Set<string>>();
	for (const [index, { netId: id, from, to }] of doc.connections.entries()) {
		const netId = id ?? '@' + index;
		const pins = nets.get(netId) ?? new Set<string>();
		for (const pin of [from, to]) pins.add(pin.componentId + '.' + pin.port);
		nets.set(netId, pins);
	}
	return JSON.stringify(
		[...nets.values()].map((p) => [...p].sort()).sort((a, b) => a.join().localeCompare(b.join()))
	);
}
export interface Report {
	engine: string;
	native?: Output;
	reference?:
		{ ms: number; bytes: number; svg: string; message?: never } | { message: string; svg?: never };
	checks?: Record<string, boolean>;
}
export async function compilePort(
	request: CompileRequest,
	signal: AbortSignal,
	engine: string,
	primary: boolean
) {
	const [ref, port] = await Promise.all([
		compileInBrowser(request, signal, true),
		native(engine, request, signal)
	]);
	const report: Report = {
		engine,
		native: port,
		reference: ref?.ok
			? { ms: ref.ms, svg: ref.svg, bytes: ref.metrics.svgBytes }
			: ref
				? { message: ref.message }
				: undefined
	};
	let result: CompileOutcome | undefined;
	if (!port)
		result = {
			ok: false,
			line: undefined,
			message: 'Browser compiler unavailable. Check the connection or select TypeScript.'
		};
	else if (!port.ok) {
		const first = port.issues[0]!;
		const same = ref && !ref.ok && first.line === ref.line;
		if (ref && !ref.ok) {
			const issues = ref.analysis?.issues;
			report.checks = {
				Diagnostics:
					!!same &&
					(issues?.length
						? issues.length === port.issues.length &&
							issues.every(
								(i, k) => i.line === port.issues[k]?.line && i.subcode === port.issues[k]?.subcode
							)
						: first.message === ref.message)
			};
		}
		result = {
			ok: false,
			line: first.line,
			/* The published engine can follow an older core, which reads a reference as a mistake. */
			message:
				ref?.ok && ref.analysis?.references.some((mark) => mark.line === first.line)
					? 'This engine does not support voltage and current references yet. Select TypeScript to draw them.'
					: first.message,
			analysis: same && report.checks?.Diagnostics ? ref.analysis : undefined
		};
	} else {
		const match = ref?.ok && ref.reference?.json === port.json;
		if (ref?.ok && ref.reference) {
			report.checks = {
				Geometry: ref.reference.snapshot === port.snapshot,
				Connectivity: connectivity(JSON.parse(ref.reference.json)) === connectivity(port.doc),
				Document: !!match,
				SVG: ref.svg === port.svg
			};
		}
		const { components, connections, annotations = [] } = port.doc;
		const assist = match && ref.ok && report.checks?.Geometry ? ref : undefined;
		const endpoint = (pin: { componentId: string; port: string }) =>
			pin.componentId + '.' + pin.port;
		result = {
			ok: true,
			svg: port.svg,
			sheet: port.sheet,
			ms: port.ms,
			metrics: {
				components: components.length,
				connections: connections.length,
				sourceCharacters: request.source.length,
				svgBytes: new TextEncoder().encode(port.svg).length
			},
			sourceMap: assist?.sourceMap ?? {
				nodes: components.map(({ id, line }) => ({ id, line })),
				wires: connections.map(({ from, to, line }) => ({
					source: endpoint(from),
					target: endpoint(to),
					line
				})),
				...(annotations.length
					? {
							annotations: annotations.map(({ quantity, from, to, line }, index) => ({
								index,
								quantity,
								from: endpoint(from),
								to: endpoint(to),
								line
							}))
						}
					: {})
			},
			analysis: assist?.analysis,
			placements: assist?.placements ?? [],
			ports: assist?.ports ?? {},
			evidence: assist?.evidence
		};
	}
	return { result: primary ? result : ref, report };
}
