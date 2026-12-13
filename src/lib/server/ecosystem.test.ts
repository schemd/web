import { describe, it, expect } from 'vitest';
import {
	_discoverScopePackageNames,
	_extractPackumentSummary,
	_mergeEcosystemPackages
} from './ecosystem';
describe('companion package discovery', () => {
	it('discovers new packages in the exact scope and distinguishes publication from installation', () => {
		const name = '@schemd/new-part';
		expect(
			_discoverScopePackageNames({
				objects: [name, name, '@schemd-extra/tool'].map((name) => ({ package: { name } }))
			})
		).toEqual([name]);
		const latest = _extractPackumentSummary(name, {
			'dist-tags': { latest: '1.2.0' },
			versions: { '1.2.0': { peerDependencies: { '@schemd/core': '^1.6.0' } } }
		});
		expect(latest).toMatchObject({ name, latest: '1.2.0', peerCoreRange: '^1.6.0' });
		const versions = new Map([[name, latest!]]);
		expect(_mergeEcosystemPackages([], versions, () => undefined)[0]).toMatchObject({
			capability: 'other',
			published: true,
			autoAdopt: false,
			state: 'published'
		});
		expect(_mergeEcosystemPackages([], versions, () => '1.1.0')[0]).toMatchObject({
			state: 'installed',
			updateAvailable: true
		});
	});
});

it('discovers a new release on refresh and retains it during a partial outage', async () => {
	const { _createEcosystemStore } = await import('./ecosystem');
	let now = 1;
	const name = '@schemd/future';
	const store = _createEcosystemStore(
		async (url) => {
			if (url.includes('/search?'))
				return { status: 200, body: { objects: [{ package: { name } }] } };
			if (now > 1) throw Error('offline');
			return { status: 200, body: { versions: { '1.0.0': {} } } };
		},
		() => now,
		() => undefined,
		[]
	);
	expect(store.read().packages).toHaveLength(0);
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(store.read().packages[0]).toMatchObject({ name, latest: '1.0.0', autoAdopt: false });
	now += 601000;
	store.read();
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(store.read().packages[0]?.latest).toBe('1.0.0');
});

it('retains version-specific scoped peers and excludes staging builds', () => {
	const payload = {
		'dist-tags': { latest: '2.0.0-beta' },
		versions: {
			'2.0.0-beta': {},
			'0.0.0-stage': {},
			'1.0.0': { peerDependencies: { '@schemd/core': '^1.0.0' } },
			'1.1.0': {
				peerDependencies: { '@schemd/core': '^1.6', '@schemd/layout': '*', external: '*' },
				peerDependenciesMeta: { '@schemd/layout': { optional: true } }
			}
		}
	};
	const metadata = _extractPackumentSummary('@schemd/new', payload)!;
	expect(metadata.latest).toBe('1.1.0');
	expect(metadata.history?.map((r) => r.version)).toEqual(['1.1.0', '1.0.0']);
	expect(metadata.history?.[0]?.peers).toEqual([
		{ name: '@schemd/core', range: '^1.6', optional: false },
		{ name: '@schemd/layout', range: '*', optional: true }
	]);
	expect(metadata.history?.[1]?.peers[0]?.range).toBe('^1.0.0');
});
