import { writeFile } from 'node:fs/promises';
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
if (import.meta.main)
	await writeFile(
		'src/lib/server/port-snapshot.json',
		JSON.stringify(await discoverPorts(), null, '\t') + '\n'
	);
