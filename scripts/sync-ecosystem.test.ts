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
