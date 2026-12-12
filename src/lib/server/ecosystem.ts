/**
 * Live & offline auto-detection for companion `@schemd/*` packages.
 *
 * Mirrors `registry.ts`: reads an offline snapshot seed synchronously on cold
 * start, refreshes via stale-while-revalidate against the npm registry (both
 * scope search for newly published `@schemd/*` packages and individual
 * packuments for tracked companions), and probes `node_modules` at runtime so
 * API routes activate automatically the moment a package is installed.
 */
import { building, dev } from '$app/env';
import { dirname, join } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compareVersionsDesc } from './versions';
import { WEBSITE_CORE_VERSION } from './registry';
import ecosystemSnapshot from './ecosystem-snapshot.json' with { type: 'json' };

import {
	SCOPED_NAME,
	SEMVER,
	isRecord,
	asString,
	_extractPackumentSummary,
	type PackumentSummary,
	type EcosystemPackageSeed,
	type EcosystemCapability,
	mergePackage,
	SCOPE_SEARCH_URL,
	NPM_PACKAGE_BASE
} from '../packument';
export {
	type EcosystemPackageSeed,
	type EcosystemCapability,
	_extractPackumentSummary,
	type PackumentSummary
};

export type EcosystemPackageState = 'installed' | 'published' | 'unpublished';

export interface EcosystemPackage extends EcosystemPackageSeed {
	readonly state: EcosystemPackageState;
	readonly installedVersion: string | undefined;
	readonly updateAvailable: boolean;
	readonly discovered: boolean;
	readonly npmUrl: string;
	readonly repoUrl: string;
}

export interface CapabilityStatus {
	readonly package: string;
	readonly installed: boolean;
	readonly state: EcosystemPackageState;
	readonly installedVersion: string | undefined;
	readonly publishedVersion: string | undefined;
	readonly updateAvailable: boolean;
	readonly repoUrl: string;
	readonly npmUrl: string;
	readonly description: string;
}

export interface EcosystemCatalog {
	readonly coreVersion: string;
	readonly packages: readonly EcosystemPackage[];
	readonly capabilities: {
		readonly layout: CapabilityStatus;
		readonly json: CapabilityStatus;
		readonly circuitikz: CapabilityStatus;
		readonly mcp: CapabilityStatus;
	};
	readonly syncedAt: number;
	readonly live: boolean;
}

const REFRESH_INTERVAL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6_000;
export const KNOWN_ECOSYSTEM_PACKAGES: readonly EcosystemPackageSeed[] = (
	ecosystemSnapshot as { readonly packages: readonly EcosystemPackageSeed[] }
).packages;

// Production loads only deployment dependencies. Local development can also
// preview the built sibling packages without adding file: paths to the lockfile.
export function companionModule(name: string): string | undefined {
	if (!SCOPED_NAME.test(name)) return;
	try {
		const entry = import.meta.resolve(name);
		if (existsSync(fileURLToPath(entry))) return entry;
	} catch {
		/* Not installed in this deployment. */
	}
	if (!dev || building || !['@schemd/layout', '@schemd/json', '@schemd/circuitikz'].includes(name))
		return;
	const root = join(process.cwd(), '..', name.slice('@schemd/'.length));
	const entry = join(root, 'dist/index.js');
	if (
		existsSync(entry) &&
		JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name === name
	)
		return pathToFileURL(entry).href;
}

/** Check whether a scoped `@schemd/*` package is installed in `node_modules`. */
export function probeInstalledVersion(packageName: string): string | undefined {
	if (packageName === '@schemd/core') return WEBSITE_CORE_VERSION;
	if (!SCOPED_NAME.test(packageName)) return undefined;

	try {
		const entry = companionModule(packageName);
		if (!entry) return undefined;
		let directory = dirname(fileURLToPath(entry));
		let manifest: unknown;
		while (directory !== dirname(directory)) {
			const path = join(directory, 'package.json');
			if (existsSync(path)) {
				manifest = JSON.parse(readFileSync(path, 'utf8'));
				if (isRecord(manifest) && manifest.name === packageName) break;
			}
			directory = dirname(directory);
		}
		if (!isRecord(manifest) || manifest.name !== packageName) return undefined;
		const version = isRecord(manifest) ? asString(manifest['version']) : undefined;
		const valid = version && SEMVER.test(version) ? version : undefined;

		return valid;
	} catch {
		return undefined;
	}
}

/** Extract valid `@schemd/*` package names from npm's `/-/v1/search` payload. */
export function _discoverScopePackageNames(payload: unknown): readonly string[] {
	if (!isRecord(payload) || !Array.isArray(payload['objects'])) return [];
	const names = new Set<string>();
	for (const entry of payload['objects']) {
		if (!isRecord(entry) || !isRecord(entry['package'])) continue;
		const name = asString(entry['package']['name']);
		if (name && SCOPED_NAME.test(name)) names.add(name);
	}
	return [...names].sort();
}

function isNewerVersion(candidate: string | undefined, installed: string | undefined): boolean {
	if (!candidate || !installed) return false;
	return compareVersionsDesc(candidate, installed) < 0;
}

