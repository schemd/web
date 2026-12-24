import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Measurement } from './measure.ts';

/** A worker that answers only when the test says so. */
class Slow {
	static made: Slow[] = [];
	onmessage: ((event: { data: unknown }) => void) | null = null;
	onerror: (() => void) | null = null;
	stopped = false;
	decks: string[] = [];
	constructor() {
		Slow.made.push(this);
	}
	postMessage(deck: string) {
		this.decks.push(deck);
	}
	terminate() {
		this.stopped = true;
	}
}
const answer: Measurement = { kind: 'none', reason: 'done' };

describe('measuring in a worker', () => {
	let measureDeck: typeof import('./measure-client.ts').measureDeck;
	beforeEach(async () => {
		Slow.made = [];
		vi.useFakeTimers();
		vi.stubGlobal('Worker', Slow);
		vi.resetModules();
		({ measureDeck } = await import('./measure-client.ts'));
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it('stops an older sweep, so its answer can never arrive after a newer one', async () => {
		const older = new AbortController();
		const first = measureDeck('old', older.signal);
		const late = Slow.made[0]!.onmessage;
		older.abort();
		const second = measureDeck('new', new AbortController().signal);
		expect(await first).toBeUndefined();
		expect(Slow.made.map((worker) => worker.stopped)).toEqual([true, false]);
		late?.({ data: { kind: 'none', reason: 'late' } });
		Slow.made[1]!.onmessage?.({ data: answer });
		expect(await second).toBe(answer);
	});
	it('uses a finished worker again', async () => {
		for (const deck of ['a', 'b']) {
			const made = measureDeck(deck, new AbortController().signal);
			Slow.made[0]!.onmessage?.({ data: answer });
			expect(await made).toBe(answer);
		}
		expect(Slow.made).toHaveLength(1);
		expect(Slow.made[0]!.decks).toEqual(['a', 'b']);
	});
	it('gives up on a sweep that takes too long', async () => {
		const made = measureDeck('big', new AbortController().signal);
		vi.advanceTimersByTime(60_000);
		expect(await made).toMatchObject({ kind: 'none' });
		expect(Slow.made[0]!.stopped).toBe(true);
	});
	it('does not start for a request that is already over', async () => {
		expect(await measureDeck('x', AbortSignal.abort())).toBeUndefined();
		expect(Slow.made).toHaveLength(0);
	});
});
