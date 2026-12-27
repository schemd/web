import { valid, rcompare } from 'semver';
export function stable(version: string) {
	return /^\d+\.\d+\.\d+$/.test(version) && !!valid(version);
}
export interface PackageRelease {
	version: string;
	publishedAt?: string;
	unpackedSize?: number;
	/** Bytes of the compressed package. crates.io gives no unpacked size. */
	downloadSize?: number;
	/** Oldest Rust version that builds the crate. */
	rust?: string;
	notes?: string;
	/** `automatic`: the package manager installs it, so a reader does not have to choose it. */
	peers: { name: string; range: string; optional: boolean; automatic?: boolean }[];
}
export interface PackumentSummary {
	readonly name: string;
	readonly latest: string;
	readonly publishedAt?: string;
	readonly description?: string;
	readonly unpackedSize?: number;
	readonly fileCount?: number;
	readonly peerCoreRange?: string;
	readonly repo?: string;
	readonly history?: readonly PackageRelease[];
	readonly releaseCount: number;
}

export const SCOPED_NAME = /^@schemd\/([a-z0-9][a-z0-9._-]*)$/;
export const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

export function asString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function repoFromUrl(raw: string | undefined, fallbackSlug: string): string {
	if (!raw) return `schemd/${fallbackSlug}`;
	const match = /github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?(?:[#?/]|$)/i.exec(
		raw
	);
	return match?.[1] ?? `schemd/${fallbackSlug}`;
}

/** Extract release metadata from one npm packument response. */
export function _extractPackumentSummary(
	name: string,
	payload: unknown
): PackumentSummary | undefined {
	const slug = SCOPED_NAME.exec(name)?.[1];
	if (!slug || !isRecord(payload)) return undefined;
	const versions = isRecord(payload['versions']) ? payload['versions'] : undefined;
	const distTags = isRecord(payload['dist-tags']) ? payload['dist-tags'] : undefined;
	const time = isRecord(payload['time']) ? payload['time'] : undefined;
	const versionKeys = versions ? Object.keys(versions).filter(stable).sort(rcompare) : [];
	const taggedLatest = asString(distTags?.['latest']);
	const latest =
		taggedLatest && versionKeys.includes(taggedLatest)
			? taggedLatest
			: (versionKeys[0] ?? undefined);
	if (!latest) return undefined;
	const latestMeta = versions && isRecord(versions[latest]) ? versions[latest] : undefined;
	const dist = latestMeta && isRecord(latestMeta['dist']) ? latestMeta['dist'] : undefined;
	const peers =
		latestMeta && isRecord(latestMeta['peerDependencies'])
			? latestMeta['peerDependencies']
			: undefined;
	const repoField = latestMeta?.['repository'] ?? payload['repository'];
	const repoUrl =
		typeof repoField === 'string'
			? repoField
			: isRecord(repoField)
				? asString(repoField['url'])
				: undefined;
	const publishedAt = time ? asString(time[latest]) : undefined;
	const description = asString(latestMeta?.['description']) ?? asString(payload['description']);
	const unpackedSize = asNumber(dist?.['unpackedSize']);
	const fileCount = asNumber(dist?.['fileCount']);
	const peerCoreRange = asString(peers?.['@schemd/core']);
	return {
		name,
		latest,
		...(publishedAt ? { publishedAt } : {}),
		...(description ? { description } : {}),
		...(unpackedSize === undefined ? {} : { unpackedSize }),
		...(fileCount === undefined ? {} : { fileCount }),
		...(peerCoreRange ? { peerCoreRange } : {}),
		repo: repoFromUrl(repoUrl, slug),
		releaseCount: versionKeys.length,
		...(slug === 'core'
			? {}
			: {
					history: versionKeys.map((version) => {
						const meta = versions?.[version];
						const record = isRecord(meta) ? meta : {};
						const dist = isRecord(record.dist) ? record.dist : {};
						const deps = isRecord(record.peerDependencies) ? record.peerDependencies : {};
						const flags = isRecord(record.peerDependenciesMeta) ? record.peerDependenciesMeta : {};
						const peers = Object.entries(deps).flatMap(([name, range]) => {
							const flag = flags[name];
							return SCOPED_NAME.test(name) && typeof range === 'string'
								? [{ name, range, optional: isRecord(flag) && flag.optional === true }]
								: [];
						});
						return {
							version,
							publishedAt: asString(time?.[version]),
							unpackedSize: asNumber(dist.unpackedSize),
							peers
						};
					})
				})
	};
}

export type EcosystemCapability = 'compile' | 'layout' | 'json' | 'circuitikz' | 'mcp' | 'other';
export interface EcosystemPackageSeed {
	readonly name: string;
	readonly slug: string;
	readonly repo: string;
	readonly capability: EcosystemCapability;
	readonly autoAdopt: boolean;
	readonly published: boolean;
	readonly latest?: string;
	readonly publishedAt?: string;
	readonly unpackedSize?: number;
	readonly fileCount?: number;
	readonly peerCoreRange?: string;
	readonly history?: readonly PackageRelease[];
	readonly releaseCount?: number;
	readonly description: string;
}

export const SCOPE_SEARCH_URL = 'https://registry.npmjs.org/-/v1/search?text=scope:schemd&size=50';
export const NPM_PACKAGE_BASE = 'https://registry.npmjs.org/';
function inferCapability(slug: string): EcosystemCapability {
	if (slug === 'core') return 'compile';
	if (slug === 'layout' || slug === 'json' || slug === 'circuitikz' || slug === 'mcp') return slug;
	return 'other';
}

/** Keep publication, opt-in and historical notes identical on live and offline paths. */
export function mergePackage(
	name: string,
	seed: EcosystemPackageSeed | undefined,
	summary: PackumentSummary | undefined
): EcosystemPackageSeed {
	const slug = seed?.slug ?? SCOPED_NAME.exec(name)?.[1] ?? name;
	if (!summary) {
		return (
			seed ?? {
				name,
				slug,
				repo: `schemd/${slug}`,
				capability: inferCapability(slug),
				autoAdopt: false,
				published: false,
				description: `Companion package ${name}.`
			}
		);
	}
	return {
		...summary,
		slug,
		repo: summary.repo ?? seed?.repo ?? 'schemd/' + slug,
		capability: seed?.capability ?? inferCapability(slug),
		autoAdopt: seed?.autoAdopt ?? false,
		published: true,
		description: summary.description ?? seed?.description ?? name,
		history: summary.history?.map((r) => ({
			...r,
			notes: seed?.history?.find((old) => old.version === r.version)?.notes
		}))
	};
}
