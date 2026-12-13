import { it, expect } from 'vitest';
import { resolve, type Dependency } from './resolve';

const peer = (name: string, accepts: string[], optional = false) => ({
	name,
	range: accepts.join(' || '),
	accepts,
	optional
});
const pkg = (name: string, peers: Dependency[] = []) => ({
	name,
	slug: name,
	latest: '2.0.0',
	releases: ['2.0.0', '1.0.0'].map((version) => ({ version, peers }))
});
it('walks required peers once even with cycles and leaves optional peers unselected', () => {
	const result = resolve(
		[
			pkg('a', [peer('b', ['1.0.0'])]),
			pkg('b', [peer('a', ['2.0.0']), peer('c', [], true)]),
			pkg('c')
		],
		{ a: '2.0.0' }
	);
	expect(result.specs).toEqual(['a@2.0.0', 'b@1.0.0']);
	expect(result.conflicts).toEqual([]);
});
it('offers only a repair satisfying every selected consumer', () => {
	const packages = [pkg('a', [peer('c', ['1.0.0'])]), pkg('b', [peer('c', ['2.0.0'])]), pkg('c')];
	const first = resolve(packages, { a: '1.0.0', c: '2.0.0' });
	expect(first.repairs.get('c')).toBe('1.0.0');
	const both = resolve(packages, { a: '1.0.0', b: '1.0.0', c: '2.0.0' });
	expect(both.conflicts).toHaveLength(1);
	expect(both.repairs.size).toBe(0);
});
it('offers upgrading a conflicting consumer when a newer release accepts the selected peer', () => {
	const consumer = {
		name: '@schemd/mcp',
		slug: 'mcp',
		latest: '0.2.0',
		releases: [
			{ version: '0.2.0', peers: [peer('@schemd/core', ['1.6.1', '1.5.1'])] },
			{ version: '0.1.0', peers: [peer('@schemd/core', ['1.5.1'])] }
		]
	};
	const core = {
		name: '@schemd/core',
		slug: 'core',
		latest: '1.6.1',
		releases: ['1.6.1', '1.5.1'].map((version) => ({ version, peers: [] }))
	};
	const result = resolve([core, consumer], { '@schemd/core': '1.6.1', '@schemd/mcp': '0.1.0' });
	expect(result.conflicts).toHaveLength(1);
	expect(result.repairs.get('@schemd/core')).toBe('1.5.1');
	expect(result.repairs.get('@schemd/mcp')).toBe('0.2.0');
});
