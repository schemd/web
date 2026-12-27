import ports from './port-snapshot.json';
import { expect, it } from 'vitest';
import { reference, runtimes } from './runtime-contract';
import { loadConformance } from './conformance';
import { parsePort, matchesReference } from '../ports';
import { createHash } from 'node:crypto';
import { compileSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';

it('reproduces the reference digest from every documented drawing', () => {
	const suite = reference();
	expect(suite.cases.length).toBeGreaterThan(0);
	expect(new Set(suite.cases.map((c) => c.id)).size).toBe(loadConformance().entries.length);
	const hash = (s: string) => createHash('sha256').update(s).digest('hex');
	const actual = suite.cases.map(({ id, source, fence }) => {
		const result = compileSchematic(source, fence);
		return (
			id + ' ' + hash(snapshotSchematic(result.document, fence)) + ' ' + hash(result.svg) + '\n'
		);
	});
	expect(hash(actual.join(''))).toBe(suite.digest);
});
it('only recognizes a matching report for the exact reference release', () => {
	const { core, digest } = reference();
	const manifest = { schema: 1, name: 'schemd-core', language: 'Rust', core, digest };
	const rust = parsePort('schemd/compiler-rs', 'v0.2.1', manifest)!;
	expect(matchesReference(rust, reference())).toBe(true);
	expect(matchesReference({ ...rust, core: '0.0.0' }, reference())).toBe(false);
	expect(matchesReference({ ...rust, digest: 'a'.repeat(64) }, reference())).toBe(false);
	const go = { ...manifest, language: 'Go', name: 'github.com/schemd/compiler-go/v2' };
	expect(parsePort('schemd/compiler-go', 'v2.0.0', go)?.version).toBe('2.0.0');
	expect(parsePort('schemd/compiler-go', 'v1.0.0', go)).toBeUndefined();
	expect(
		parsePort('schemd/compiler-rs', 'v0.2.1', { ...manifest, name: 'foo --path bar' })
	).toBeUndefined();
	expect(parsePort('other/port', 'v1.0.0', manifest)).toBeUndefined();
	expect(parsePort('schemd/port', 'v1.0.0-beta', manifest)).toBeUndefined();
});
it('lists the published Rust compiler with the core release it follows', () => {
	const published = ports.find((p) => p.repo === 'schemd/core-rs')!;
	const rust = runtimes().find((rt) => rt.language === 'Rust');
	/* A crate follows the npm release, so it may trail by one until it is published in turn. */
	const matches = matchesReference(
		parsePort(published.repo, 'v' + published.version, published)!,
		reference()
	);
	expect(rust).toMatchObject({
		language: 'Rust',
		name: 'schemd-core',
		version: published.version,
		core: published.core,
		matches,
		command: matches ? 'cargo add schemd-core@=' + published.version : undefined,
		repoUrl: 'https://github.com/schemd/core-rs',
		registryUrl: 'https://crates.io/crates/schemd-core',
		docsUrl: 'https://docs.rs/schemd-core'
	});
});
