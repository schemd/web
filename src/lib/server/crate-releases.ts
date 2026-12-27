/**
 * Releases of the Rust crates, read from crates.io.
 *
 * `scripts/sync-ecosystem.ts` stores them with their notes. The server reads the same addresses for
 * versions that are newer than the stored file.
 */
import { rcompare } from 'semver';
import { asString, isRecord, stable, type PackageRelease } from '../packument';

export interface CrateSeed {
	readonly name: string;
	readonly slug: string;
	/** Changelog in `schemd/core-rs`. */
	readonly changelog: string;
	/** What comes before the version in a release tag. */
	readonly tag: string;
	readonly latest?: string;
	readonly history?: readonly PackageRelease[];
}

export const CRATE_REPO = 'schemd/core-rs';
export const CRATES_API = 'https://crates.io/api/v1/crates/';
/** crates.io refuses requests that do not name their client. */
export const CRATES_HEADERS = {
	accept: 'application/json',
	'user-agent': 'schemd-web (https://github.com/schemd/web)'
};

/** Cargo installs these itself, so nobody has to add them. */
function dependencies(payload: unknown): PackageRelease['peers'] {
	if (!isRecord(payload) || !Array.isArray(payload.dependencies))
		throw new Error('crates.io sent no dependency list');
	return payload.dependencies.flatMap((entry) => {
		if (!isRecord(entry) || entry.kind !== 'normal') return [];
		const name = asString(entry.crate_id);
		const range = asString(entry.req);
		return name && range ? [{ name, range, optional: true, automatic: true }] : [];
	});
}

/** Read the stable releases of a crate. Dependencies of a published version never change. */
export async function readCrate(
	seed: CrateSeed,
	read: (url: string) => Promise<unknown>
): Promise<CrateSeed> {
	const payload = await read(CRATES_API + seed.name);
	if (
		!isRecord(payload) ||
		!isRecord(payload.crate) ||
		payload.crate.name !== seed.name ||
		!Array.isArray(payload.versions)
	)
		throw new Error('crates.io sent no versions of ' + seed.name);
	const history: PackageRelease[] = [];
	for (const entry of payload.versions) {
		if (!isRecord(entry) || entry.yanked === true) continue;
		const version = asString(entry.num);
		if (!version || !stable(version)) continue;
		const known = seed.history?.find((release) => release.version === version);
		history.push({
			version,
			publishedAt: asString(entry.created_at),
			downloadSize: typeof entry.crate_size === 'number' ? entry.crate_size : undefined,
			rust: asString(entry.rust_version),
			peers:
				known?.peers ??
				dependencies(await read(CRATES_API + seed.name + '/' + version + '/dependencies')),
			notes: known?.notes
		});
	}
	history.sort((a, b) => rcompare(a.version, b.version));
	return { ...seed, latest: history[0]?.version, history };
}

/** The text below a `## [x.y.z]` heading of a changelog. */
export function changelogEntry(changelog: string, version: string): string | undefined {
	const entry = changelog
		.split(/^##\s+/m)
		.slice(1)
		.find((section) => section.match(/^\[?v?(\d+\.\d+\.\d+)\]?(?:\s|$)/)?.[1] === version);
	return entry?.split('\n').slice(1).join('\n').trim().slice(0, 8000) || undefined;
}

/** Daily downloads of a crate, oldest first. A day without any is not in the answer. */
export function crateDownloads(payload: unknown): { day: string; downloads: number }[] {
	if (!isRecord(payload) || !Array.isArray(payload.version_downloads)) return [];
	const meta = isRecord(payload.meta) ? payload.meta.extra_downloads : undefined;
	const days = new Map<string, number>();
	for (const entry of [...payload.version_downloads, ...(Array.isArray(meta) ? meta : [])]) {
		if (!isRecord(entry)) continue;
		const day = asString(entry.date);
		const count = entry.downloads;
		if (
			!day ||
			!/^\d{4}-\d\d-\d\d$/.test(day) ||
			!Number.isFinite(Date.parse(day)) ||
			new Date(Date.parse(day)).toISOString().slice(0, 10) !== day ||
			typeof count !== 'number' ||
			!Number.isFinite(count) ||
			count < 0
		)
			continue;
		days.set(day, (days.get(day) ?? 0) + count);
	}
	const known = [...days.keys()].sort();
	if (!known.length) return [];
	const last = Date.parse(known.at(-1)!);
	const first = Math.max(Date.parse(known[0]!), last - 29 * 86_400_000);
	const out: { day: string; downloads: number }[] = [];
	for (let at = first; at <= last; at += 86_400_000) {
		const day = new Date(at).toISOString().slice(0, 10);
		out.push({ day, downloads: days.get(day) ?? 0 });
	}
	return out;
}
