/**
 * Discover and sync published `@schemd/*` ecosystem packages from npm.
 *
 * Queries npm's scope search (`scope:schemd`) plus individual packuments for
 * tracked companion packages (`@schemd/layout`, `@schemd/json`,
 * `@schemd/circuitikz`, `@schemd/mcp`, and `@schemd/core`). Regenerates
 * `src/lib/server/ecosystem-snapshot.json` and, with `--adopt`, installs newly
 * published or updated companion packages whose `@schemd/core` peer range
 * accepts the website's currently installed compiler.
 *
 * Usage:
 *   bun scripts/sync-ecosystem.ts [--check] [--adopt] [--package @schemd/layout] [--json]
 */
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface SnapshotPackage {
	readonly name: string;
	readonly slug: string;
	readonly repo: string;
	readonly capability: 'compile' | 'layout' | 'json' | 'circuitikz' | 'mcp' | 'other';
	readonly autoAdopt: boolean;
	readonly published: boolean;
	readonly latest?: string;
	readonly publishedAt?: string;
	readonly unpackedSize?: number;
	readonly fileCount?: number;
	readonly peerCoreRange?: string;
	readonly releaseCount?: number;
	readonly description: string;
}

export interface EcosystemSnapshotFile {
	readonly source: string;
	readonly packages: readonly SnapshotPackage[];
}

export interface AdoptionPlanItem {
	readonly name: string;
	readonly from: string | undefined;
	readonly to: string;
	readonly peerCoreRange: string | undefined;
}

const SCOPE_SEARCH_URL = 'https://registry.npmjs.org/-/v1/search?text=scope:schemd&size=50';
const NPM_PACKAGE_BASE = 'https://registry.npmjs.org/';
const SNAPSHOT_PATH = join(process.cwd(), 'src/lib/server/ecosystem-snapshot.json');
const PACKAGE_JSON_PATH = join(process.cwd(), 'package.json');
const FETCH_TIMEOUT_MS = 15_000;
const SCOPED_NAME = /^@schemd\/([a-z0-9][a-z0-9._-]*)$/;
const STABLE_SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

