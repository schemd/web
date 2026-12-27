/** The Rust crates and their releases, from the stored file and then from crates.io. */
import { building } from '$app/env';
import converter from '#lib/convert/module.json' with { type: 'json' };
import {
	CRATES_API,
	CRATES_HEADERS,
	crateDownloads,
	readCrate,
	type CrateSeed
} from './crate-releases';
import snapshot from './ecosystem-snapshot.json' with { type: 'json' };
import type { DownloadDay } from './downloads';
import { rust } from './rust-guide';

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;
const RETRY_INTERVAL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 6_000;
const SEEDS: readonly CrateSeed[] = snapshot.crates;
const offline = () => building || process.env.SCHEMD_REGISTRY_OFFLINE === '1';

/** Serialize all crates.io requests process-wide so at most one is in flight at a time. */
export function _serialize<TArgs extends unknown[], TResult>(
	fn: (...args: TArgs) => Promise<TResult>
): (...args: TArgs) => Promise<TResult> {
	let tail: Promise<unknown> = Promise.resolve();
	return (...args: TArgs) => {
		const run = tail.then(() => fn(...args));
		tail = run.catch(() => {});
		return run;
	};
}

const readJson = _serialize(async (url: string): Promise<unknown> => {
	const response = await fetch(url, {
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		headers: CRATES_HEADERS
	});
	if (!response.ok) throw new Error(url + ' responded ' + response.status);
	return response.json();
});

/** Answer at once and refresh behind the answer. A crate that cannot be read keeps its last state. */
export function _createCrateStore(
	read: (url: string) => Promise<unknown>,
	now: () => number = Date.now,
	seeds: readonly CrateSeed[] = SEEDS
) {
	let crates = [...seeds];
	let attempted: number | undefined;
	let refreshing: Promise<void> | undefined;
	async function refresh(): Promise<void> {
		try {
			/* crates.io asks for no more than one request at a time. */
			for (const [index, crate] of crates.entries()) {
				try {
					const next = await readCrate(crate, read);
					if (next.latest) crates = crates.with(index, next);
				} catch {
					/* Try again after the interval. */
				}
			}
		} finally {
			refreshing = undefined;
		}
	}
	return {
		read(): readonly CrateSeed[] {
			if (!refreshing && (attempted === undefined || now() - attempted > REFRESH_INTERVAL_MS)) {
				attempted = now();
				refreshing = refresh();
			}
			return crates;
		}
	};
}
const store = _createCrateStore(readJson);

export const getCrates = (): readonly CrateSeed[] => (offline() ? SEEDS : store.read());

/** The version of a crate that runs in these pages. */
export const crateInUse = (name: string): string | undefined =>
	name === rust.name ? rust.version : (converter.crates as Readonly<Record<string, string>>)[name];

interface CachedHistory {
	expires: number;
	days: Promise<readonly DownloadDay[]>;
	lastGood: readonly DownloadDay[];
}

export function _createCrateHistory(
	read: (url: string) => Promise<unknown>,
	now: () => number = Date.now,
	seeds: readonly CrateSeed[] = SEEDS
) {
	const series = new Map<string, CachedHistory>();
	return async function history(name: string): Promise<readonly DownloadDay[]> {
		if (!seeds.some((crate) => crate.name === name)) return [];
		const cached = series.get(name);
		if (cached && cached.expires > now()) return cached.days;
		const previous = cached?.lastGood ?? [];
		const entry: CachedHistory = {
			expires: now() + REFRESH_INTERVAL_MS,
			lastGood: previous,
			days: Promise.resolve(previous)
		};
		entry.days = read(CRATES_API + name + '/downloads')
			.then((payload) => {
				const parsed = crateDownloads(payload);
				entry.lastGood = parsed;
				return parsed;
			})
			.catch(() => {
				/* Keep the last good series and retry sooner than the normal cache window. */
				entry.expires = now() + RETRY_INTERVAL_MS;
				return previous;
			});
		series.set(name, entry);
		return entry.days;
	};
}
const history = _createCrateHistory(readJson);

export async function crateHistory(name: string): Promise<readonly DownloadDay[]> {
	if (offline()) return [];
	return history(name);
}
