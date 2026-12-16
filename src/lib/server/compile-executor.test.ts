import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HOST_COMPILER_LIMITS, type CompileRequest } from '#lib/compile-contract.ts';
import { circuitikzFeatures } from './circuitikz-features';
import { CompileExecutor } from './compile-executor';

const request = (source: string): CompileRequest => ({
	source,
	width: 320,
	height: 180,
	title: 'Worker test',
	mode: 'full'
});

describe('isolated compile executor', () => {
	it('compiles in an isolated worker and preserves structured source maps', async () => {
		const executor = new CompileExecutor({ concurrency: 1, deadlineMs: 1_000, maxQueue: 1 });
		const result = await executor.run(
			request('port:A "A" at (80, 80) #blue'),
			HOST_COMPILER_LIMITS
		);
		expect(result.kind).toBe('complete');
		if (result.kind !== 'complete') return;
		expect(result.outcome.ok).toBe(true);
		if (!result.outcome.ok) return;
		expect(result.outcome.svg).toContain('data-node-id="A"');
		expect(result.outcome.sourceMap.nodes).toContainEqual({ id: 'A', line: 1 });
	});

	it('returns line-numbered syntax failures without crashing the worker boundary', async () => {
		const executor = new CompileExecutor({ deadlineMs: 1_000 });
		const result = await executor.run(request('not valid'), HOST_COMPILER_LIMITS);
		expect(result.kind).toBe('complete');
		if (result.kind !== 'complete') return;
		expect(result.outcome).toMatchObject({ ok: false, line: 1 });
	});

	it('applies caller limits inside the worker', async () => {
		const executor = new CompileExecutor({ deadlineMs: 1_000 });
		const result = await executor.run(
			request('port:A "A" at (80, 60) #blue\nport:B "B" at (240, 120) #cyan'),
			{ ...HOST_COMPILER_LIMITS, components: 1 }
		);
		expect(result.kind).toBe('complete');
		if (result.kind !== 'complete') return;
		expect(result.outcome).toMatchObject({
			ok: false,
			line: 2,
			message: expect.stringMatching(/component|limit|budget/i)
		});
	});

	it('terminates work at the real deadline and rejects overflow beyond the bounded queue', async () => {
		const timeoutExecutor = new CompileExecutor({ concurrency: 1, deadlineMs: 1, maxQueue: 0 });
		await expect(
			timeoutExecutor.run(request('port:A "A" at (80, 80)'), HOST_COMPILER_LIMITS)
		).resolves.toEqual({ kind: 'timeout' });

		const bounded = new CompileExecutor({ concurrency: 1, deadlineMs: 1_000, maxQueue: 0 });
		const first = bounded.run(request('port:A "A" at (80, 80)'), HOST_COMPILER_LIMITS);
		await expect(
			bounded.run(request('port:B "B" at (80, 80)'), HOST_COMPILER_LIMITS)
		).resolves.toEqual({ kind: 'busy' });
		await expect(first).resolves.toMatchObject({ kind: 'complete' });
	});

	it('opens a circuit after bounded bootstrap failures instead of respawning forever', async () => {
		const executor = new CompileExecutor({
			concurrency: 1,
			deadlineMs: 1_000,
			maxQueue: 1,
			coreModuleUrl: 'file:///definitely-missing-schemd-core.js'
		});
		await expect(
			executor.run(request('port:A "A" at (80, 80) #blue'), HOST_COMPILER_LIMITS)
		).resolves.toEqual({ kind: 'failed' });
		const started = performance.now();
		await expect(
			executor.run(request('port:B "B" at (80, 80) #blue'), HOST_COMPILER_LIMITS)
		).resolves.toEqual({ kind: 'failed' });
		expect(performance.now() - started).toBeLessThan(50);
	});

	it('normalizes string fences returned by a circuitikz companion into structured fences', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'schemd-circuitikz-mock-'));
		const mod = join(dir, 'index.mjs');
		writeFileSync(
			mod,
			`export function convertCircuitikz(tex, options) {
				if (options.labels !== 'value') throw new Error('Missing labels');
				return {
					ok: true,
					source: 'resistor:R1 "10k" at (120, 120) #amber',
					fence: 'schemd bounds="900x340" title="Converted circuit" labels="value"',
					sourceMap: []
				};
			}\n`
		);
		try {
			const executor = new CompileExecutor({ concurrency: 1, deadlineMs: 1_000, maxQueue: 1 });
			const result = await executor.companion(
				{
					action: 'circuitikz',
					moduleUrl: pathToFileURL(mod).href,
					fence: { title: 'Converted circuit', labels: 'value' },
					nativeLabels: true,
					source: '\\begin{circuitikz}\\draw (0,0) to[R] (2,0);\\end{circuitikz}'
				},
				HOST_COMPILER_LIMITS
			);
			expect(result.kind).toBe('complete');
			if (result.kind !== 'complete') return;
			expect(result.outcome).toMatchObject({
				ok: true,
				fence: {
					bounds: { width: 900, height: 340 },
					title: 'Converted circuit',
					labels: 'value'
				}
			});
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});

	it('forwards strict mode and projects verified connectivity nets from @schemd/circuitikz', async () => {
		const executor = new CompileExecutor({ concurrency: 1, deadlineMs: 2_000, maxQueue: 1 });
		const tex = String.raw`\begin{circuitikz}[thick]
\draw (0,0) to[battery1] (0,2) to[R=100] (2,2) -- (2,0) -- (0,0);
\end{circuitikz}`;
		const nonStrict = await executor.companion(
			{
				action: 'circuitikz',
				moduleUrl: import.meta.resolve('@schemd/circuitikz'),
				source: tex,
				fence: { title: 'Strict check', labels: 'value' },
				nativeLabels: circuitikzFeatures.labels,
				strict: false
			},
			HOST_COMPILER_LIMITS
		);
		expect(nonStrict.kind).toBe('complete');
		if (nonStrict.kind !== 'complete') return;
		expect(nonStrict.outcome).toMatchObject({
			fence: { labels: 'value', bounds: 'auto' },
			ok: true,
			diagnostics: [expect.objectContaining({ severity: 'warning', code: 'unsupported' })]
		});
		if (nonStrict.outcome.ok) {
			expect(Array.isArray(nonStrict.outcome.connectivity)).toBe(true);
			expect((nonStrict.outcome.connectivity as unknown[]).length).toBeGreaterThan(0);
		}

		const strictRes = await executor.companion(
			{
				action: 'circuitikz',
				moduleUrl: import.meta.resolve('@schemd/circuitikz'),
				source: tex,
				fence: { title: 'Strict check' },
				strict: true
			},
			HOST_COMPILER_LIMITS
		);
		expect(strictRes.kind).toBe('complete');
		if (strictRes.kind !== 'complete') return;
		expect(strictRes.outcome).toMatchObject({
			ok: false,
			diagnostics: [expect.objectContaining({ severity: 'error', code: 'unsupported' })]
		});
	});
});
