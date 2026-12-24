/** Package answers for the first paint, made by the packages themselves. */
import { createHash } from 'node:crypto';
import { read } from '$app/server';
import { compileSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { circuit, type Circuit } from '#lib/circuits.ts';
import { adapter, type Convert } from '#lib/convert/adapter.ts';
import converter from '#lib/convert/convert.wasm?url';
import { packageEntry } from '#lib/packages/catalog.ts';
import {
	drawing,
	prepare,
	run,
	view,
	type Drawing,
	type Fence,
	type NativeTools,
	type Prepared,
	type RustOutput,
	type View,
	type ViewId
} from '#lib/packages/run.ts';
import { pipeline, type PipelineRequest, type PipelineResult } from '#lib/packages/pipeline.ts';
import recorded from './rust-hashes.json';

let ready: Promise<Convert> | undefined;
export const convert = (): Promise<Convert> =>
	(ready ??= read(converter)
		.arrayBuffer()
		.then((bytes) => adapter(new WebAssembly.Module(bytes))));

const hash = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/**
 * What the Rust compiler writes for one of the example circuits.
 *
 * Its module is served to browsers, not bundled here. `rust-hashes.json` records the hash of what
 * that module wrote, so when this output has the same hash it is the Rust output, byte for byte.
 */
export function recordedRust(id: string, source: string, fence: Fence): RustOutput {
	const known = (recorded as Record<string, { svg: string; snapshot: string }>)[id];
	const options = { ...fence, mode: 'full' as const, idPrefix: 'play' };
	const { svg, document } = compileSchematic(source, options);
	const snapshot = snapshotSchematic(document, fence);
	if (known?.svg !== hash(svg) || known.snapshot !== hash(snapshot))
		throw new Error('Run it here to see what the Rust compiler writes.');
	return { svg, snapshot };
}

const tools = (id: string): NativeTools => ({
	convert: async (...request) => (await convert())(...request),
	rust: (source, fence) => recordedRust(id, source, fence)
});

/** Example circuits never change while the server runs, so each answer is made once. */
const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, make: () => Promise<T>): Promise<T> {
	const kept = cache.get(key) as Promise<T> | undefined;
	if (kept) return kept;
	const made = make();
	cache.set(key, made);
	made.catch(() => cache.delete(key));
	return made;
}

export interface Specimen {
	readonly id: string;
	readonly circuit: Circuit;
	readonly prepared: Prepared;
	readonly drawing: Drawing;
}

export const specimen = (item: Circuit): Promise<Specimen> =>
	once('specimen ' + item.id, async () => {
		const prepared = await prepare(item, tools(item.id));
		return { id: item.id, circuit: item, prepared, drawing: await drawing(prepared, item.id) };
	});

export async function specimenView(item: Circuit, id: ViewId): Promise<View> {
	const { prepared, drawing: drawn } = await specimen(item);
	return once('view ' + item.id + ' ' + id, () => view(id, prepared, drawn.nets, tools(item.id)));
}

/** One function of one package, on one of its examples. */
export async function demonstration(
	slug: string,
	functionId: string | null,
	exampleId: string | null
) {
	const entry = packageEntry(slug)!;
	const asked = entry.functions.find((item) => item.id === functionId) ?? entry.functions[0];
	const chosen = entry.examples.find((id) => id === exampleId) ?? entry.examples[0];
	const shown = await specimen(circuit(chosen)!);
	const answer = await once(['answer', slug, asked.id, chosen].join(' '), () =>
		run(slug, asked.id, shown.prepared, tools(chosen))
	);
	const { draws } = answer;
	return {
		prepared: shown.prepared,
		exampleId: chosen,
		functionId: asked.id,
		answer,
		drawing: draws
			? await once(['drawn', slug, asked.id, chosen].join(' '), () =>
					drawing({ source: draws, fence: shown.prepared.fence }, 'package')
				)
			: shown.drawing
	};
}

export const examplePipeline = (request: PipelineRequest): Promise<PipelineResult> =>
	once('pipeline ' + request.from, () => pipeline(request, tools('')));
