import { expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { parsePort } from '../ports';
import { browserAsset, browserManifest } from '../../../scripts/sync-ports';

const manifest = {
	schema: 1,
	language: 'Go',
	name: 'github.com/schemd/core-go',
	core: '1.9.0',
	digest: 'b'.repeat(64),
	browser: { abi: 1, manifest: 'browser.json' }
};
const go = parsePort('schemd/core-go', 'v0.1.0', manifest)!;
const bytes = Uint8Array.from([0, 97, 115, 109, 1, 0, 0, 0]);
const file = {
	schema: 1,
	abi: 1,
	version: '0.1.0',
	core: manifest.core,
	digest: manifest.digest,
	bytes: bytes.length,
	artifact: 'schemd_browser.wasm',
	sha256: createHash('sha256').update(bytes).digest('hex')
};
it('pins a Go release through the same ABI and registry contract', async () => {
	const base = 'https://github.com/schemd/core-go/releases/download/v0.1.0/';
	const asset = await browserAsset(
		go,
		async (url) => {
			expect(url).toEqual(base + 'browser.json');
			return file;
		},
		async (url) => {
			expect(url).toEqual(base + file.artifact);
			return bytes;
		}
	);
	expect(asset?.runtime).toMatchObject({ repo: go.repo, language: 'Go', ...file });
	expect(await browserAsset({ ...go, browser: undefined })).toBeUndefined();
});
it('rejects mismatched identity, unsupported ABI, external paths, oversized and corrupted artifacts', async () => {
	for (const patch of [
		{ abi: 2 },
		{ version: '0.1.1' },
		{ digest: 'a'.repeat(64) },
		{ artifact: '../plugin.wasm' },
		{ bytes: 700000 }
	])
		expect(() => browserManifest(go, { ...file, ...patch })).toThrow();
	expect(
		parsePort(go.repo, 'v0.1.0', { ...manifest, browser: { abi: 2, manifest: 'browser.json' } })
	).toBeUndefined();
	await expect(
		browserAsset(
			go,
			async () => file,
			async () => new Uint8Array(8)
		)
	).rejects.toThrow(/verification failed/);
});
