/** Send a source to the lab worker. A newer request replaces one that has not come back. */
import type { LabOutcome } from './open.ts';
import type { Reading } from './readings.ts';
import type { LabRequest } from './lab.worker.ts';

/** Long enough for a large source on a slow phone, short enough to notice a run that hangs. */
const DEADLINE = 12_000;

export class LabRunner {
	#worker: Worker | undefined;
	#count = 0;
	#waiting = new Map<number, (result: unknown) => void>();

	#start(): Worker {
		if (this.#worker) return this.#worker;
		const worker = new Worker(new URL('./lab.worker.ts', import.meta.url), {
			type: 'module',
			name: 'schemd-lab'
		});
		worker.onmessage = ({ data }: MessageEvent<{ id: number; result: unknown }>) => {
			this.#waiting.get(data.id)?.(data.result);
			this.#waiting.delete(data.id);
		};
		worker.onerror = (event) => {
			event.preventDefault();
			this.stop();
		};
		return (this.#worker = worker);
	}
	#ask(request: DistributiveOmit<LabRequest, 'id'>): Promise<unknown> {
		const id = (this.#count += 1);
		return new Promise((resolve) => {
			const timer = setTimeout(() => this.stop(), DEADLINE);
			this.#waiting.set(id, (result) => {
				clearTimeout(timer);
				resolve(result);
			});
			this.#start().postMessage({ id, ...request });
		});
	}
	/** Undefined when the worker could not answer. */
	open(source: string, title: string): Promise<LabOutcome | undefined> {
		return this.#ask({ source, title }) as Promise<LabOutcome | undefined>;
	}
	async sweep(sources: readonly string[], reading: Reading) {
		return (await this.#ask({ sources, reading })) as (number | undefined)[] | undefined;
	}
	/** End the worker. The next request starts a new one. */
	stop(): void {
		this.#worker?.terminate();
		this.#worker = undefined;
		for (const settle of this.#waiting.values()) settle(undefined);
		this.#waiting.clear();
	}
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
