/** One lazy worker for SPICE and KiCad. The text it converts never leaves the page. */
import type { Conversion, ConversionOptions, Operation } from './adapter.ts';

export type { Conversion, ConversionOptions, Operation } from './adapter.ts';

const DEADLINE_MS = 10_000;
let worker: Worker | undefined;
let sequence = 0;

export function convertText(
	operation: Operation,
	source: string,
	options?: ConversionOptions
): Promise<Conversion> {
	const id = ++sequence;
	return new Promise((resolve, reject) => {
		worker ??= new Worker(new URL('./convert.worker.ts', import.meta.url), {
			type: 'module',
			name: 'schemd-convert'
		});
		const current = worker;
		const finish = (reset: boolean): void => {
			clearTimeout(timer);
			current.removeEventListener('message', receive);
			current.removeEventListener('error', broken);
			if (!reset) return;
			current.terminate();
			if (worker === current) worker = undefined;
		};
		const broken = (): void => {
			finish(true);
			reject(new Error('The converter could not start in this browser.'));
		};
		const receive = ({
			data
		}: MessageEvent<{ id: number; result?: Conversion; error?: string; trapped?: boolean }>) => {
			if (data.id !== id) return;
			finish(Boolean(data.trapped));
			if (data.result) resolve(data.result);
			else reject(new Error(data.error ?? 'Conversion failed'));
		};
		const timer = setTimeout(() => {
			finish(true);
			reject(new Error('Conversion took too long. Try a smaller circuit.'));
		}, DEADLINE_MS);
		current.addEventListener('message', receive);
		current.addEventListener('error', broken);
		current.postMessage({ id, operation, source, options });
	});
}
