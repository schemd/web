import { describe, expect, it } from 'vitest';
import { changelogEntry, crateDownloads, readCrate, type CrateSeed } from './crate-releases';
import {
	_createCrateHistory,
	_createCrateStore,
	_serialize,
	crateInUse,
	getCrates
} from './crates';

const seed: CrateSeed = {
	name: 'schemd-spice',
	slug: 'spice',
	changelog: 'crates/schemd-spice/CHANGELOG.md',
	tag: 'spice-v',
	history: [{ version: '0.1.0', notes: 'First.', peers: [] }]
};
const versions = [
	{ num: '0.1.0', created_at: '2026-12-21T03:28:38Z', crate_size: 10, rust_version: '1.85' },
	{ num: '0.10.0', created_at: '2026-12-26T00:00:00Z', crate_size: 30, rust_version: '1.88' },
	{ num: '0.9.0', crate_size: 20 },
	{ num: '0.11.0', yanked: true },
	{ num: '1.0.0-rc.1' }
];
const answers = (asked: string[]) => async (url: string) => {
	asked.push(url.split('/crates/')[1]!);
	if (url.endsWith('/dependencies'))
		return {
			dependencies: [
				{ crate_id: 'schemd-core', req: '^0.2.1', kind: 'normal' },
				{ crate_id: 'proptest', req: '^1', kind: 'dev' }
			]
		};
	return { crate: { name: 'schemd-spice' }, versions };
};

describe('crate releases', () => {
	it('reads stable versions that are not yanked, newest first', async () => {
		const asked: string[] = [];
		const crate = await readCrate(seed, answers(asked));
		expect(crate.latest).toBe('0.10.0');
		expect(crate.history?.map((r) => r.version)).toEqual(['0.10.0', '0.9.0', '0.1.0']);
		expect(crate.history?.[0]).toMatchObject({
			rust: '1.88',
			downloadSize: 30,
			peers: [{ name: 'schemd-core', range: '^0.2.1', automatic: true }]
		});
		/* A version that is already stored keeps its notes, and its dependencies are not read again. */
		expect(crate.history?.at(-1)?.notes).toBe('First.');
		expect(asked).toEqual([
			'schemd-spice',
			'schemd-spice/0.10.0/dependencies',
			'schemd-spice/0.9.0/dependencies'
		]);
	});

	it('refuses an answer about another crate', async () => {
		await expect(
			readCrate(seed, async () => ({ crate: { name: 'other' }, versions }))
		).rejects.toThrow('schemd-spice');
	});

	it('answers from the stored file first and keeps it when crates.io cannot be reached', async () => {
		let at = 0;
		let up = false;
		const read = answers([]);
		const store = _createCrateStore(
			async (url) => {
				if (!up) throw new Error('down');
				return read(url);
			},
			() => at,
			[seed]
		);
		const settle = () => new Promise((done) => setTimeout(done, 5));
		expect(store.read()[0]?.latest).toBeUndefined();
		await settle();
		expect(store.read()).toEqual([seed]);
		up = true;
		at = 11 * 60_000;
		store.read();
		await settle();
		expect(store.read()[0]?.latest).toBe('0.10.0');
	});

	it('finds the notes of one version', () => {
		const text =
			'# Changelog\n\n## [0.2.0] - 2026-12-25\n\nNew.\n\n### Added\n\n- A\n\n## [0.1.0]\n\nOld.\n';
		expect(changelogEntry(text, '0.2.0')).toBe('New.\n\n### Added\n\n- A');
		expect(changelogEntry(text, '0.1.0')).toBe('Old.');
		expect(changelogEntry(text, '0.2')).toBeUndefined();
	});

	it('adds the versions of a day together and fills the days without downloads', () => {
		expect(
			crateDownloads({
				version_downloads: [
					{ date: '2026-12-23', downloads: 2 },
					{ date: '2026-12-21', downloads: 1 },
					{ date: '2026-12-23', downloads: 3 },
					{ date: 'never', downloads: 9 },
					{ date: '2026-99-99', downloads: 9 },
					{ date: '2026-02-31', downloads: 9 },
					{ date: '2026-12-22', downloads: Number.POSITIVE_INFINITY }
				],
				meta: { extra_downloads: [{ date: '2026-12-21', downloads: 4 }] }
			})
		).toEqual([
			{ day: '2026-12-21', downloads: 5 },
			{ day: '2026-12-22', downloads: 0 },
			{ day: '2026-12-23', downloads: 5 }
		]);
		expect(crateDownloads({ version_downloads: null })).toEqual([]);
	});

	it('serializes concurrent crates.io requests to one in flight at a time', async () => {
		let inFlight = 0;
		let peak = 0;
		const serialized = _serialize(async (id: string) => {
			inFlight += 1;
			peak = Math.max(peak, inFlight);
			await new Promise((done) => setTimeout(done, 5));
			inFlight -= 1;
			return id;
		});
		const results = await Promise.all([serialized('a'), serialized('b'), serialized('c')]);
		expect(results).toEqual(['a', 'b', 'c']);
		expect(peak).toBe(1);
	});

	it('keeps the last good download series on transient failure and retries after backoff', async () => {
		let at = 0;
		let fail = false;
		let calls = 0;
		const history = _createCrateHistory(
			async () => {
				calls += 1;
				if (fail) throw new Error('down');
				return { version_downloads: [{ date: '2026-12-23', downloads: calls * 10 }] };
			},
			() => at,
			[seed]
		);
		expect(await history('schemd-spice')).toEqual([{ day: '2026-12-23', downloads: 10 }]);
		at = 11 * 60_000;
		fail = true;
		/* Failure preserves the last good series instead of wiping it to []. */
		expect(await history('schemd-spice')).toEqual([{ day: '2026-12-23', downloads: 10 }]);
		/* Retries after the 60 s backoff rather than waiting a full 10 minutes. */
		fail = false;
		at += 61_000;
		expect(await history('schemd-spice')).toEqual([{ day: '2026-12-23', downloads: 30 }]);
	});

	it('stores each crate with the release these pages run and its notes', () => {
		expect(getCrates().map((crate) => crate.slug)).toEqual(['core-rs', 'spice', 'kicad']);
		for (const crate of getCrates()) {
			const used = crate.history?.find((r) => r.version === crateInUse(crate.name));
			expect(used?.notes, crate.name).toBeTruthy();
		}
	});
});
