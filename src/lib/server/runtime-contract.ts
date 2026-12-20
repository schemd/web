import { createHash } from 'node:crypto';
import { compileSchematic } from '@schemd/core';
import { snapshotSchematic, SCHEMATIC_SNAPSHOT_VERSION } from '@schemd/core/snapshot';
import { loadConformance } from './conformance';
import { WEBSITE_CORE_VERSION as core } from './registry';
import { parsePort, matchesReference, type Port } from '../ports';
import snapshot from './port-snapshot.json' with { type: 'json' };

const hash = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
function buildContract() {
	const cases = loadConformance()
		.entries.map(({ id, source, title, bounds, labels }) => {
			const fence = { title, bounds, labels };
			const { document, svg } = compileSchematic(source, fence);
			const geometry = hash(snapshotSchematic(document, fence));
			return { id, source, fence, geometry, svg: hash(svg) };
		})
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	const digest = hash(cases.map((c) => [c.id, c.geometry, c.svg].join(' ') + '\n').join(''));
	return { schema: 1, core, snapshot: SCHEMATIC_SNAPSHOT_VERSION, digest, cases };
}
let cache: ReturnType<typeof buildContract> | undefined;
export function reference() {
	return (cache ??= buildContract());
}
interface Runtime {
	language: string;
	name?: string;
	version?: string;
	matches?: boolean;
	core?: string;
	command?: string;
	repo?: string;
	repoUrl?: string;
	registryUrl?: string;
	docsUrl?: string;
	links?: readonly (readonly [string, string])[];
}
export function runtimes(): Runtime[] {
	const list: Runtime[] = [{ language: 'TypeScript', version: core, name: '@schemd/core' }];
	const ports = (snapshot as unknown as Port[]).flatMap(
		(raw) => parsePort(raw.repo, 'v' + raw.version, raw) ?? []
	);
	for (const language of ['Rust', 'Go']) {
		const published = ports.filter((p) => p.language === language);
		if (!published.length) list.push({ language });
		for (const port of published) {
			const matches = matchesReference(port, reference());
			const spec = port.name + '@' + (language === 'Go' ? 'v' : '=') + port.version;
			const repoUrl = 'https://github.com/' + port.repo;
			const registryUrl =
				language === 'Rust'
					? 'https://crates.io/crates/' + port.name
					: 'https://pkg.go.dev/' + port.name;
			const docsUrl = language === 'Rust' ? 'https://docs.rs/' + port.name : undefined;
			list.push({
				...port,
				matches,
				command: matches ? (language === 'Go' ? 'go get ' : 'cargo add ') + spec : undefined,
				repoUrl,
				registryUrl,
				docsUrl,
				links: [
					[language === 'Rust' ? 'crates.io' : 'pkg.go.dev', registryUrl],
					...(docsUrl ? [['docs.rs', docsUrl] as const] : []),
					['GitHub', repoUrl]
				]
			});
		}
	}
	return list;
}
