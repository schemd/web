/** The Rust modules read from disk, for tests and for the script that records hashes. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { instantiate, runtimeFor } from '../compilers/abi.ts';
import { adapter } from '../convert/adapter.ts';
import type { NativeTools, Prepared, RustOutput } from './run.ts';

export const sha256 = (text: string | Uint8Array) =>
	createHash('sha256').update(text).digest('hex');

export async function nativeTools(): Promise<
	Omit<NativeTools, 'rust'> & { rust(source: string, fence: Prepared['fence']): RustOutput }
> {
	const runtime = runtimeFor('rust')!;
	const bytes = Uint8Array.from(readFileSync('static/compilers/' + runtime.sha256 + '.wasm'));
	const compile = await instantiate(runtime, bytes.buffer);
	return {
		convert: adapter(new WebAssembly.Module(readFileSync('src/lib/convert/convert.wasm'))),
		rust(source, fence) {
			const made = compile({
				source,
				title: fence.title,
				labels: fence.labels,
				standard: fence.standard,
				mode: 'full',
				...(fence.bounds === 'auto' ? { autoBounds: true, width: 760, height: 440 } : fence.bounds)
			});
			if (!made.ok) throw new Error(made.issues[0]?.message);
			return { svg: made.svg, snapshot: made.snapshot };
		}
	};
}
