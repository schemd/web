import { discoverPorts } from './sync-ports';
import { expect, test } from 'bun:test';
import { buildEcosystemSnapshot, planAdoptions, type SnapshotPackage } from './sync-ecosystem';

const seed: SnapshotPackage = {
	name: '@schemd/json',
	slug: 'json',
	repo: 'schemd/json',
	capability: 'json',
	autoAdopt: true,
	published: false,
	description: 'JSON bridge'
};
test('a newly published companion is eligible only for a compatible stable release', () => {
	const next = buildEcosystemSnapshot(
		[seed],
		['@schemd/new', '@schemd/new', '@other/json'],
		new Map([
			[
				seed.name,
				{
					'dist-tags': { latest: '0.1.0' },
					versions: { '0.1.0': { peerDependencies: { '@schemd/core': '^1.6.0' } } }
				}
			]
		])
	);
	expect(next.packages.map((p) => p.name)).toEqual([seed.name, '@schemd/new']);
	expect(next.packages[1]?.autoAdopt).toBe(false);
	expect(planAdoptions(next.packages, {}, '1.6.1')).toMatchObject([
		{ name: seed.name, to: '0.1.0' }
	]);
	expect(planAdoptions(next.packages, {}, '1.5.1')).toEqual([]);
	expect(planAdoptions(next.packages, { [seed.name]: '0.1.1' }, '1.6.1')).toEqual([]);
	expect(planAdoptions(next.packages, {}, '1.6.1', '@schemd/layout')).toEqual([]);
});
test('registry discovery cannot authorize an unrecognized package or a prerelease', () => {
	const pkg = { ...seed, published: true, latest: '1.0.0' };
	expect(
		planAdoptions(
			[
				{ ...pkg, name: '@schemd/other' },
				{ ...pkg, name: '@schemd/mcp' },
				{ ...pkg, latest: '1.2.0-rc.1' }
			],
			{},
			'1.6.1'
		)
	).toEqual([]);
});

test('compiler discovery requires organization opt-in, an exact stable tag and registry evidence', async () => {
	const digest = 'a'.repeat(64);
	const crate = 'https://crates.io/api/v1/crates/schemd-core/0.1.0';
	const moduleInfo = 'https://proxy.golang.org/github.com/schemd/core-go/@v/v0.1.0.info';
	const fixture = async (url: string): Promise<unknown> => {
		if (url.includes('/orgs/'))
			return [
				{ full_name: 'schemd/unrelated', topics: [] },
				...['rs', 'go'].map((lang) => ({
					full_name: 'schemd/core-' + lang,
					topics: ['schemd-core']
				}))
			];
		if (url.includes('/releases/latest')) return { tag_name: 'v0.1.0' };
		if (url.endsWith('schemd-core.json'))
			return {
				schema: 1,
				language: url.includes('core-go') ? 'Go' : 'Rust',
				name: url.includes('core-go') ? 'github.com/schemd/core-go' : 'schemd-core',
				core: '1.6.1',
				digest
			};
		if (url === crate)
			return {
				version: {
					crate: 'schemd-core',
					num: '0.1.0',
					yanked: false,
					repository: 'https://github.com/schemd/core-rs'
				}
			};
		if (url === moduleInfo) return { Version: 'v0.1.0' };
		throw Error(url);
	};
	expect((await discoverPorts(fixture)).map((p) => p.language)).toEqual(['Go', 'Rust']);
	await expect(
		discoverPorts(async (url) => (url === crate ? undefined : fixture(url)))
	).rejects.toThrow('Unconfirmed registry release');
});
