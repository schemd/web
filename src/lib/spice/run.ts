/** One lazy worker for the locally installed SPICE adapter. The deck never leaves the page. */
import type { Conversion, Settings } from './convert';

const DEADLINE_MS = 5_000;
const EXPORT: Settings = { reverse: false, strict: true, models: false, lt: false };
let worker: Worker | undefined;
let sequence = 0;

export function exportSpice(source: string, sha: string): Promise<Conversion> {
	const id = ++sequence;
	return new Promise((resolve, reject) => {
		worker ??= new Worker(new URL('./adapter.worker.ts', import.meta.url), { type: 'module' });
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
			reject(new Error('The local converter could not start.'));
		};
		const receive = ({
			data
		}: MessageEvent<{ id: number; result?: Conversion; error?: string; fatal?: boolean }>) => {
			if (data.id !== id) return;
			finish(Boolean(data.fatal));
			if (data.result) resolve(data.result);
			else reject(new Error(data.error ?? 'No output.'));
		};
		const timer = setTimeout(() => {
			finish(true);
			reject(new Error('Conversion timed out. Try a smaller circuit.'));
		}, DEADLINE_MS);
		current.addEventListener('message', receive);
		current.addEventListener('error', broken);
		current.postMessage({ id, sha, source, settings: EXPORT });
	});
}
