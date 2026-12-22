import { adapter, type Settings } from './convert';
async function load(sha: string) {
	if (!/^[a-f0-9]{64}$/.test(sha)) throw Error('Invalid module ID');
	const response = await fetch('/compilers/local/' + sha + '.wasm', { redirect: 'error' });
	if (!response.ok) throw Error('Local module unavailable');
	const bytes = await response.arrayBuffer();
	const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');
	if (digest !== sha) throw Error('SPICE module checksum mismatch');
	return adapter(await WebAssembly.compile(bytes));
}
let ready: ReturnType<typeof load> | undefined;
let readySha = '';
globalThis.onmessage = async ({
	data
}: MessageEvent<{ id: number; sha: string; source: string; settings: Settings }>) => {
	try {
		if (!ready || readySha !== data.sha) {
			readySha = data.sha;
			ready = load(data.sha).catch((error) => {
				ready = undefined;
				readySha = '';
				throw error;
			});
		}
		const convert = await ready;
		globalThis.postMessage({ id: data.id, result: convert(data.source, data.settings) });
	} catch (e) {
		globalThis.postMessage({
			id: data.id,
			fatal: e instanceof WebAssembly.RuntimeError,
			error: e instanceof Error ? e.message : 'Conversion failed'
		});
	}
};
