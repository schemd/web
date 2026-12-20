import { run, runtimeFor } from './abi';
import { normalizeCompileRequest, type CompileRequest } from '../compile-contract';

globalThis.onmessage = async ({
	data
}: MessageEvent<{ id: number; engine: string; request: CompileRequest }>) => {
	try {
		const runtime = runtimeFor(data.engine),
			request = normalizeCompileRequest(data.request);
		if (!runtime || !request) throw Error('Invalid request');
		globalThis.postMessage({ id: data.id, output: await run(runtime, request) });
	} catch {
		globalThis.postMessage({ id: data.id, output: null });
	}
};
