import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import previous from '../src/lib/compilers/browser-snapshot.json' with { type: 'json' };
import { writeFile, mkdir, readFile, unlink } from 'node:fs/promises';
import { isRecord } from '../src/lib/packument';
import { parsePort, type Port } from '../src/lib/ports';

async function read(url: string): Promise<unknown> {
	const response = await fetch(url, {
		signal: AbortSignal.timeout(12000),
		headers: { 'User-Agent': 'schemd-web (https://github.com/schemd/web)' }
	});
	if (response.status === 404) return;
	if (!response.ok) throw Error(url + ' returned ' + response.status);
	return response.json();
}

export async function discoverPorts(get = read) {
	const results: Port[] = [];
	for (let page = 1; ; page++) {
		const repos = await get(
			'https://api.github.com/orgs/schemd/repos?type=public&per_page=100&page=' + page
		);
		if (!Array.isArray(repos)) throw Error('Repository search failed');
		for (const repo of repos) {
			if (
				!isRecord(repo) ||
				!Array.isArray(repo.topics) ||
				!repo.topics.includes('schemd-core') ||
				repo.archived ||
				repo.fork
			)
				continue;
			const id = repo.full_name;
			if (typeof id !== 'string' || !/^schemd\/[a-z0-9][a-z0-9_-]*$/.test(id)) continue;
			const release = await get('https://api.github.com/repos/' + id + '/releases/latest');
			if (!release) continue;
			if (
				!isRecord(release) ||
				typeof release.tag_name !== 'string' ||
				!/^v\d+\.\d+\.\d+$/.test(release.tag_name)
			)
				throw Error('Expected a stable release tag for ' + id);
			const tag = release.tag_name;
			const port = parsePort(
				id,
				tag,
				await get('https://raw.githubusercontent.com/' + id + '/' + tag + '/schemd-core.json')
			);
			if (!port) throw Error('Invalid compiler manifest for ' + id);
			const payload = await get(
				port.language === 'Rust'
					? 'https://crates.io/api/v1/crates/' + port.name + '/' + port.version
					: 'https://proxy.golang.org/' + port.name + '/@v/' + tag + '.info'
			);
			if (
				!isRecord(payload) ||
				(port.language === 'Rust'
					? !isRecord(payload.version) ||
						payload.version.crate !== port.name ||
						payload.version.num !== port.version ||
						payload.version.yanked !== false ||
						typeof payload.version.repository !== 'string' ||
						payload.version.repository.replace(/(?:\.git)?\/?$/, '') !== 'https://github.com/' + id
					: payload.Version !== tag)
			)
				throw Error('Unconfirmed registry release for ' + id);
			results.push(port);
		}
		if (repos.length < 100) break;
	}
	return results.sort((a, b) => a.repo.localeCompare(b.repo));
}

export function browserManifest(port: Port, raw: unknown) {
	if (
		!isRecord(raw) ||
		raw.schema !== 1 ||
		raw.abi !== 1 ||
		raw.version !== port.version ||
		raw.core !== port.core ||
		raw.digest !== port.digest ||
		raw.artifact !== 'schemd_browser.wasm' ||
		typeof raw.bytes !== 'number' ||
		!Number.isSafeInteger(raw.bytes) ||
		raw.bytes < 8 ||
		raw.bytes > 600 * 1024 ||
		typeof raw.sha256 !== 'string' ||
		!/^[0-9a-f]{64}$/.test(raw.sha256)
	)
		throw Error('Invalid browser release for ' + port.repo);
	return {
		schema: 1,
		abi: 1,
		version: port.version,
		core: port.core,
		digest: port.digest,
		artifact: raw.artifact,
		bytes: raw.bytes,
		sha256: raw.sha256,
		language: port.language,
		repo: port.repo
	};
}
async function download(url: string, size: number) {
	const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
	if (!response.ok || !response.body) throw Error('Missing release artifact ' + url);
	const bytes = new Uint8Array(size);
	let offset = 0;
	for await (const chunk of response.body) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	if (offset !== size) throw Error('Incorrect release length');
	return bytes;
}
const pathFor = (hash: string) => {
	if (!/^[0-9a-f]{64}$/.test(hash)) throw Error('Invalid release hash');
	return 'static/compilers/' + hash + '.wasm';
};
export async function browserAsset(port: Port, get = read, binary = download) {
	// v0.2.0 predates browser releases. Never carry that asset across a version change.
	const bootstrap = previous.find(
		(r) =>
			r.repo === 'schemd/core-rs' &&
			r.repo === port.repo &&
			r.version === '0.2.0' &&
			port.version === r.version
	);
	if (!port.browser && !bootstrap) return;
	const base = 'https://github.com/' + port.repo + '/releases/download/v' + port.version + '/';
	const runtime = browserManifest(
		port,
		port.browser ? await get(base + port.browser.manifest) : bootstrap
	);
	const bytes = port.browser
		? await binary(base + runtime.artifact, runtime.bytes)
		: await readFile(pathFor(runtime.sha256));
	if (
		bytes.length !== runtime.bytes ||
		createHash('sha256').update(bytes).digest('hex') !== runtime.sha256 ||
		gzipSync(bytes).length > 220 * 1024
	)
		throw Error('Browser artifact verification failed for ' + port.repo);
	return { runtime, bytes };
}
if (import.meta.main) {
	const ports = await discoverPorts();
	if (!ports.some((p) => p.repo === 'schemd/core-rs')) throw Error('Missing primary Rust compiler');
	const assets = (await Promise.all(ports.map((p) => browserAsset(p)))).filter(
		(a) => a !== undefined
	);
	if (new Set(assets.map((a) => a.runtime.language)).size !== assets.length)
		throw Error('Multiple browser compilers for one language');
	await mkdir('static/compilers', { recursive: true });
	for (const a of assets) await writeFile(pathFor(a.runtime.sha256), a.bytes);
	for (const old of previous)
		if (!assets.some((a) => a.runtime.sha256 === old.sha256)) await unlink(pathFor(old.sha256));
	const save = (file: string, data: unknown) =>
		writeFile(file, JSON.stringify(data, null, '\t') + '\n');
	await save('src/lib/server/port-snapshot.json', ports);
	await save(
		'src/lib/compilers/browser-snapshot.json',
		assets.map((a) => a.runtime)
	);
}
