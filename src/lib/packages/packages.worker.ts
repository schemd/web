/** Runs packages on the reader's own circuit, inside the page. */
import { run as runRust, runtimeFor } from '../compilers/abi.ts';
import { adapter, type Convert } from '../convert/adapter.ts';
import converter from '../convert/convert.wasm?url';
import type { Circuit } from '../circuits.ts';
import { drawPart } from '../specimen.ts';
import type { PackageRequest } from './client.ts';
import { pipeline } from './pipeline.ts';
import {
	bothFiles,
	drawing,
	importFile,
	prepare,
	run,
	view,
	type Fence,
	type NativeTools,
	type Prepared
} from './run.ts';

let ready: Promise<Convert> | undefined;
async function load(): Promise<Convert> {
	const response = await fetch(converter, { redirect: 'error' });
	if (!response.ok) throw new Error('The converter could not be loaded.');
	return adapter(await WebAssembly.compile(await response.arrayBuffer()));
}

const tools: NativeTools = {
	async convert(...request) {
		ready ??= load();
		const convert = await ready.catch((error: unknown) => {
			ready = undefined;
			throw error;
		});
		try {
			return convert(...request);
		} catch (error) {
			if (error instanceof WebAssembly.RuntimeError) ready = undefined;
			throw error;
		}
	},
	async rust(source: string, fence: Fence) {
		const runtime = runtimeFor('rust');
		if (!runtime) throw new Error('The Rust compiler is not available.');
		const sized = fence.bounds === 'auto' ? undefined : fence.bounds;
		const made = await runRust(runtime, {
			source,
			title: fence.title,
			width: sized?.width ?? 760,
			height: sized?.height ?? 440,
			autoBounds: !sized,
			labels: fence.labels,
			standard: fence.standard,
			mode: 'full'
		});
		if (!made.ok) throw new Error(made.issues[0]?.message);
		return { svg: made.svg, snapshot: made.snapshot };
	}
};

const cached = new Map<string, Promise<Prepared>>();
/** An imported file is converted once, however many functions are then tried on it. */
function prepared(circuit: Circuit, fence?: Fence): Promise<Prepared> {
	if (fence)
		return Promise.resolve({
			title: fence.title,
			from: 'schemd',
			text: circuit.text,
			source: circuit.text,
			fence
		});
	const kept = cached.get(circuit.text);
	if (kept) return kept;
	if (cached.size > 8) cached.clear();
	const made = prepare(circuit, tools);
	cached.set(circuit.text, made);
	made.catch(() => cached.delete(circuit.text));
	return made;
}

globalThis.onmessage = async ({ data }: MessageEvent<{ id: number; request: PackageRequest }>) => {
	const { id, request } = data;
	try {
		if (request.action === 'pipeline') {
			globalThis.postMessage({ id, result: await pipeline(request.pipeline, tools) });
			return;
		}
		if (request.action === 'import') {
			const { from, text, title } = request;
			globalThis.postMessage({ id, result: await importFile(from, text, title, tools) });
			return;
		}
		if (request.action === 'tex') {
			const { convertCircuitikz } = await import('@schemd/circuitikz');
			globalThis.postMessage({ id, result: convertCircuitikz(request.text, request.options) });
			return;
		}
		if (request.action === 'file') {
			const { runnable } = await import('./runnable.ts');
			const { slug, functionId, prepared: made, layout } = request;
			globalThis.postMessage({ id, result: await runnable(slug, functionId, made, tools, layout) });
			return;
		}
		if (request.action === 'part') {
			globalThis.postMessage({ id, result: drawPart(request.part) });
			return;
		}
		const circuit = await prepared(request.circuit, request.fence);
		if (request.action === 'run') {
			const answer = await run(request.slug, request.functionId, circuit, tools, request.layout);
			const shown = answer.draws ? { ...circuit, source: answer.draws } : circuit;
			globalThis.postMessage({
				id,
				result: {
					prepared: circuit,
					answer,
					drawing: await drawing(shown, request.idPrefix, request.previous)
				}
			});
			return;
		}
		if (request.action === 'both') {
			globalThis.postMessage({ id, result: await bothFiles(circuit, tools) });
			return;
		}
		const drawn = await drawing(circuit, request.idPrefix, request.previous);
		const views = await Promise.all(
			(request.views ?? []).map(
				async (name) => [name, await view(name, circuit, drawn.nets, tools)] as const
			)
		);
		globalThis.postMessage({
			id,
			result: { prepared: circuit, drawing: drawn, views: Object.fromEntries(views) }
		});
	} catch (error) {
		const line = (error as { line?: unknown }).line;
		globalThis.postMessage({
			id,
			error: error instanceof Error ? error.message : 'Something went wrong',
			line: typeof line === 'number' ? line : undefined
		});
	}
};
