<script lang="ts">
	import ProofButton from '#lib/components/ProofButton.svelte';
	import { inspectDrawing } from '#lib/drawing-inspection.ts';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import {
		CIRCUITIKZ_PRESETS,
		voltageRP,
		toggleVoltageRP,
		changedSources
	} from '#lib/circuitikz-presets.ts';
	import { compileInBrowser } from '#lib/compile-client.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import {
		playgroundHref,
		playgroundTexHref,
		WORKSPACE_LABEL_MODES,
		type WorkspaceLabelMode
	} from '#lib/state-uri.ts';
	import type { CircuitikzConversion, CircuitConnectivity } from '@schemd/circuitikz';
	import { MAX_WORKSPACE_URL_CHARACTERS } from '#lib/state-uri.ts';

	import Copy from './Copy.svelte';

	const { t, href } = useLanguage();

	type Draft = { tex?: string; title?: string; strict: boolean; labels: WorkspaceLabelMode };
	type Preview = { source: string; title: string; labels?: WorkspaceLabelMode };
	let {
		initial,
		coreVersion,
		activePresetRequest,
		draft,
		onDraft,
		onPreview,
		onAdopt,
		canAdopt = true,
		onPolarity,
		onHighlightLine
	}: {
		initial?: Pick<CircuitikzConversion, 'sourceMap' | 'diagnostics'> &
			Preview & { presetId: string; svg: string; connectivity: CircuitConnectivity; tex: string };
		coreVersion: string;
		activePresetRequest?: { readonly id: string; readonly nonce: number };
		draft?: Draft;
		onDraft?: (draft: Required<Draft>) => void;
		onPreview?: (patch: Preview | undefined) => void;
		canAdopt?: boolean;
		onAdopt?: (patch: Preview) => void;
		onPolarity?: (ids: string[]) => void;
		onHighlightLine?: (line: number) => void;
	} = $props();
	import { untrack } from 'svelte';
	const first = untrack(() => initial);
	const start = untrack(() => draft);
	const sample = CIRCUITIKZ_PRESETS[0]!;
	let tex = $state(first?.tex ?? start?.tex ?? sample.tex);
	let title = $state(first?.title ?? start?.title ?? (start?.tex ? 'CircuiTikZ' : sample.title));
	let labels = $state<WorkspaceLabelMode>(start?.labels ?? 'both');
	let strict = $state(start?.strict ?? false);
	let channel = $state<'drawing' | 'schemd' | 'connectivity' | 'snippet'>(
		first ? 'drawing' : 'schemd'
	);
	let ok = $state(!!first);
	let source = $state(first?.source ?? '');
	let svg = $state(first?.svg ?? '');
	let sourceMap = $state<CircuitikzConversion['sourceMap']>(first?.sourceMap ?? []);
	let connectivity = $state<CircuitConnectivity>(first?.connectivity ?? []);
	let diagnostics = $state<CircuitikzConversion['diagnostics']>(first?.diagnostics ?? []);
	let errorMessage = $state('');
	let busy = $state(!first);
	let selectedLine = $state<number | undefined>();
	let editorEl = $state<HTMLTextAreaElement>();
	const presetId = $derived(CIRCUITIKZ_PRESETS.find((p) => p.tex === tex)?.id);
	let lastNonce = 0;
	let previous: { tex: string; source: string } | undefined;
	let changed = $state<string[]>([]);
	function polarity(input: string, output: string) {
		changed =
			previous && input !== previous.tex && toggleVoltageRP(previous.tex) === input
				? changedSources(previous.source, output)
				: [];
		previous = { tex: input, source: output };
		onPolarity?.(untrack(() => changed));
	}
	$effect(() => {
		if (activePresetRequest && activePresetRequest.nonce !== lastNonce) {
			lastNonce = activePresetRequest.nonce;
			const target = CIRCUITIKZ_PRESETS.find((p) => p.id === activePresetRequest.id);
			if (target) loadPreset(target.id);
		}
	});

	const hasVoltageDirRP = $derived(voltageRP(tex));
	const playgroundLink = $derived(playgroundHref(coreVersion, { source, title, labels }));
	const texLink = $derived(playgroundTexHref(coreVersion, { tex, title, strict, labels }));

	const labelOption = $derived(labels === 'both' ? '' : `, labels: '${labels}'`);
	const apiSnippet = $derived(
		`import { convertCircuitikz } from '@schemd/circuitikz';\nimport { compileSchematic } from '@schemd/core';\n\nconst tex = ${JSON.stringify(tex)};\nconst result = convertCircuitikz(tex, { title: ${JSON.stringify(title)}${strict ? ', strict: true' : ''}${labelOption} });\nif (result.ok && result.source !== undefined && result.fence !== undefined) {\n  const { svg, sheet } = compileSchematic(result.source, result.fence);\n}`
	);

	const activeSpan = $derived(
		selectedLine === undefined
			? undefined
			: sourceMap.find((entry) => entry.schemdLine === selectedLine)
	);

	const warningCount = $derived(diagnostics.filter((d) => d.severity === 'warning').length);
	const firstError = $derived(diagnostics.find((d) => d.severity === 'error'));
	const errorCount = $derived(diagnostics.filter((d) => d.severity === 'error').length);

	$effect(() => {
		const current = { tex, title, strict, labels };
		if (first && first.tex === tex && first.title === title && !strict && labels === 'both') {
			source = first.source;
			polarity(tex, first.source);
			svg = first.svg;
			connectivity = first.connectivity;
			diagnostics = first.diagnostics;
			sourceMap = first.sourceMap;
			ok = true;
			busy = false;
			selectedLine = undefined;
			errorMessage = '';
			return;
		}
		onDraft?.(current);
		onPreview?.(undefined);
		const control = new AbortController();
		busy = true;
		ok = false;
		svg = '';
		source = '';
		sourceMap = [];
		connectivity = [];
		diagnostics = [];
		selectedLine = undefined;
		errorMessage = '';
		const timer = setTimeout(async () => {
			try {
				const res = await fetch('/api/circuitikz', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(current),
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
				source = data.source;
				polarity(current.tex, data.source);
				sourceMap = Array.isArray(data.sourceMap) ? data.sourceMap : [];
				connectivity = Array.isArray(data.connectivity) ? data.connectivity : [];
				selectedLine = sourceMap[0]?.schemdLine;

				if (onPreview) {
					ok = true;
					onPreview({
						source: data.source,
						title: data.fence?.title ?? current.title,
						labels: current.labels
					});
					return;
				}
				const compiled = await compileInBrowser(
					{
						source: data.source,
						width: 760,
						height: 440,
						autoBounds: true,
						title: data.fence?.title ?? title,
						mode: 'full',
						technical: true,
						labels: current.labels,
						standard: 'ieee'
					},
					control.signal
				);
				if (control.signal.aborted) return;
				if (compiled?.ok) {
					svg = compiled.svg;
					ok = true;
				} else {
					errorMessage = t('Conversion failed');
				}
			} catch {
				if (!control.signal.aborted) {
					errorMessage = 'CircuiTikZ service unavailable.';
				}
			} finally {
				if (!control.signal.aborted) busy = false;
			}
		}, 160);
		return () => {
			clearTimeout(timer);
			control.abort();
		};
	});
	function loadPreset(id: string): void {
		const found = CIRCUITIKZ_PRESETS.find((p) => p.id === id);
		if (!found) return;
		tex = found.tex;
		title = found.title;
		strict = Boolean(found.strict);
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

<section
	class="ctkz-studio"
	class:docked={!!onAdopt}
	aria-label={onAdopt ? t('CircuiTikZ Studio') : t('Interactive CircuiTikZ converter')}
>
	<div class="studio-head">
		<select
			class="preset-select"
			aria-label={t('CircuiTikZ presets')}
			value={presetId ?? ''}
			onchange={(event) => loadPreset(event.currentTarget.value)}
		>
			<option disabled value="">{t('Custom')}</option>
			{#each CIRCUITIKZ_PRESETS as preset (preset.id)}
				<option value={preset.id}>{t(preset.label)}</option>
			{/each}
		</select>
		<div class="studio-toggles">
			{#if !onAdopt}<ProofButton
					{tex}
					disabled={!ok || busy}
					request={{
						source,
						title,
						labels,
						mode: 'full',
						width: 760,
						height: 440,
						autoBounds: true
					}}
				/>{/if}
			<label class="visibility">
				{t('Labels')}
				<select bind:value={labels} class="preset-select">
					{#each WORKSPACE_LABEL_MODES as mode}<option value={mode}>{t(mode)}</option>{/each}
				</select>
			</label>
			<button
				type="button"
				class="toggle-chip"
				aria-pressed={hasVoltageDirRP}
				onclick={() => (tex = toggleVoltageRP(tex))}
				title={t('Toggle [voltage dir=RP] battery polarity')}
			>
				voltage RP
			</button>
			<button
				type="button"
				class="toggle-chip"
				aria-pressed={strict}
				onclick={() => (strict = !strict)}
				title={t('Promote presentation warnings to errors')}
			>
				{t('Strict')}
			</button>
		</div>
	</div>

	{#if ok && changed.length}<output class="changes">
			{t('Polarity changed for {0}', [changed.join(', ')])}
		</output>{/if}
	<div class="studio-grid">
		<div class="pane input-pane">
			<div class="pane-bar">
				<strong>{onAdopt ? 'LaTeX' : 'CircuiTikZ LaTeX'}</strong>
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
			<CodeEditor
				language="tex"
				compact
				bind:field={editorEl}
				bind:value={tex}
				maxLength={131072}
				ariaLabel={onAdopt ? 'CircuiTikZ LaTeX source' : 'CircuiTikZ LaTeX input'}
				errorLine={firstError?.line ? firstError.line - 1 : undefined}
			/>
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
					{#if !onAdopt}
						<button
							type="button"
							role="tab"
							aria-selected={channel === 'drawing'}
							onclick={() => (channel = 'drawing')}
						>
							{t('Drawing')}
						</button>{/if}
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
					{#if onAdopt}
						<button
							class="btn btn-solid"
							disabled={!canAdopt || !ok || busy}
							onclick={() => onAdopt?.({ source, title, labels })}
						>
							{t('Adopt into schemd editor')}
						</button>
					{:else}
						{#if ok && playgroundLink.length < MAX_WORKSPACE_URL_CHARACTERS}<a
								class="link-quiet"
								href={href(playgroundLink)}
							>
								{t('Open in playground')} ↗
							</a>{/if}
						{#if texLink.length < MAX_WORKSPACE_URL_CHARACTERS}<a
								class="link-accent"
								href={href(texLink)}
							>
								{t('Edit TeX in playground')}
							</a>{/if}{/if}
				</div>
			</div>

			{#if channel === 'drawing'}
				<div class="drawing-wrap">
					{#if busy}<div class="empty-canvas">{t('Converting…')}</div>{:else if ok && svg}
						<div class="drawing" use:inspectDrawing={{ svg, changed, enabled: true }}>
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
						<CodeEditor
							readonly
							compact
							fit
							ariaLabel="Generated schemd"
							value={source.trimEnd()}
							mappedLine={selectedLine === undefined ? undefined : selectedLine - 1}
							onpick={(index) => {
								const entry = sourceMap.find((item) => item.schemdLine === index + 1);
								if (entry) {
									selectedLine = index + 1;
									onHighlightLine?.(index);
									focusTexSpan(entry.line, entry.column, entry.endColumn);
								}
							}}
						/>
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
					<CodeEditor
						readonly
						compact
						fit
						language="plain"
						ariaLabel="TypeScript"
						value={apiSnippet}
					/>
				</div>
			{/if}
		</div>
	</div>
</section>

<style>
	.changes {
		display: block;
		color: var(--accent);
		font: 0.8rem var(--font-mono);
		padding: 0.4rem 0.8rem;
	}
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
	.visibility {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.8rem;
	}
	.studio-toggles {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.preset-select,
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
	.preset-select:hover,
	.toggle-chip:hover {
		border-color: var(--accent);
		color: var(--accent);
	}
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
		border-radius: var(--radius-sm);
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
	.input-pane :global(.editor) {
		border: none;
		border-radius: 0;
		flex: 1 0 14.5rem;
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
	@media (max-width: 860px) {
		.studio-grid {
			grid-template-columns: 1fr;
		}
		.input-pane {
			border-right: 0;
			border-bottom: 1px solid var(--line);
		}
	}

	.docked {
		border: 0;
		border-radius: 0;
		display: flex;
		flex-direction: column;
		margin: 0;
		flex: 1 0 34rem;
	}
	.docked .studio-grid {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-height: 0;
	}
	.docked .input-pane {
		border-right: 0;
		flex: 1;
		min-height: 12rem;
	}
	.docked .input-pane :global(.editor) {
		flex: 1 0 8rem;
		--editor-min: 8rem;
	}
	.docked .output-pane {
		max-height: 45%;
		overflow: auto;
		min-height: 10rem;
		border-top: 1px solid var(--line);
	}
	.docked .output-pane .pane-bar {
		position: sticky;
		top: 0;
		z-index: 3;
	}
	.docked .btn {
		font-size: 0.8rem;
		min-height: 2rem;
		padding: 0.32rem 0.65rem;
	}
	.preset-select {
		max-width: 100%;
		min-height: 2rem;
	}
	.docked .studio-head {
		padding: 0.6rem 0.8rem;
	}
	@media (max-width: 860px) {
		.docked {
			flex-basis: 29rem;
		}
		.docked .output-pane {
			min-height: 9rem;
		}
		.docked .studio-head {
			gap: 0.3rem;
			padding-inline: 0.6rem;
		}
		.docked .toggle-chip {
			padding-inline: 0.4rem;
		}
	}
	.docked .empty-canvas {
		min-height: 5rem;
	}
	.docked .diag-tray {
		max-height: 8rem;
		overflow: auto;
	}
	.docked .map-view {
		overflow: visible;
	}
</style>
