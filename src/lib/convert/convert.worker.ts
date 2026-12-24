import { adapter, type Convert, type ConversionOptions, type Operation } from './adapter.ts';
import url from './convert.wasm?url';

async function load(): Promise<Convert> {
	const response = await fetch(url, { redirect: 'error' });
	if (!response.ok) throw new Error('The converter could not be loaded.');
	return adapter(await WebAssembly.compile(await response.arrayBuffer()));
}

let ready: Promise<Convert> | undefined;

globalThis.onmessage = async ({
	data
}: MessageEvent<{
	id: number;
	operation: Operation;
	source: string;
	options?: ConversionOptions;
}>) => {
	try {
		ready ??= load();
		const convert = await ready.catch((error: unknown) => {
			ready = undefined;
			throw error;
		});
		const result = convert(data.operation, data.source, data.options);
		globalThis.postMessage({ id: data.id, result });
	} catch (error) {
		/* A trap leaves the instance unusable, so the client starts another worker. */
		globalThis.postMessage({
			id: data.id,
			trapped: error instanceof WebAssembly.RuntimeError,
			error: error instanceof Error ? error.message : 'Conversion failed'
		});
	}
};
