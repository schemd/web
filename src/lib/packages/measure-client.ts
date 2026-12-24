/** Measure a deck in a worker of its own. The deck stays in the page. */
import type { Measurement } from './measure.ts';

export const MEASURE_DEADLINE_MS = 8_000;
let idle: Worker | undefined;

/**
 * Undefined when `signal` ends it first. A sweep cannot be interrupted by a message, so its worker is
 * stopped and the next deck starts at once in another one.
 */
export function measureDeck(deck: string, signal: AbortSignal): Promise<Measurement | undefined> {
	if (signal.aborted) return Promise.resolve(undefined);
	const worker =
		idle ??
		new Worker(new URL('./measure.worker.ts', import.meta.url), {
			type: 'module',
			name: 'schemd-measure'
		});
	idle = undefined;
	return new Promise((resolve) => {
		const finish = (result: Measurement | undefined, keep = false) => {
			clearTimeout(timer);
			signal.removeEventListener('abort', stop);
			worker.onmessage = worker.onerror = null;
			if (keep && !idle) idle = worker;
			else worker.terminate();
			resolve(result);
		};
		const stop = () => finish(undefined);
		const timer = setTimeout(
			() => finish({ kind: 'none', reason: 'This circuit is too large to measure here.' }),
			MEASURE_DEADLINE_MS
		);
		signal.addEventListener('abort', stop);
		worker.onmessage = ({ data }: MessageEvent<Measurement>) => finish(data, true);
		worker.onerror = () =>
			finish({ kind: 'none', reason: 'The packages could not start in this browser.' });
		worker.postMessage(deck);
	});
}