/** Merge known seeds, live npm packuments, and local installed versions. */
export function _mergeEcosystemPackages(
	seeds: readonly EcosystemPackageSeed[],
	liveByName: ReadonlyMap<string, PackumentSummary>,
	installedOf: (name: string) => string | undefined = probeInstalledVersion
): readonly EcosystemPackage[] {
	const seedByName = new Map(seeds.map((entry) => [entry.name, entry]));
	const orderedNames = [
		...seeds.map((entry) => entry.name),
		...[...liveByName.keys()].filter((name) => !seedByName.has(name)).sort()
	];
	return orderedNames.map((name) => {
		const seed = seedByName.get(name);
		const live = liveByName.get(name);
		const pkg = mergePackage(name, seed, live);
		const { repo, published, latest } = pkg;
		const installedVersion = installedOf(name);
		const state: EcosystemPackageState =
			installedVersion !== undefined ? 'installed' : published ? 'published' : 'unpublished';
		return {
			...pkg,
			state,
			installedVersion,
			updateAvailable: isNewerVersion(latest, installedVersion),
			discovered: seed === undefined,
			npmUrl: `https://www.npmjs.com/package/${name}`,
			repoUrl: `https://github.com/${repo}`
		};
	});
}

function capabilityEntry(
	packages: readonly EcosystemPackage[],
	name: string,
	fallbackSlug: string
): CapabilityStatus {
	const pkg = packages.find((entry) => entry.name === name);
	if (pkg) {
		return {
			package: pkg.name,
			installed: pkg.installedVersion !== undefined,
			state: pkg.state,
			installedVersion: pkg.installedVersion,
			publishedVersion: pkg.latest,
			updateAvailable: pkg.updateAvailable,
			repoUrl: pkg.repoUrl,
			npmUrl: pkg.npmUrl,
			description: pkg.description
		};
	}
	return {
		package: name,
		installed: false,
		state: 'unpublished',
		installedVersion: undefined,
		publishedVersion: undefined,
		updateAvailable: false,
		repoUrl: `https://github.com/schemd/${fallbackSlug}`,
		npmUrl: `https://www.npmjs.com/package/${name}`,
		description: `Companion package ${name}.`
	};
}

function buildCatalog(
	packages: readonly EcosystemPackage[],
	syncedAt: number,
	live: boolean
): EcosystemCatalog {
	return {
		coreVersion: WEBSITE_CORE_VERSION,
		packages,
		capabilities: {
			layout: capabilityEntry(packages, '@schemd/layout', 'layout'),
			json: capabilityEntry(packages, '@schemd/json', 'json'),
			circuitikz: capabilityEntry(packages, '@schemd/circuitikz', 'circuitikz'),
			mcp: capabilityEntry(packages, '@schemd/mcp', 'mcp')
		},
		syncedAt,
		live
	};
}

type JsonFetcher = (url: string) => Promise<{ status: number; body: unknown }>;

async function fetchNpmJson(url: string): Promise<{ status: number; body: unknown }> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(url, {
			signal: controller.signal,
			headers: { accept: 'application/json' }
		});
		if (response.status === 404) return { status: 404, body: undefined };
		if (!response.ok) return { status: response.status, body: undefined };
		return { status: response.status, body: (await response.json()) as unknown };
	} finally {
		clearTimeout(timer);
	}
}

export function _createEcosystemStore(
	fetcher: JsonFetcher,
	now: () => number = Date.now,
	installedOf: (name: string) => string | undefined = probeInstalledVersion,
	seeds: readonly EcosystemPackageSeed[] = KNOWN_ECOSYSTEM_PACKAGES
): { read: () => EcosystemCatalog } {
	let snapshot = buildCatalog(_mergeEcosystemPackages(seeds, new Map(), installedOf), 0, false);
	let refreshInFlight: Promise<void> | undefined;
	let lastAttemptAt: number | undefined;
	const liveByName = new Map<string, PackumentSummary>();

	async function refresh(): Promise<void> {
		lastAttemptAt = now();
		try {
			const search = await fetcher(SCOPE_SEARCH_URL).catch(() => ({
				status: 0,
				body: undefined
			}));
			const discovered = search.status === 200 ? _discoverScopePackageNames(search.body) : [];
			const targets = [
				...new Set([...seeds.map((entry) => entry.name), ...liveByName.keys(), ...discovered])
			];
			const settled = await Promise.all(
				targets.map(async (name) => {
					const encoded = encodeURIComponent(name);
					const res = await fetcher(`${NPM_PACKAGE_BASE}${encoded}`).catch(() => ({
						status: 0,
						body: undefined
					}));
					return { name, res };
				})
			);
			const anyReachable =
				search.status === 200 ||
				settled.some(({ res }) => res.status === 200 || res.status === 404);
			if (!anyReachable) return;
			for (const { name, res } of settled) {
				if (res.status === 404) liveByName.delete(name);
				if (res.status !== 200) continue;
				const summary = _extractPackumentSummary(name, res.body);
				if (summary) liveByName.set(name, summary);
			}
			snapshot = buildCatalog(_mergeEcosystemPackages(seeds, liveByName, installedOf), now(), true);
		} catch {
			/* Retain previous or seeded catalog. */
		}
	}

	return {
		read(): EcosystemCatalog {
			const stale = lastAttemptAt === undefined || now() - lastAttemptAt > REFRESH_INTERVAL_MS;
			if (stale && !refreshInFlight) {
				refreshInFlight = refresh().finally(() => {
					refreshInFlight = undefined;
				});
			}
			return snapshot;
		}
	};
}

const SEED_CATALOG = buildCatalog(
	_mergeEcosystemPackages(KNOWN_ECOSYSTEM_PACKAGES, new Map()),
	0,
	false
);
const ecosystemStore = _createEcosystemStore(fetchNpmJson);

/** Return the `@schemd/*` ecosystem catalog without blocking on registry I/O. */
export async function getEcosystem(): Promise<EcosystemCatalog> {
	if (building || process.env.SCHEMD_REGISTRY_OFFLINE === '1') return SEED_CATALOG;
	return ecosystemStore.read();
}
