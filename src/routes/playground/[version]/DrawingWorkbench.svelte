<script lang="ts">
	import { readCircuitikz } from '#lib/circuitikz.ts';
	import { compileInBrowser } from '#lib/compile-client.ts';
	import type { CompileRequest, DrawingAnalysis, FailureAnalysis } from '#lib/compile-contract.ts';
	import { projectLayerSvg } from '#lib/plotter-layers.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import { diffNetlists, changedWirePaths } from '#lib/diagram-diff.ts';
	import type { EcosystemCatalog } from '#lib/server/ecosystem.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	let {
		firstDrawing,
		workspace,
		evidence,
		analysis,
		failure,
		capabilities,
		reference,
		apply,
		notify,
		svg,
		engine,
		fence,
		onOpenStudio
	}: {
		firstDrawing?: {
			settings: CompileRequest;
			analysis: DrawingAnalysis;
			svg: string;
			evidence?: PlotterEvidence;
		};
		workspace: CompileRequest;
		evidence?: PlotterEvidence;
		analysis?: DrawingAnalysis;
		failure?: FailureAnalysis;
		capabilities: EcosystemCatalog['capabilities'];
		reference: readonly { kind: string; pins: readonly string[] }[];
		apply: (patch: Partial<CompileRequest>) => void;
		notify: (message: string) => void;
		svg: string;
		engine: string;
		fence: string;
		onOpenStudio?: (tex: string) => void;
	} = $props();
	let kind = $state<'schemd' | 'json' | 'circuitikz'>('schemd');
	let circuitikzStrict = $state(false);
	let input = $state('');
	let message = $state('');
	let busy = $state(false);
	function pathsFor(analysis: DrawingAnalysis | undefined, evidence: PlotterEvidence | undefined) {
		const paths: Record<string, string> = {};
		const edges = new Map(analysis?.netlist.edges.map((edge) => [edge.line, edge]));
		for (const wire of evidence?.wires ?? []) {
			const edge = edges.get(wire.line);
			if (edge) {
				const a = edge.from,
					b = edge.to;
				paths[a.componentId + '.' + a.port + ' → ' + b.componentId + '.' + b.port] = wire.d;
			}
		}
		return paths;
	}
	const wirePaths = $derived(pathsFor(analysis, evidence));
	interface Snapshot {
		paths: Record<string, string>;
		settings: CompileRequest;
		analysis: DrawingAnalysis;
		svg: string;
		id: number;
	}
	let snapshots = $state.raw<Snapshot[]>([]),
		revision = $state(0),
		nextId = 0;
	const baseline = $derived(snapshots.find((s) => s.id === revision));
	function saveSnapshot() {
		if (!analysis) return;
		revision = ++nextId;
		snapshots = [
			...snapshots.slice(-7),
			{ settings: { ...workspace }, paths: wirePaths, analysis, svg, id: revision }
		];
	}
	$effect(() => {
		if (firstDrawing && !nextId) {
			revision = ++nextId;
			snapshots = [
				{
					...firstDrawing,
					id: revision,
					paths: pathsFor(firstDrawing.analysis, firstDrawing.evidence)
				}
			];
		}
	});
	const reroutes = $derived(
		baseline && evidence ? changedWirePaths(baseline.paths, wirePaths) : []
	);
	let proposal = $state.raw<{
		base: string;
		input: string;
		kind: string;
		patch: CompileRequest;
		svg: string;
		changes?: ReturnType<typeof diffNetlists>;
		mapping?: { line: number; column: number; endColumn: number; schemdLine: number }[];
	}>();
	let chosenRow = $state<number>();
	let imported = $state<HTMLTextAreaElement>();
	let converted = $state<HTMLTextAreaElement>();
	let direction = $state<'right' | 'down'>('right'),
		spacing = $state('default'),
		overlay = $state(false);
	let liveJson = $state(false);
	let json = $state('');
	$effect(() => {
		const state = workspace;
		if (!liveJson || !capabilities.json.installed) return;
		const control = new AbortController();
		json = '';
		const timer = setTimeout(async () => {
			try {
				const response = await fetch('/api/json', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						...state,
						bounds: state.autoBounds ? 'auto' : undefined,
						direction: 'to-json'
					}),
					signal: control.signal
				});
				const data = await response.json();
				if (!control.signal.aborted)
					json = data.ok
						? JSON.stringify(data.document, null, 2)
						: (data.message ?? 'Conversion failed.');
			} catch {
				if (!control.signal.aborted) json = 'JSON service unavailable.';
			}
		}, 200);
		return () => {
			clearTimeout(timer);
			control.abort();
		};
	});
	const changes = $derived(
		baseline && analysis ? diffNetlists(baseline.analysis.netlist, analysis.netlist) : undefined
	);
	const validProposal = $derived(
		proposal?.base === JSON.stringify(workspace) &&
			proposal?.kind === kind &&
			proposal?.input === input
			? proposal
			: undefined
	);
	async function preview(layout = false) {
		const base = JSON.stringify(workspace),
			original = input,
			format = kind;
		const starting = workspace,
			originalAnalysis = analysis ?? baseline?.analysis;
		const patch = { ...starting, source: original };
		let mapping;
		proposal = undefined;
		chosenRow = undefined;
		message = '';
		busy = true;
		try {
			if (layout || format !== 'schemd') {
				const endpoint = layout ? 'layout' : format;
				const body = layout
					? {
							...starting,
							direction,
							spacing: spacing === 'default' ? undefined : spacing,
							bounds: 'auto'
						}
					: format === 'json'
						? { direction: 'to-schemd', document: JSON.parse(original) }
						: { tex: original, title: starting.title, strict: circuitikzStrict };
				const result =
					endpoint === 'circuitikz' && !capabilities.circuitikz.installed
						? readCircuitikz(original)
						: await (
								await fetch('/api/' + endpoint, {
									method: 'POST',
									headers: { 'content-type': 'application/json' },
									body: JSON.stringify(body)
								})
							).json();
				if (!result.ok)
					throw new Error(
						result.message ??
							result.diagnostics?.[0]?.message ??
							result.issues?.[0]?.message ??
							'Conversion failed.'
					);
				if (typeof result.source !== 'string') throw new Error('Missing converted source.');
				patch.source = result.source;
				mapping = result.sourceMap;
				if (result.fence) {
					patch.autoBounds = result.fence.bounds === 'auto' || !result.fence.bounds;
					if (!patch.autoBounds) {
						patch.width = result.fence.bounds.width;
						patch.height = result.fence.bounds.height;
					}
					patch.title = result.fence.title ?? starting.title;
					patch.labels = result.fence.labels ?? 'both';
					patch.standard = result.fence.standard ?? 'ieee';
				}
			}
			const result = await compileInBrowser(patch);
			if (!result?.ok) throw new Error(result?.message ?? 'Local compiler unavailable.');
			proposal = {
				base,
				input: original,
				kind: format,
				patch,
				svg: result.svg,
				mapping,
				changes:
					originalAnalysis && result.analysis
						? diffNetlists(originalAnalysis.netlist, result.analysis.netlist)
						: undefined
			};
		} catch (error) {
			message = error instanceof Error ? error.message : 'Could not preview edits.';
		} finally {
			busy = false;
		}
	}
	function selectRange(
		element: HTMLTextAreaElement | undefined,
		line: number,
		column: number,
		endColumn?: number
	) {
		if (!element) return;
		const lines = element.value.split('\n');
		const start = lines.slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0);
		element.setSelectionRange(
			start + column - 1,
			start + (endColumn === undefined ? (lines[line - 1]?.length ?? 0) : endColumn - 1)
		);
	}
	function detect(text: string) {
		message = '';
		proposal = undefined;
		if (text.length > 131072) {
			message = 'Input exceeds the playground limit.';
			return;
		}
		input = text;
		kind = /\\begin\s*\{circuitikz\}/.test(text)
			? 'circuitikz'
			: /^\s*\{/.test(text)
				? 'json'
				: 'schemd';
	}
	export function importText(text: string) {
		detect(text);
		queueMicrotask(() => imported?.focus());
	}
	async function dropFile(event: DragEvent) {
		event.preventDefault();
		const file = event.dataTransfer?.files[0];
		if (file && file.size > 524288) {
			message = 'File exceeds the playground limit.';
			return;
		}
		const text = file ? await file.text() : event.dataTransfer?.getData('text/plain');
		if (text && text.length <= 131072) detect(text);
		else message = 'Input exceeds the playground limit.';
	}
	async function copyPacket() {
		const kinds = new Set(
			workspace.source.split('\n').map((line) => /^\s*([\w-]+):/.exec(line)?.[1])
		);
		const packet = {
			engine,
			fence,
			source: workspace.source,
			diagnostics: failure?.issues ?? analysis?.diagnostics ?? [],
			ports: reference.filter((r) => kinds.has(r.kind)).map(({ kind, pins }) => ({ kind, pins }))
		};
		try {
			await navigator.clipboard.writeText(JSON.stringify(packet, null, 2));
			notify('Repair packet copied.');
		} catch {
			notify('Clipboard access was denied.');
		}
	}
</script>

<div class="comparison">
	<div class="tools">
		<button disabled={!analysis} onclick={saveSnapshot}>{t('Save comparison snapshot')}</button>
		{#if baseline}<select aria-label={t('Snapshot comparison')} bind:value={revision}>
				{#each snapshots as saved (saved.id)}<option value={saved.id}>
						#{saved.id} · {saved.settings.title}
					</option>{/each}
			</select><button onclick={() => apply(baseline!.settings)}>
				{t('Restore snapshot')}
			</button>{/if}
		<button onclick={copyPacket}>{t('Copy repair packet')}</button>
	</div>
	{#if baseline && changes}<details>
			<summary>{t('Snapshot comparison')} · {changes.changes.length + reroutes.length}</summary>
			<strong>
				{changes.changes.some((c) => c.kind.startsWith('net-') || c.kind.startsWith('connection-'))
					? t('Connectivity changed')
					: t('Connectivity unchanged')}
			</strong>
			<div class="pair">
				<div>{@html projectLayerSvg(baseline.svg, 'saved')}</div>
				<div>{@html projectLayerSvg(svg, 'comparison')}</div>
			</div>
			{#each reroutes as wire (wire)}<p>{t('Rerouted wire')} · {wire}</p>{/each}
			{#each changes.changes as change, index (`${change.kind}:${change.subject}:${index}`)}<p>
					{change.summary}
					{change.details.join(' · ')}
				</p>{/each}
		</details>{/if}
	<div class="tools">
		<label>
			{t('Input format')}
			<select bind:value={kind}>
				<option value="schemd">schemd</option><option value="json">JSON IR</option><option
					value="circuitikz"
				>
					CircuiTikZ
				</option>
			</select>
		</label>
		{#if capabilities.json.installed}<label>
				<input type="checkbox" bind:checked={liveJson} />{t('Live JSON IR')}
			</label>{/if}
		{#if kind === 'circuitikz' && capabilities.circuitikz.installed}
			<label>
				<input type="checkbox" bind:checked={circuitikzStrict} />{t('Strict mode')}
			</label>
			{#if onOpenStudio}
				<button type="button" onclick={() => onOpenStudio?.(input)}>
					{t('Open in CircuiTikZ Studio')}
				</button>
			{/if}
		{/if}
	</div>
	{#if liveJson}<pre>{json}</pre>{/if}
	{#if kind === 'circuitikz' && !capabilities.circuitikz.installed}<p>
			{t(
				'Local import supports numeric coordinates, R, C, L, D, V, ground and short wires. Other syntax stops the import.'
			)}
		</p>{:else if kind === 'json' && !capabilities.json.installed}<p>
			{t('JSON conversion requires @schemd/json on this server.')}
		</p>{/if}
	<textarea
		bind:this={imported}
		bind:value={input}
		aria-label={t('Proposed source')}
		ondragover={(e) => e.preventDefault()}
		ondrop={dropFile}
		maxlength="131072"
		onpaste={(e) => {
			const text = e.clipboardData?.getData('text');
			if (text && !input) {
				e.preventDefault();
				detect(text);
			}
		}}></textarea>
	<div class="tools">
		<button
			class="primary"
			disabled={busy || !input || (kind === 'json' && !capabilities.json.installed)}
			onclick={() => preview()}
		>
			{t('Preview changes')}
		</button>
		{#if capabilities.layout.installed}<select
				bind:value={direction}
				aria-label={t('Layout direction')}
			>
				<option value="right">→</option><option value="down">↓</option>
			</select>
			<select bind:value={spacing} aria-label={t('Spacing')}>
				{#each ['default', 'compact', 'spacious'] as density (density)}<option value={density}>
						{t(density)}
					</option>{/each}
			</select>{/if}
		<button disabled={busy || !capabilities.layout.installed} onclick={() => preview(true)}>
			{t('Preview auto-layout')}
		</button>
	</div>

	<details>
		<summary>
			{t('Package availability')}
		</summary>{#each [capabilities.layout, capabilities.json, capabilities.circuitikz, capabilities.mcp] as pkg (pkg.package)}<p>
				<a
					href={pkg.state === 'unpublished' ? pkg.repoUrl : pkg.npmUrl}
					target="_blank"
					rel="noreferrer"
				>
					<code>{pkg.package}</code>
				</a>
				· {t(pkg.state)}
				{pkg.installedVersion ?? pkg.publishedVersion ?? ''}
			</p>{/each}
	</details>
	{#if message}<p role="status">{message}</p>{/if}
	{#if validProposal}
		<label><input type="checkbox" bind:checked={overlay} />{t('Overlay proposed drawing')}</label>
		<div class="pair" class:overlay>
			<div>{@html projectLayerSvg(svg, 'proposal-base')}</div>
			<div>{@html projectLayerSvg(validProposal.svg, 'candidate')}</div>
		</div>
		{#if validProposal.mapping?.length}
			<div class="spans">
				<pre>{#each input.split('\n') as line, i}{@const row = validProposal.mapping.find(
							(m) => m.line === i + 1 && m.schemdLine === chosenRow
						)}{#if row}{line.slice(0, row.column - 1)}<mark
								>{line.slice(row.column - 1, row.endColumn - 1)}</mark
							>{line.slice(row.endColumn - 1)}{:else}{line}{/if}<br />{/each}</pre>
				<pre>{#each validProposal.patch.source.split('\n') as line, i}{#if chosenRow === i + 1}<mark
								>{line}</mark
							>{:else}{line}{/if}<br />{/each}</pre>
			</div>
		{/if}
		<textarea
			bind:this={converted}
			readonly
			aria-label={t('Converted source')}
			value={validProposal.patch.source}></textarea>
		{#each validProposal.mapping ?? [] as row}<button
				onclick={() => {
					chosenRow = row.schemdLine;
					selectRange(imported, row.line, row.column, row.endColumn);
					selectRange(converted, row.schemdLine, 1);
					converted?.focus();
				}}
			>
				TeX L{row.line} → schemd L{row.schemdLine}
			</button>{/each}
		{#if validProposal.changes}<p>
				{validProposal.changes.changes.some(
					(c) => c.kind.startsWith('net-') || c.kind.startsWith('connection-')
				)
					? t('Connectivity changed')
					: t('Connectivity unchanged')}
			</p>
			{#each validProposal.changes.changes as change}<p>{change.summary}</p>{/each}
		{:else}<p>{t('No compiled baseline for connectivity comparison.')}</p>{/if}
		<button
			onclick={() => {
				if (validProposal) apply(validProposal.patch);
				proposal = undefined;
			}}
		>
			{t('Apply preview')}
		</button>
	{/if}
</div>

<style>
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	.tools,
	.pair {
		display: flex;
		flex-wrap: wrap;
		gap: 0.65rem;
		align-items: center;
		margin: 0.5rem 0;
	}
	textarea,
	pre {
		width: 100%;
		min-height: 5rem;
		max-height: 18rem;
		overflow: auto;
		font: 0.8rem/1.45 var(--mono, monospace);
	}
	.pair.overlay {
		display: grid;
	}
	.overlay > div {
		grid-area: 1/1;
	}
	.overlay > div + div {
		opacity: 0.5;
	}
	.pair > div {
		flex: 1;
		min-width: 0;
	}
	.pair :global(svg) {
		width: 100%;
		height: auto;
	}
	button,
	select {
		font: inherit;
	}
	.comparison {
		padding-top: 0.5rem;
	}
	button,
	select,
	textarea,
	pre {
		color: var(--ink);
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: 6px;
		padding: 0.4rem 0.55rem;
	}
	button:hover:not(:disabled) {
		border-color: var(--accent);
	}
	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}
	.primary {
		background: var(--accent);
		color: var(--accent-ink);
	}
	textarea,
	pre {
		font-family: var(--font-mono);
		background: var(--wash);
	}
	.tools {
		gap: 0.4rem;
	}
	.pair :global(figure) {
		margin: 0;
	}
	.spans {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.spans pre {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	mark {
		background: var(--mark);
		color: var(--mark-ink);
	}
</style>