function parseStable(version: string): readonly [number, number, number] | undefined {
	const match = STABLE_SEMVER.exec(version.trim());
	if (!match) return undefined;
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareStable(a: string, b: string): number {
	const left = parseStable(a);
	const right = parseStable(b);
	if (!left || !right) return a.localeCompare(b);
	for (let i = 0; i < 3; i += 1) {
		if (left[i]! !== right[i]!) return left[i]! - right[i]!;
	}
	return 0;
}

/**
 * Match the companion peer range using the package manager’s semver implementation.
 */
export function satisfiesCorePeer(installedCore: string, peerRange: string | undefined): boolean {
	return !peerRange || Bun.semver.satisfies(installedCore, peerRange);
}

/** Decide which newly published or updated companion packages to install automatically. */
export function planAdoptions(
	packages: readonly SnapshotPackage[],
	dependencies: Readonly<Record<string, string>>,
	installedCore: string,
	onlyPackage?: string
): readonly AdoptionPlanItem[] {
	const plan: AdoptionPlanItem[] = [];
	for (const pkg of packages) {
		if (onlyPackage && pkg.name !== onlyPackage) continue;
		if (!['@schemd/layout', '@schemd/json', '@schemd/circuitikz'].includes(pkg.name)) continue;
		if (!pkg.autoAdopt || !pkg.published || !pkg.latest) continue;
		if (!STABLE_SEMVER.test(pkg.latest)) continue;
		if (!satisfiesCorePeer(installedCore, pkg.peerCoreRange)) continue;
		const currentSpec = dependencies[pkg.name];
		const current = currentSpec?.replace(/^[~^]/, '');
		if (current && compareStable(pkg.latest, current) <= 0) continue;
		plan.push({
			name: pkg.name,
			from: current,
			to: pkg.latest,
			peerCoreRange: pkg.peerCoreRange
		});
	}
	return plan;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function asString(value: unknown): string | undefined {
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function asNumber(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function inferCapability(slug: string): SnapshotPackage['capability'] {
	if (slug === 'core') return 'compile';
	if (slug === 'layout' || slug === 'json' || slug === 'circuitikz' || slug === 'mcp') return slug;
	return 'other';
}

function repoFromUrl(raw: string | undefined, slug: string): string {
	if (!raw) return `schemd/${slug}`;
	const match = /github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?(?:[#?/]|$)/i.exec(
		raw
	);
	return match?.[1] ?? `schemd/${slug}`;
}

async function fetchStatusJson(url: string): Promise<{ status: number; body: unknown }> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
	try {
		const response = await fetch(url, {
			signal: controller.signal,
			headers: { accept: 'application/json' }
		});
		if (response.status === 404) return { status: 404, body: undefined };
		if (!response.ok) throw new Error(`${url} responded ${response.status}`);
		return { status: response.status, body: (await response.json()) as unknown };
	} finally {
		clearTimeout(timer);
	}
}

export function buildEcosystemSnapshot(
	current: readonly SnapshotPackage[],
	discoveredNames: readonly string[],
	packuments: ReadonlyMap<string, unknown>
): EcosystemSnapshotFile {
	const byName = new Map(current.map((entry) => [entry.name, entry]));
	const orderedNames = [
		...current.map((entry) => entry.name),
		...Array.from(new Set(discoveredNames))
			.filter((name) => SCOPED_NAME.test(name) && !byName.has(name))
			.sort()
	];
	const packages: SnapshotPackage[] = orderedNames.map((name) => {
		const seed = byName.get(name);
		const slug = seed?.slug ?? SCOPED_NAME.exec(name)?.[1] ?? name;
		const payload = packuments.get(name);
		if (!isRecord(payload)) {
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
		const versions = isRecord(payload['versions']) ? payload['versions'] : undefined;
		const distTags = isRecord(payload['dist-tags']) ? payload['dist-tags'] : undefined;
		const time = isRecord(payload['time']) ? payload['time'] : undefined;
		const versionKeys = versions ? Object.keys(versions).sort((a, b) => compareStable(b, a)) : [];
		const latest = asString(distTags?.['latest']) ?? versionKeys[0];
		if (!latest) {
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
		const meta = versions && isRecord(versions[latest]) ? versions[latest] : undefined;
		const dist = meta && isRecord(meta['dist']) ? meta['dist'] : undefined;
		const peers = meta && isRecord(meta['peerDependencies']) ? meta['peerDependencies'] : undefined;
		const repoField = meta?.['repository'] ?? payload['repository'];
		const repoRaw =
			typeof repoField === 'string'
				? repoField
				: isRecord(repoField)
					? asString(repoField['url'])
					: undefined;
		const publishedAt = time ? asString(time[latest]) : undefined;
		const unpackedSize = asNumber(dist?.['unpackedSize']);
		const fileCount = asNumber(dist?.['fileCount']);
		const peerCoreRange = asString(peers?.['@schemd/core']);
		const description =
			asString(meta?.['description']) ??
			asString(payload['description']) ??
			seed?.description ??
			`Companion package ${name}.`;
		return {
			name,
			slug,
			repo: repoFromUrl(repoRaw, slug),
			capability: seed?.capability ?? inferCapability(slug),
			autoAdopt: seed?.autoAdopt ?? false,
			published: true,
			latest,
			...(publishedAt ? { publishedAt } : {}),
			...(unpackedSize === undefined ? {} : { unpackedSize }),
			...(fileCount === undefined ? {} : { fileCount }),
			...(peerCoreRange ? { peerCoreRange } : {}),
			releaseCount: Math.max(1, versionKeys.length),
			description
		};
	});
	return {
		source: 'Generated by scripts/sync-ecosystem.ts from the npm registry',
		packages
	};
}

async function main(): Promise<void> {
	const args = process.argv.slice(2);
	const checkOnly = args.includes('--check');
	const adopt = args.includes('--adopt');
	const jsonOut = args.includes('--json');
	const pkgFlagIndex = args.indexOf('--package');
	const onlyPackage = pkgFlagIndex >= 0 ? args[pkgFlagIndex + 1] : undefined;

	const currentText = await readFile(SNAPSHOT_PATH, 'utf8');
	const current = JSON.parse(currentText) as EcosystemSnapshotFile;
	const manifest = JSON.parse(await readFile(PACKAGE_JSON_PATH, 'utf8')) as {
		dependencies?: Record<string, string>;
	};
	const dependencies = manifest.dependencies ?? {};
	const installedCore = (dependencies['@schemd/core'] ?? '1.6.1').replace(/^[~^]/, '');

	const discovered: string[] = [];
	for (let offset = 0; ;) {
		const { status, body } = await fetchStatusJson(SCOPE_SEARCH_URL + '&from=' + offset);
		if (status !== 200 || !isRecord(body) || !Array.isArray(body.objects))
			throw new Error('npm scope search failed.');
		for (const item of body.objects) {
			if (!isRecord(item) || !isRecord(item.package)) continue;
			const name = asString(item.package.name);
			if (name && SCOPED_NAME.test(name)) discovered.push(name);
		}
		offset += body.objects.length;
		if (!body.objects.length || offset >= Number(body.total ?? offset)) break;
	}

	const names = [...new Set([...current.packages.map((entry) => entry.name), ...discovered])];
	const packuments = new Map<string, unknown>();
	await Promise.all(
		names.map(async (name) => {
			const result = await fetchStatusJson(`${NPM_PACKAGE_BASE}${encodeURIComponent(name)}`);
			if (result.status === 200) packuments.set(name, result.body);
			else if (result.status !== 404) throw new Error('Registry lookup failed for ' + name);
		})
	);

	const next = buildEcosystemSnapshot(current.packages, discovered, packuments);
	const nextText = `${JSON.stringify(next, null, '\t')}\n`;
	const snapshotChanged = nextText !== currentText;
	const adoptions = planAdoptions(next.packages, dependencies, installedCore, onlyPackage);

	if (checkOnly) {
		if (jsonOut) {
			console.log(JSON.stringify({ snapshotChanged, adoptions }));
		} else if (snapshotChanged || adoptions.length > 0) {
			console.error(
				`Ecosystem snapshot is stale (snapshotChanged=${snapshotChanged}, pendingAdoptions=${adoptions.length}).`
			);
		} else {
			console.info('Ecosystem snapshot is up to date.');
		}
		if (snapshotChanged || adoptions.length > 0) process.exit(1);
		return;
	}

	if (snapshotChanged) {
		await writeFile(SNAPSHOT_PATH, nextText, 'utf8');
	}

	const adopted: AdoptionPlanItem[] = [];
	if (adopt && adoptions.length > 0) {
		const specs = adoptions.map((item) => `${item.name}@${item.to}`);
		execFileSync('bun', ['add', '--exact', '--ignore-scripts', ...specs], {
			stdio: jsonOut ? 'pipe' : 'inherit'
		});
		adopted.push(...adoptions);
	}

	const newlyPublished = next.packages
		.filter((pkg) => {
			const prev = current.packages.find((entry) => entry.name === pkg.name);
			return pkg.published && (!prev || !prev.published);
		})
		.map((pkg) => `${pkg.name}@${pkg.latest}`);

	const summary = { snapshotChanged, newlyPublished, adoptions, adopted };
	if (jsonOut) {
		console.log(JSON.stringify(summary));
	} else {
		console.info(
			`Synced ${next.packages.length} @schemd/* packages · snapshotChanged=${snapshotChanged} · newlyPublished=${newlyPublished.length} · adopted=${adopted.length}`
		);
		for (const item of adopted) {
			console.info(`  adopted ${item.name}: ${item.from ?? 'none'} -> ${item.to}`);
		}
	}
}

if (import.meta.main) {
	void main();
}
