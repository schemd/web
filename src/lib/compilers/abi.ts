import type { CompileRequest } from '../compile-contract';
import type { SchematicDocument } from '@schemd/core';
import runtimes from './browser-snapshot.json';
export type Runtime = (typeof runtimes)[number];
interface Api {
	memory: WebAssembly.Memory;
	schemd_abi(): number;
	schemd_input(n: number): number;
	schemd_compile(): number;
	schemd_length(): number;
}
export interface Issue {
	code: string;
	subcode: string;
	line: number;
	column: number;
	endColumn: number;
	message: string;
	hint: string;
}
const utf8 = new TextEncoder(),
	decode = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
export async function instantiate(runtime: Runtime, bytes: ArrayBuffer) {
	if (bytes.byteLength !== runtime.bytes || bytes.byteLength > 600 * 1024 || runtime.abi !== 1)
		throw Error('Invalid compiler size or ABI');
	const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');
	if (digest !== runtime.sha256) throw Error('Incorrect compiler checksum');
	const module = await WebAssembly.compile(bytes);
	if (WebAssembly.Module.imports(module).length) throw Error('Unexpected compiler imports');
	const api = new WebAssembly.Instance(module).exports as unknown as Api;
	if (api.schemd_abi() !== 1) throw Error('Unsupported compiler ABI');
	return (r: CompileRequest) => {
		const encoded = [
			r.source,
			r.title,
			String(r.autoBounds ? 0 : r.width),
			String(r.autoBounds ? 0 : r.height),
			r.labels ?? 'both',
			r.standard ?? 'ieee',
			r.mode,
			'play'
		].map((s) => utf8.encode(s));
		const size = encoded.reduce((sum, b) => sum + 4 + b.length, 0);
		const dest = api.schemd_input(size);
		if (!dest) throw Error('Input rejected');
		const input = new DataView(api.memory.buffer, dest, size);
		let i = 0;
		for (const b of encoded) {
			input.setUint32(i, b.length, true);
			new Uint8Array(input.buffer, dest + i + 4, b.length).set(b);
			i += 4 + b.length;
		}
		const start = performance.now();
		const ptr = api.schemd_compile();
		const ms = Math.round((performance.now() - start) * 100) / 100;
		const length = api.schemd_length();
		if (!ptr || !length || length > 32 * 1024 * 1024) throw Error('Invalid compiler output');
		const output = new DataView(api.memory.buffer, ptr, length);
		i = 0;
		function field() {
			if (i + 4 > length) throw Error('Truncated output');
			const n = output.getUint32(i, true);
			i += 4;
			if (n > length - i) throw Error('Truncated output');
			const s = decode.decode(new Uint8Array(output.buffer, ptr + i, n));
			i += n;
			return s;
		}
		const status = field();
		if (status === 'error') {
			const issues: Issue[] = [];
			while (i < length && issues.length < 64)
				issues.push({
					code: field(),
					subcode: field(),
					line: Number(field()),
					column: Number(field()),
					endColumn: Number(field()),
					message: field(),
					hint: field()
				});
			if (!issues.length || i !== length) throw Error('Invalid diagnostics');
			return { ok: false as const, issues, ms };
		}
		if (status !== 'ok') throw Error('Invalid status');
		const svg = field(),
			json = field(),
			snapshot = field();
		const sheet = {
			x: Number(field()),
			y: Number(field()),
			width: Number(field()),
			height: Number(field())
		};
		const canonical = field();
		if (i !== length || !Object.values(sheet).every(Number.isFinite) || !svg.includes('<svg '))
			throw Error('Invalid drawing');
		const doc: SchematicDocument = JSON.parse(json);
		return { ok: true as const, svg, json, snapshot, doc, sheet, canonical, ms };
	};
}
export type Output = ReturnType<Awaited<ReturnType<typeof instantiate>>>;
let cached: { runtime: Runtime; compile: Awaited<ReturnType<typeof instantiate>> } | undefined;
export async function run(runtime: Runtime, request: CompileRequest) {
	try {
		if (cached?.runtime !== runtime) {
			const response = await fetch('/compilers/' + runtime.sha256 + '.wasm', {
				signal: AbortSignal.timeout(7500),
				redirect: 'error'
			});
			if (!response.ok) throw Error('Compiler not available');
			cached = { runtime, compile: await instantiate(runtime, await response.arrayBuffer()) };
		}
		return cached.compile(request);
	} catch (error) {
		cached = undefined;
		throw error;
	}
}
export function runtimeFor(engine: string) {
	return runtimes.find((r) => r.language.toLowerCase() === engine);
}
