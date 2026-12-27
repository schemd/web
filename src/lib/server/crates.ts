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
const FETCH_TIMEOUT_MS = 6_000;
const SEEDS: readonly CrateSeed[] = snapshot.crates;
const offline = () => building || process.env.SCHEMD_REGISTRY_OFFLINE === '1';

async function readJson(url: string): Promise<unknown> {
	const response = await fetch(url, {
		signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		headers: CRATES_HEADERS
	});
	if (!response.ok) throw new Error(url + ' responded ' + response.status);
	return response.json();
}

/** Answer at once and refresh behind the answer. A crate that cannot be read keeps its last state. */
export function _createCrateStore(
	read: (url: string) => Promise<unknown>,
	now: () => number = Date.now,
	seeds: readonly CrateSeed[] = SEEDS
) {
	let crates = [...seeds];
	let attempted: number | undefined;
	async function refresh(): Promise<void> {
		/* crates.io asks for no more than one request at a time. */
		for (const [index, crate] of crates.entries()) {
			try {
				const next = await readCrate(crate, read);
				if (next.latest) crates = crates.with(index, next);
			} catch {
				/* Try again after the interval. */
			}
		}
	}
	return {
		read(): readonly CrateSeed[] {
			if (attempted === undefined || now() - attempted > REFRESH_INTERVAL_MS) {
				attempted = now();
				void refresh();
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

const series = new Map<string, { expires: number; days: Promise<readonly DownloadDay[]> }>();
export async function crateHistory(name: string): Promise<readonly DownloadDay[]> {
	if (offline() || !SEEDS.some((crate) => crate.name === name)) return [];
	const cached = series.get(name);
	if (cached && cached.expires > Date.now()) return cached.days;
	const days = readJson(CRATES_API + name + '/downloads')
		.then(crateDownloads)
		.catch(() => []);
	series.set(name, { expires: Date.now() + REFRESH_INTERVAL_MS, days });
	return days;
}
