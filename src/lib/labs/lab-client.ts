/** Send sources to the lab worker. */
import type { LabRequest } from './lab.worker.ts';
import type { LabOutcome } from './open.ts';
import type { Reading } from './readings.ts';

/** Long enough for a large source on a slow phone, short enough to notice a run that hangs. */
const DEADLINE = 12_000;
/** How long a run that nobody waits for any more may hold up the next one. */
const PATIENCE = 800;

type Job = Omit<LabRequest, 'id'>;
interface Waiting {
	readonly job: Job;
	readonly settle: (result: unknown) => void;
}

/** One worker that runs one job. A newer job takes the place of the one that still waits. */
class Lane {
	#worker: Worker | undefined;
	#count = 0;
	#now: { id: number; since: number; settle: (result: unknown) => void } | undefined;
	#next: Waiting | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** Undefined when the job was replaced, stopped or did not finish. */
	ask(job: Job): Promise<unknown> {
		return new Promise((settle) => {
			this.#next?.settle(undefined);
			this.#next = { job, settle };
			if (!this.#now) return this.#send();
			const left = this.#now.since + PATIENCE - performance.now();
			this.#limit(Math.max(0, left));
		});
	}
	stop(): void {
		this.#next?.settle(undefined);
		this.#next = undefined;
		this.#restart();
	}
	#limit(time: number): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#restart(), time);
	}
	/** Give up on the present job and go on with the next one in a fresh worker. */
	#restart(): void {
		clearTimeout(this.#timer);
		this.#worker?.terminate();
		this.#worker = undefined;
		this.#now?.settle(undefined);
		this.#now = undefined;
		this.#send();
	}
	#send(): void {
		const next = this.#next;
		if (!next) return;
		this.#next = undefined;
		const id = (this.#count += 1);
		this.#now = { id, since: performance.now(), settle: next.settle };
		this.#limit(DEADLINE);
		(this.#worker ??= this.#start()).postMessage({ id, ...next.job } satisfies LabRequest);
	}
	#start(): Worker {
		const worker = new Worker(new URL('./lab.worker.ts', import.meta.url), {
			type: 'module',
			name: 'schemd-lab'
		});
		worker.onmessage = ({ data }: MessageEvent<{ id: number; result: unknown }>) => {
			if (data.id !== this.#now?.id) return;
			clearTimeout(this.#timer);
			this.#now.settle(data.result);
			this.#now = undefined;
			this.#send();
		};
		worker.onerror = (event) => {
			event.preventDefault();
			this.#restart();
		};
		return worker;
	}
}

export class LabRunner {
	readonly #edits = new Lane();
	/** A sweep has a worker of its own, so it never delays an edit. */
	readonly #sweeps = new Lane();
	#sweep = 0;

	open(source: string, title: string): Promise<LabOutcome | undefined> {
		return this.#edits.ask({ source, title }) as Promise<LabOutcome | undefined>;
	}
	/** One reading from each source, or undefined when the sweep was cancelled. */
	async sweep(
		sources: readonly string[],
		reading: Reading
	): Promise<(number | undefined)[] | undefined> {
		const own = (this.#sweep += 1);
		const answers: (number | undefined)[] = [];
		for (const source of sources) {
			const answer = await this.#sweeps.ask({ source, title: 'sweep', reading });
			if (own !== this.#sweep) return undefined;
			answers.push(answer as number | undefined);
		}
		return answers;
	}
	cancelSweep(): void {
		this.#sweep += 1;
		this.#sweeps.stop();
	}
	stop(): void {
		this.#edits.stop();
		this.cancelSweep();
	}
}
