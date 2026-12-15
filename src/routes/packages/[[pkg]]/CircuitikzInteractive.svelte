<script lang="ts">
	import { CIRCUITIKZ_PRESETS } from '#lib/circuitikz-presets.ts';
	import { compileInBrowser } from '#lib/compile-client.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { playgroundHref, playgroundTexHref } from '#lib/state-uri.ts';
	import type { CircuitikzInitialPreview } from '../guides.server';
	import Copy from '../Copy.svelte';

	const { t, href } = useLanguage();

	interface DiagnosticItem {
		readonly code: string;
		readonly severity: 'error' | 'warning';
		readonly message: string;
		readonly line: number;
		readonly column: number;
		readonly endColumn: number;
	}

	interface SourceMapEntry {
		readonly schemdLine: number;
		readonly line: number;
		readonly column: number;
		readonly endColumn: number;
	}

	let {
		initial,
		coreVersion,
		activePresetRequest
	}: {
		initial: CircuitikzInitialPreview;
		coreVersion: string;
		activePresetRequest?: { readonly id: string; readonly nonce: number };
	} = $props();

	let presetId = $state('');
	let tex = $state('');
	let title = $state('');
	let strict = $state(false);
	let channel = $state<'drawing' | 'schemd' | 'connectivity' | 'snippet'>('drawing');

	let ok = $state(true);
	let source = $state('');
	let svg = $state('');
	let sourceMap = $state<readonly SourceMapEntry[]>([]);
	let connectivity = $state<readonly (readonly string[])[]>([]);
	let diagnostics = $state<readonly DiagnosticItem[]>([]);
	let errorMessage = $state('');
	let busy = $state(false);
	let selectedLine = $state<number | undefined>();
	let editorEl = $state<HTMLTextAreaElement>();

	let initialized = false;
	$effect.pre(() => {
		if (!initialized) {
			initialized = true;
			presetId = initial.presetId;
			tex = initial.tex;
			title = initial.title;
			source = initial.source;
			svg = initial.svg;
			sourceMap = initial.sourceMap;
			connectivity = initial.connectivity;
			diagnostics = initial.diagnostics;
		}
	});

	let lastNonce = 0;
	$effect(() => {
		if (activePresetRequest && activePresetRequest.nonce !== lastNonce) {
			lastNonce = activePresetRequest.nonce;
			const target = CIRCUITIKZ_PRESETS.find((p) => p.id === activePresetRequest.id);
			if (target) loadPreset(target.id);
		}
	});

	const hasVoltageDirRP = $derived(/\\begin\{circuitikz\}\[[^\]]*voltage dir\s*=\s*RP/.test(tex));

	const playgroundLink = $derived(
		source ? playgroundHref(coreVersion, { source, title }) : initial.playgroundLink
	);
	const texLink = $derived(playgroundTexHref(coreVersion, { tex, title, strict }));

	const apiSnippet = $derived(
		`import { convertCircuitikz } from '@schemd/circuitikz';\nimport { compileSchematic } from '@schemd/core';\n\nconst tex = String.raw\`${tex}\`;\nconst result = convertCircuitikz(tex, { title: ${JSON.stringify(title)}${strict ? ', strict: true' : ''} });\nif (result.ok) {\n  const { svg, sheet } = compileSchematic(result.source, result.fence);\n}`
	);

	const activeSpan = $derived(
		selectedLine === undefined
			? undefined
			: sourceMap.find((entry) => entry.schemdLine === selectedLine)
	);

	const warningCount = $derived(diagnostics.filter((d) => d.severity === 'warning').length);
	const errorCount = $derived(diagnostics.filter((d) => d.severity === 'error').length);

	let abortController: AbortController | undefined;
	let debounceTimer: ReturnType<typeof setTimeout> | undefined;

	function scheduleConvert(delay = 220): void {
		clearTimeout(debounceTimer);
		debounceTimer = setTimeout(() => {
			void runConvert();
		}, delay);
	}

	async function runConvert(): Promise<void> {
		abortController?.abort();
		const control = new AbortController();
		abortController = control;
		busy = true;
		errorMessage = '';
		try {
			const res = await fetch('/api/circuitikz', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ tex, title, strict }),
				signal: control.signal
			});
			const data = await res.json();
			if (control.signal.aborted) return;
			diagnostics = Array.isArray(data.diagnostics) ? data.diagnostics : [];
			if (!data.ok || typeof data.source !== 'string') {
				ok = false;
				source = '';
				sourceMap = [];
				connectivity = [];
				errorMessage =
					data.diagnostics?.[0]?.message ?? data.message ?? 'CircuiTikZ conversion failed.';
				return;
			}
			ok = true;
			source = data.source;
			sourceMap = Array.isArray(data.sourceMap) ? data.sourceMap : [];
			connectivity = Array.isArray(data.connectivity) ? data.connectivity : [];
			selectedLine = sourceMap[0]?.schemdLine;

			const compiled = await compileInBrowser({
				source: data.source,
				width: 760,
				height: 440,
				autoBounds: true,
				title: data.fence?.title ?? title,
				mode: 'full',
				labels: 'both',
				standard: 'ieee'
			});
			if (control.signal.aborted) return;
			if (compiled?.ok) {
				svg = compiled.svg;
			}
		} catch {
			if (!control.signal.aborted) {
				errorMessage = 'CircuiTikZ service unavailable.';
			}
		} finally {
			if (!control.signal.aborted) busy = false;
		}
	}

	function loadPreset(id: string): void {
		const found = CIRCUITIKZ_PRESETS.find((p) => p.id === id);
		if (!found) return;
		presetId = found.id;
		tex = found.tex;
		title = found.title;
		strict = Boolean(found.strict);
		selectedLine = undefined;
		scheduleConvert(0);
	}

	function toggleStrict(): void {
		strict = !strict;
		scheduleConvert(0);
	}

	function toggleVoltageDir(): void {
		if (hasVoltageDirRP) {
			tex = tex
				.replace(/\\begin\{circuitikz\}\[\s*voltage dir\s*=\s*RP\s*\]/, '\\begin{circuitikz}')
				.replace(/,?\s*voltage dir\s*=\s*RP/, '');
		} else if (/\\begin\{circuitikz\}\[/.test(tex)) {
			tex = tex.replace(/\\begin\{circuitikz\}\[/, '\\begin{circuitikz}[voltage dir=RP, ');
		} else {
			tex = tex.replace(/\\begin\{circuitikz\}/, '\\begin{circuitikz}[voltage dir=RP]');
		}
		presetId = 'custom';
		scheduleConvert(0);
	}

	function focusTexSpan(line: number, column: number, endColumn: number): void {
		if (!editorEl) return;
		const lines = editorEl.value.split('\n');
		const offset = lines.slice(0, line - 1).reduce((sum, l) => sum + l.length + 1, 0);
		editorEl.focus();
		editorEl.setSelectionRange(
			offset + Math.max(0, column - 1),
			offset + Math.max(0, endColumn - 1)
		);
	}
</script>

<section class="ctkz-studio" aria-label={t('Interactive CircuiTikZ converter')}>
	<div class="studio-head">
		<div class="preset-row" role="group" aria-label={t('CircuiTikZ presets')}>
			{#each CIRCUITIKZ_PRESETS as preset (preset.id)}
				<button
					type="button"
					class="preset-pill"
					aria-pressed={presetId === preset.id}
					onclick={() => loadPreset(preset.id)}
				>
					{t(preset.label)}
				</button>
			{/each}
		</div>
		<div class="studio-toggles">
			<button
				type="button"
				class="toggle-chip"
				aria-pressed={hasVoltageDirRP}
				onclick={toggleVoltageDir}
				title={t('Toggle [voltage dir=RP] battery polarity')}
			>
				voltage dir=RP
			</button>
			<button
				type="button"
				class="toggle-chip"
				aria-pressed={strict}
				onclick={toggleStrict}
				title={t('Promote presentation warnings to errors')}
			>
				strict: {strict ? 'true' : 'false'}
			</button>
		</div>
	</div>

	<div class="studio-grid">
		<div class="pane input-pane">
			<div class="pane-bar">
				<strong>CircuiTikZ LaTeX</strong>
				<div class="bar-actions">
					{#if busy}
						<span class="status-pill busy">{t('Converting…')}</span>
					{:else if ok}
						<span class="status-pill ok">
							✓ {t('{0} nets verified', [connectivity.length])}
							{#if warningCount > 0}
								· {t('{0} warnings', [warningCount])}
							{/if}
						</span>
					{:else}
						<span class="status-pill err">
							{t('{0} errors', [Math.max(1, errorCount)])}
						</span>
					{/if}
					<Copy text={tex} />
				</div>
			</div>
			<textarea
				bind:this={editorEl}
				class="tex-editor"
				spellcheck="false"
				aria-label={t('CircuiTikZ LaTeX input')}
				bind:value={tex}
				oninput={() => {
					presetId = 'custom';
					scheduleConvert();
				}}></textarea>
			{#if diagnostics.length > 0}
				<div class="diag-tray" role="status" aria-label={t('Converter diagnostics')}>
					{#each diagnostics as diag, idx (`${diag.line}:${diag.column}:${idx}`)}
						<button
							type="button"
							class={'diag-item ' + diag.severity}
							onclick={() => focusTexSpan(diag.line, diag.column, diag.endColumn)}
						>
							<span class="diag-loc">L{diag.line}:{diag.column}</span>
							<span class="diag-code">{diag.code}</span>
							<span class="diag-msg">{diag.message}</span>
						</button>
					{/each}
				</div>
			{:else if errorMessage}
				<p class="diag-err" role="alert">{errorMessage}</p>
			{/if}
		</div>

		<div class="pane output-pane">
			<div class="pane-bar">
				<div class="chan-tabs" role="tablist" aria-label={t('Converter output view')}>
					<button
						type="button"
						role="tab"
						aria-selected={channel === 'drawing'}
						onclick={() => (channel = 'drawing')}
					>
						{t('Drawing')}
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={channel === 'schemd'}
						onclick={() => (channel = 'schemd')}
					>
						schemd & map
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={channel === 'connectivity'}
						onclick={() => (channel = 'connectivity')}
					>
						{t('Nets')} ({connectivity.length})
					</button>
					<button
						type="button"
						role="tab"
						aria-selected={channel === 'snippet'}
						onclick={() => (channel = 'snippet')}
					>
						TS
					</button>
				</div>
				<div class="bar-links">
					<a class="link-quiet" href={href(playgroundLink)}>{t('Open in playground')} ↗</a>
					<a class="link-accent" href={href(texLink)}>{t('Edit TeX in playground')} ↗</a>
				</div>
			</div>

			{#if channel === 'drawing'}
				<div class="drawing-wrap">
					{#if ok && svg}
						<div class="drawing">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiled @schemd/core SVG output -->
							{@html svg}
						</div>
					{:else}
						<div class="empty-canvas">
							<strong>{t('No partial output')}</strong>
							<p>
								{t(
									'Fix the diagnostics on the left or disable strict mode to emit a topology-verified drawing.'
								)}
							</p>
						</div>
					{/if}
				</div>
			{:else if channel === 'schemd'}
				<div class="map-view">
					{#if ok && source}
						<div class="map-toolbar">
							<span class="map-hint">
								{#if activeSpan}
									{t('Line {0} ← TeX L{1}:{2}–{3}', [
										activeSpan.schemdLine,
										activeSpan.line,
										activeSpan.column,
										activeSpan.endColumn
									])}
								{:else}
									{t('Select any schemd line to inspect its originating TeX span.')}
								{/if}
							</span>
							<Copy text={source} />
						</div>
						<ol class="schemd-lines">
							{#each source.trimEnd().split('\n') as line, index (index)}
								{@const lineNo = index + 1}
								{@const entry = sourceMap.find((m) => m.schemdLine === lineNo)}
								<li>
									{#if entry}
										<button
											type="button"
											class:active={selectedLine === lineNo}
											onpointerenter={() => (selectedLine = lineNo)}
											onclick={() => {
												selectedLine = lineNo;
												focusTexSpan(entry.line, entry.column, entry.endColumn);
											}}
										>
											<span class="ln">{lineNo}</span>
											<code>{line}</code>
											<span class="span-tag">L{entry.line}:{entry.column}</span>
										</button>
									{:else}
										<div class="blank-line">
											<span class="ln">{lineNo}</span>
											<code>{line || ' '}</code>
										</div>
									{/if}
								</li>
							{/each}
						</ol>
						{#if activeSpan}
							{@const texLines = tex.split('\n')}
							{@const srcLine = texLines[activeSpan.line - 1] ?? ''}
							<div class="tex-highlight-strip">
								<span class="strip-label">TeX L{activeSpan.line}</span>
								<code>
									{srcLine.slice(0, activeSpan.column - 1)}<mark>
										{srcLine.slice(activeSpan.column - 1, activeSpan.endColumn - 1)}
									</mark>{srcLine.slice(activeSpan.endColumn - 1)}
								</code>
							</div>
						{/if}
					{:else}
						<div class="empty-canvas">
							<p>{t('Resolve converter errors to inspect the generated schemd and source map.')}</p>
						</div>
					{/if}
				</div>
			{:else if channel === 'connectivity'}
				<div class="nets-view">
					{#if ok && connectivity.length > 0}
						<p class="nets-intro">
							{t(
								'Canonical net groups verified by connectivityOf(buildNetlist(document)) before returning ok:'
							)}
						</p>
						<ul class="net-list">
							{#each connectivity as net, idx (idx)}
								<li>
									<span class="net-id">Net {idx + 1}</span>
									<div class="net-pins">
										{#each net as pin (pin)}
											<code>{pin}</code>
										{/each}
									</div>
								</li>
							{/each}
						</ul>
					{:else}
						<div class="empty-canvas">
							<p>{t('No verified netlist available while conversion has errors.')}</p>
						</div>
					{/if}
				</div>
			{:else}
				<div class="snippet-view">
					<div class="map-toolbar">
						<span class="map-hint">TypeScript · @schemd/circuitikz</span>
						<Copy text={apiSnippet} />
					</div>
					<pre class="snippet-pre"><code>{apiSnippet}</code></pre>
				</div>
			{/if}
		</div>
	</div>
</section>

<style>
	.ctkz-studio {
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-lg);
		background: var(--bg);
		overflow: hidden;
		margin-top: 1.5rem;
	}
	.studio-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		padding: 0.7rem 1rem;
		border-bottom: 1px solid var(--line);
		background: var(--bg-inset);
	}
	.preset-row,
	.studio-toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.preset-pill,
	.toggle-chip {
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-size: 0.8rem;
		font-weight: 600;
		padding: 0.32rem 0.68rem;
		cursor: pointer;
	}
	.toggle-chip {
		font-family: var(--font-mono);
		font-size: 0.74rem;
	}
	.preset-pill:hover,
	.toggle-chip:hover {
		border-color: var(--accent);
		color: var(--accent);
	}
	.preset-pill[aria-pressed='true'],
	.toggle-chip[aria-pressed='true'] {
		background: var(--mark);
		border-color: var(--accent);
		color: var(--mark-ink);
	}
	.studio-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
	}
	.pane {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.input-pane {
		border-right: 1px solid var(--line);
	}
	.pane-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.55rem 0.9rem;
		border-bottom: 1px solid var(--line);
		background: var(--bg-inset);
		font-size: 0.8rem;
	}
	.bar-actions,
	.bar-links {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.status-pill {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 600;
		padding: 0.14rem 0.5rem;
		border-radius: 999px;
		border: 1px solid var(--line-strong);
		background: var(--bg);
		color: var(--ink);
	}
	.status-pill.ok {
		border-color: var(--schematic-color-emerald);
		color: var(--ink);
	}
	.status-pill.err {
		border-color: var(--schematic-color-rose);
		color: var(--ink);
	}
	.status-pill.busy {
		color: var(--ink-mute);
	}
	.tex-editor {
		width: 100%;
		min-height: 230px;
		flex: 1;
		border: 0;
		padding: 0.9rem 1rem;
		font-family: var(--font-mono);
		font-size: 0.83rem;
		line-height: 1.55;
		background: var(--bg);
		color: var(--ink);
		resize: vertical;
	}
	.tex-editor:focus {
		outline: none;
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--accent) 45%, transparent);
	}
	.diag-tray {
		border-top: 1px solid var(--line);
		display: flex;
		flex-direction: column;
		max-height: 156px;
		overflow: auto;
	}
	.diag-item {
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr);
		align-items: baseline;
		gap: 0.45rem;
		text-align: left;
		border: 0;
		border-bottom: 1px solid var(--line);
		padding: 0.5rem 0.9rem;
		background: var(--bg-inset);
		color: var(--ink);
		font-size: 0.78rem;
		cursor: pointer;
	}
	.diag-item:last-child {
		border-bottom: 0;
	}
	.diag-item:hover {
		background: var(--bg);
	}
	.diag-item.warning {
		border-left: 3px solid var(--schematic-color-amber);
	}
	.diag-item.error {
		border-left: 3px solid var(--schematic-color-rose);
	}
	.diag-loc,
	.diag-code {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		white-space: nowrap;
	}
	.diag-code {
		padding: 0.08rem 0.36rem;
		border-radius: 4px;
		border: 1px solid var(--line-strong);
		background: var(--bg);
		color: var(--ink-mute);
	}
	.diag-msg {
		line-height: 1.4;
	}
	.diag-err {
		margin: 0;
		padding: 0.65rem 0.9rem;
		border-top: 1px solid var(--line);
		color: var(--ink);
		border-left: 3px solid var(--schematic-color-rose);
		font-size: 0.82rem;
	}
	.chan-tabs {
		display: flex;
		flex-wrap: wrap;
		gap: 0.28rem;
	}
	.chan-tabs button {
		border: 1px solid var(--line-strong);
		border-radius: 5px;
		background: var(--bg);
		color: var(--ink-mute);
		font-size: 0.76rem;
		font-weight: 600;
		padding: 0.24rem 0.54rem;
		cursor: pointer;
	}
	.chan-tabs button[aria-selected='true'] {
		background: var(--mark);
		border-color: var(--accent);
		color: var(--mark-ink);
	}
	.link-quiet,
	.link-accent {
		font-size: 0.78rem;
		text-decoration: none;
		white-space: nowrap;
		font-weight: 600;
	}
	.link-quiet {
		color: var(--ink-mute);
	}
	.link-quiet:hover,
	.link-accent {
		color: var(--accent);
	}
	.drawing-wrap {
		flex: 1;
		display: grid;
		place-items: center;
		padding: 1.15rem;
		min-height: 270px;
		background: var(--canvas-dots), var(--bg);
		background-size: 16px 16px;
	}
	.drawing {
		width: 100%;
		display: grid;
		place-items: center;
	}
	.drawing :global(figure) {
		margin: 0;
		width: 100%;
	}
	.drawing :global(svg) {
		display: block;
		width: 100%;
		height: auto;
		max-height: 320px;
	}
	.drawing :global(figcaption) {
		display: none;
	}
	.empty-canvas {
		text-align: center;
		max-width: 34ch;
		color: var(--ink-mute);
		font-size: 0.88rem;
		padding: 1.5rem 1rem;
		background: var(--bg);
		border: 1px solid var(--line);
		border-radius: 8px;
	}
	.empty-canvas strong {
		color: var(--ink);
		display: block;
		margin-bottom: 0.3rem;
	}
	.map-view,
	.nets-view,
	.snippet-view {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 270px;
		background: var(--bg);
	}
	.map-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.45rem 0.9rem;
		border-bottom: 1px solid var(--line);
		font-size: 0.76rem;
		color: var(--ink-mute);
	}
	.schemd-lines {
		list-style: none;
		margin: 0;
		padding: 0.4rem 0;
		flex: 1;
		overflow: auto;
		max-height: 260px;
	}
	.schemd-lines li {
		margin: 0;
	}
	.schemd-lines button,
	.blank-line {
		width: 100%;
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 0.5rem;
		border: 0;
		background: transparent;
		padding: 0.22rem 0.9rem;
		text-align: left;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		color: var(--ink);
	}
	.schemd-lines button {
		cursor: pointer;
	}
	.schemd-lines button:hover,
	.schemd-lines button.active {
		background: color-mix(in srgb, var(--accent) 12%, var(--bg));
	}
	.ln {
		color: var(--ink-mute);
		text-align: right;
		font-size: 0.7rem;
	}
	.span-tag {
		font-size: 0.7rem;
		color: var(--accent);
		font-weight: 600;
		white-space: nowrap;
	}
	.tex-highlight-strip {
		display: flex;
		align-items: baseline;
		gap: 0.55rem;
		padding: 0.55rem 0.9rem;
		border-top: 1px solid var(--line);
		background: var(--bg-inset);
		font-family: var(--font-mono);
		font-size: 0.76rem;
		overflow-x: auto;
	}
	.strip-label {
		color: var(--ink-mute);
		white-space: nowrap;
	}
	.tex-highlight-strip mark {
		background: var(--mark);
		color: var(--mark-ink);
		padding: 0.05rem 0.25rem;
		border-radius: 3px;
	}
	.nets-view {
		padding: 0.9rem;
		gap: 0.75rem;
	}
	.nets-intro {
		margin: 0;
		font-size: 0.84rem;
		color: var(--ink-mute);
	}
	.net-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.45rem;
	}
	.net-list li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.55rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--line);
		border-radius: 6px;
		background: var(--bg-inset);
	}
	.net-id {
		font-family: var(--font-mono);
		font-size: 0.74rem;
		font-weight: 700;
		color: var(--ink-mute);
		min-width: 3.5rem;
	}
	.net-pins {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
	}
	.net-pins code {
		font-family: var(--font-mono);
		font-size: 0.78rem;
		padding: 0.12rem 0.42rem;
		border-radius: 4px;
		background: var(--bg);
		border: 1px solid var(--line-strong);
		color: var(--ink);
	}
	.snippet-pre {
		margin: 0;
		padding: 0.9rem;
		overflow: auto;
		font-family: var(--font-mono);
		font-size: 0.78rem;
		line-height: 1.55;
		flex: 1;
	}
	@media (max-width: 860px) {
		.studio-grid {
			grid-template-columns: 1fr;
		}
		.input-pane {
			border-right: 0;
			border-bottom: 1px solid var(--line);
		}
	}
</style>
