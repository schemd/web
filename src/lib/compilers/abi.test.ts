import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { formatSchematicDocument } from '@schemd/core/format';
import { compileSchematic } from '@schemd/core';
import { snapshotSchematic } from '@schemd/core/snapshot';
import { loadConformance } from '../server/conformance';
import { instantiate } from './abi';
import runtimes from './browser-snapshot.json';
import ports from '../server/port-snapshot.json';
import { connectivity } from './compare';
import { WEBSITE_CORE_VERSION as installed } from '../server/registry';

for (const runtime of runtimes)
	it(
		runtime.language + ' browser compiler verifies its bytes and matches reference drawings',
		async () => {
			const { language, repo, version, core, digest } = runtime;
			expect(ports).toContainEqual(
				expect.objectContaining({ language, repo, version, core, digest })
			);
			const bytes = Uint8Array.from(readFileSync('static/compilers/' + runtime.sha256 + '.wasm'));
			expect(gzipSync(bytes).length).toBeLessThan(220 * 1024);
			const compile = await instantiate(runtime, bytes.buffer);
			bytes[0] ^= 1;
			await expect(instantiate(runtime, bytes.buffer)).rejects.toThrow('checksum');
			for (const e of loadConformance().entries) {
				const { source, title, bounds, labels, standard } = e;
				const fence = { title, bounds, labels, standard, idPrefix: 'play', mode: 'full' as const };
				const ts = compileSchematic(source, fence);
				const result = compile({
					source,
					title,
					labels,
					standard,
					mode: 'full',
					...(bounds === 'auto' ? { autoBounds: true, width: 760, height: 440 } : bounds)
				});
				/* References came with core 1.10, so an engine that follows an older one refuses them. */
				if (ts.document.annotations && core !== installed) {
					expect(result.ok, e.title + ' has references').toBe(false);
					continue;
				}
				if (!result.ok) throw Error(e.title + ' did not compile');
				expect(result.canonical.trim(), e.title + ' canonical source').toEqual(
					formatSchematicDocument(ts.document, { standard: standard ?? 'ieee' }).trim()
				);
				expect(result.svg === ts.svg, e.title + ' SVG').toBe(true);
				expect(result.json === JSON.stringify(ts.document), e.title + ' JSON').toBe(true);
				expect(
					result.snapshot === snapshotSchematic(ts.document, fence),
					e.title + ' geometry'
				).toBe(true);
				expect(connectivity(result.doc)).toEqual(connectivity(ts.document));
			}
			const error = compile({
				source: 'bad\nworse',
				width: 760,
				height: 440,
				mode: 'default',
				title: 'Invalid'
			});
			expect(error.ok).toBe(false);
			if (!error.ok) expect(error.issues.map((i) => i.line)).toEqual([1, 2]);
		}
	);
