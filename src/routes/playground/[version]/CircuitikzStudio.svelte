<script lang="ts">
	import { CIRCUITIKZ_PRESETS } from '#lib/circuitikz-presets.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { playgroundTexHref } from '#lib/state-uri.ts';

	const { t, href } = useLanguage();

	interface SourceMapEntry {
		readonly line: number;
		readonly column: number;
		readonly endColumn: number;
		readonly schemdLine: number;
	}

	interface CircuitikzDiagnostic {
		readonly code: string;
		readonly severity: 'error' | 'warning';
		readonly message: string;
		readonly line?: number;
		readonly column?: number;
		readonly endColumn?: number;
	}

	interface ConnectivityNet {
		readonly terminals: readonly string[];
	}

	interface ConvertResponse {
		readonly ok: boolean;
		readonly source?: string;
		readonly message?: string;
		readonly sourceMap?: readonly SourceMapEntry[];
		readonly diagnostics?: readonly CircuitikzDiagnostic[];
		readonly connectivity?: readonly ConnectivityNet[];
		readonly ms?: number;
	}

	let {
		version,
		packageVersion,
		initialTex,
		initialTitle,
		initialStrict = false,
		onPreview,
		onAdopt,
		onHighlightLine,
		onNotify
	}: {
		version: string;
		packageVersion: string;
		initialTex?: string;
		initialTitle?: string;
		initialStrict?: boolean;
		onPreview: (preview: { source: string; title: string } | undefined) => void;
		onAdopt: (patch: { source: string; title: string; autoBounds: true }) => void;
		onHighlightLine: (zeroBasedLine: number) => void;
		onNotify: (message: string) => void;
	} = $props();

	const defaultPreset = CIRCUITIKZ_PRESETS[0]!;
	const matchingPreset = $derived(
		CIRCUITIKZ_PRESETS.find((preset) => preset.tex.trim() === tex.trim())
	);

	function startingTex(): string {
		return initialTex && initialTex.trim() !== '' ? initialTex : defaultPreset.tex;
	}
	function startingTitle(): string {
		return initialTitle && initialTitle.trim() !== ''
			? initialTitle
			: initialTex
				? 'CircuiTikZ schematic'
				: defaultPreset.title;
	}
	function startingStrict(): boolean {
		return initialStrict;
	}

	let tex = $state(startingTex());
	let texTitle = $state(startingTitle());
	let strict = $state(startingStrict());
	let inspectorTab = $state<'map' | 'nets' | 'diagnostics'>('map');
	let selectedSchemdLine = $state<number | undefined>(undefined);
	let texInput = $state<HTMLTextAreaElement | undefined>(undefined);

	let busy = $state(false);
	let convertedSource = $state('');
	let sourceMap = $state<readonly SourceMapEntry[]>([]);
	let diagnostics = $state<readonly CircuitikzDiagnostic[]>([]);
	let connectivity = $state<readonly ConnectivityNet[]>([]);
	let convertMs = $state<number | undefined>(undefined);
	let errorMessage = $state('');

	let generation = 0;

	const hasRpDir = $derived(/\\begin\s*\{circuitikz\}\s*\[[^\]]*voltage dir\s*=\s*RP/.test(tex));
	const errorCount = $derived(diagnostics.filter((d) => d.severity === 'error').length);
	const warningCount = $derived(diagnostics.filter((d) => d.severity === 'warning').length);

	export function loadTex(nextTex: string, nextTitle?: string): void {
		tex = nextTex;
		if (nextTitle) texTitle = nextTitle;
		selectedSchemdLine = undefined;
	}

	function selectPreset(id: string): void {
		const preset = CIRCUITIKZ_PRESETS.find((p) => p.id === id);
		if (!preset) return;
		tex = preset.tex;
		texTitle = preset.title;
		strict = false;
		selectedSchemdLine = undefined;
		inspectorTab = id === 'diagnostics' ? 'diagnostics' : 'map';
	}

	function toggleRpDir(): void {
		if (hasRpDir) {
			tex = tex.replace(
				/\\begin\{circuitikz\}\[\s*voltage dir\s*=\s*RP\s*\]/,
				'\\begin{circuitikz}'
			);
			tex = tex.replace(/,\s*voltage dir\s*=\s*RP/, '').replace(/voltage dir\s*=\s*RP\s*,\s*/, '');
		} else if (/\\begin\{circuitikz\}\[/.test(tex)) {
			tex = tex.replace(/\\begin\{circuitikz\}\[/, '\\begin{circuitikz}[voltage dir=RP, ');
		} else {
			tex = tex.replace(/\\begin\{circuitikz\}/, '\\begin{circuitikz}[voltage dir=RP]');
		}
	}

	function selectTexRange(line: number, column = 1, endColumn?: number): void {
		const el = texInput;
		if (!el) return;
		const lines = el.value.split('\n');
		const clampedLine = Math.max(1, Math.min(lines.length, line));
		const start = lines
			.slice(0, clampedLine - 1)
			.reduce((sum, current) => sum + current.length + 1, 0);
		const lineLen = lines[clampedLine - 1]?.length ?? 0;
		const from = start + Math.max(0, Math.min(lineLen, column - 1));
		const to =
			endColumn !== undefined
				? start + Math.max(from - start, Math.min(lineLen, endColumn - 1))
				: start + lineLen;
		el.focus();
		el.setSelectionRange(from, to);
	}

	function inspectMappedLine(schemdLine: number): void {
		selectedSchemdLine = schemdLine;
		onHighlightLine(schemdLine - 1);
		const entry = sourceMap.find((m) => m.schemdLine === schemdLine);
		if (entry) selectTexRange(entry.line, entry.column, entry.endColumn);
	}

	async function copyTexLink(): Promise<void> {
		try {
			const url = new URL(
				href(playgroundTexHref(version, { tex, title: texTitle, strict })),
				location.origin
			).href;
			await navigator.clipboard.writeText(url);
			onNotify(t('CircuiTikZ share link copied.'));
		} catch {
			onNotify(t('Clipboard access was denied.'));
		}
	}

	$effect(() => {
		const currentTex = tex;
		const currentTitle = texTitle;
		const currentStrict = strict;
		const token = ++generation;
		const controller = new AbortController();
		busy = true;

		const timer = setTimeout(async () => {
			try {
				const response = await fetch('/api/circuitikz', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						tex: currentTex,
						title: currentTitle,
						strict: currentStrict
					}),
					signal: controller.signal
				});
				const payload = (await response.json()) as ConvertResponse;
				if (token !== generation || controller.signal.aborted) return;

				diagnostics = payload.diagnostics ?? [];
				convertMs = payload.ms;

				if (payload.ok && typeof payload.source === 'string') {
					convertedSource = payload.source;
					sourceMap = payload.sourceMap ?? [];
					connectivity = payload.connectivity ?? [];
					errorMessage = '';
					onPreview({ source: payload.source, title: currentTitle });
					if (diagnostics.length > 0 && inspectorTab === 'map' && currentStrict) {
						inspectorTab = 'diagnostics';
					}
				} else {
					convertedSource = '';
					sourceMap = [];
					connectivity = [];
					errorMessage =
						payload.message ??
						payload.diagnostics?.[0]?.message ??
						t('CircuiTikZ conversion failed.');
					inspectorTab = 'diagnostics';
					onPreview(undefined);
				}
			} catch {
				if (token !== generation || controller.signal.aborted) return;
				errorMessage = t('CircuiTikZ service unavailable.');
				onPreview(undefined);
			} finally {
				if (token === generation) busy = false;
			}
		}, 140);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
</script>

<section class="ctz-studio" aria-label={t('CircuiTikZ Studio')}>
	<div class="ctz-topbar">
		<div class="ctz-presets" role="group" aria-label={t('CircuiTikZ presets')}>
			{#each CIRCUITIKZ_PRESETS as preset (preset.id)}
				<button
					type="button"
					class="ctz-preset-btn"
					class:active={matchingPreset?.id === preset.id}
					onclick={() => selectPreset(preset.id)}
				>
					{t(preset.label)}
				</button>
			{/each}
		</div>
		<div class="ctz-options">
			<label class="ctz-toggle" title={t('Accept passive sign convention (voltage dir=RP)')}>
				<input type="checkbox" checked={hasRpDir} onchange={toggleRpDir} />
				<code>voltage dir=RP</code>
			</label>
			<label class="ctz-toggle" title={t('Promote CircuiTikZ warnings into hard errors')}>
				<input type="checkbox" bind:checked={strict} />
				<code>strict</code>
			</label>
		</div>
	</div>

	<div class="ctz-editor-wrap">
		<div class="ctz-editor-head">
			<label for="playground-ctz-tex" class="microlabel">
				{t('CircuiTikZ LaTeX')} · <code>@schemd/circuitikz {packageVersion}</code>
			</label>
			<span
				class="ctz-status"
				class:error={Boolean(errorMessage)}
				class:warn={warningCount > 0 && !errorMessage}
			>
				{#if busy}
					{t('Converting…')}
				{:else if errorMessage}
					{errorCount > 0 ? t('{0} error(s)', [errorCount]) : t('Conversion failed')}
				{:else if warningCount > 0}
					✓ {t('{0} nets', [connectivity.length])} · {t('{0} warning(s)', [warningCount])}
				{:else}
					✓ {t('{0} nets verified', [connectivity.length])}{#if convertMs !== undefined}
						· {convertMs} ms{/if}
				{/if}
			</span>
		</div>
		<textarea
			id="playground-ctz-tex"
			bind:this={texInput}
			bind:value={tex}
			class="ctz-textarea"
			spellcheck="false"
			maxlength="131072"
			aria-label={t('CircuiTikZ LaTeX source')}></textarea>
	</div>

	<div class="ctz-actionbar">
		<button
			type="button"
			class="ctz-adopt"
			disabled={!convertedSource || busy}
			onclick={() => {
				if (!convertedSource) return;
				onAdopt({ source: convertedSource, title: texTitle, autoBounds: true });
			}}
		>
			{t('Adopt into schemd editor')} →
		</button>
		<button type="button" class="ctz-secondary" onclick={copyTexLink}>
			{t('Copy TeX link')}
		</button>
	</div>

	<div class="ctz-inspector">
		<div class="ctz-tabs" role="tablist" aria-label={t('CircuiTikZ output inspector')}>
			<button
				type="button"
				role="tab"
				aria-selected={inspectorTab === 'map'}
				onclick={() => (inspectorTab = 'map')}
			>
				{t('schemd & map')}
				{#if sourceMap.length > 0}<span class="ctz-count">{sourceMap.length}</span>{/if}
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={inspectorTab === 'nets'}
				onclick={() => (inspectorTab = 'nets')}
			>
				{t('Nets')}
				{#if connectivity.length > 0}<span class="ctz-count">{connectivity.length}</span>{/if}
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={inspectorTab === 'diagnostics'}
				onclick={() => (inspectorTab = 'diagnostics')}
			>
				{t('Diagnostics')}
				{#if diagnostics.length > 0}
					<span class="ctz-count" class:danger={errorCount > 0}>{diagnostics.length}</span>
				{/if}
			</button>
		</div>

		<div class="ctz-panel">
			{#if inspectorTab === 'map'}
				{#if convertedSource}
					<p class="ctz-hint">
						{t('Click any generated line to highlight its TeX span and canvas element.')}
					</p>
					<ol class="ctz-map-list">
						{#each convertedSource.split('\n') as line, idx (idx)}
							{@const lineNum = idx + 1}
							{@const mapEntry = sourceMap.find((m) => m.schemdLine === lineNum)}
							<li>
								<button
									type="button"
									class="ctz-map-row"
									class:selected={selectedSchemdLine === lineNum}
									onclick={() => inspectMappedLine(lineNum)}
								>
									<span class="ctz-ln">{lineNum}</span>
									<code class="ctz-code">{line}</code>
									{#if mapEntry}
										<span class="ctz-span-tag">TeX L{mapEntry.line}:{mapEntry.column}</span>
									{/if}
								</button>
							</li>
						{/each}
					</ol>
				{:else}
					<p class="ctz-empty">{errorMessage || t('No converted schemd output yet.')}</p>
				{/if}
			{:else if inspectorTab === 'nets'}
				{#if connectivity.length > 0}
					<p class="ctz-hint">
						{t('Canonical electrical nets verified by connectivityOf().')}
					</p>
					<ul class="ctz-net-list">
						{#each connectivity as net, idx (idx)}
							<li>
								<span class="ctz-net-id">N{idx + 1}</span>
								<span class="ctz-net-terms">
									{#each net.terminals as term (term)}<code>{term}</code>{/each}
								</span>
							</li>
						{/each}
					</ul>
				{:else}
					<p class="ctz-empty">{t('No verified nets available for this input.')}</p>
				{/if}
			{:else}
				{#if diagnostics.length > 0}
					<ul class="ctz-diag-list">
						{#each diagnostics as diag, idx (`${diag.code}:${diag.line ?? 0}:${idx}`)}
							<li>
								<button
									type="button"
									class="ctz-diag-row"
									class:is-error={diag.severity === 'error'}
									onclick={() => {
										if (diag.line) selectTexRange(diag.line, diag.column ?? 1, diag.endColumn);
									}}
								>
									<span class="ctz-sev" class:is-error={diag.severity === 'error'}>
										{t(diag.severity)}
									</span>
									{#if diag.line}
										<span class="ctz-loc">L{diag.line}:{diag.column ?? 1}</span>
									{/if}
									<code class="ctz-diag-code">{diag.code}</code>
									<span class="ctz-diag-msg">{diag.message}</span>
								</button>
							</li>
						{/each}
					</ul>
				{:else if errorMessage}
					<p class="ctz-empty ctz-error-text">{errorMessage}</p>
				{:else}
					<p class="ctz-empty">{t('Clean conversion — zero warnings or errors.')}</p>
				{/if}
			{/if}
		</div>
	</div>
</section>

<style>
	.ctz-studio {
		display: flex;
		flex-direction: column;
		flex: 1 1 0;
		min-block-size: 0;
		background: var(--bg);
	}

	.ctz-topbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-inset);
	}

	.ctz-presets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}

	.ctz-preset-btn {
		padding: 0.22rem 0.55rem;
		font-size: var(--text-2xs);
		font-weight: 500;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: var(--bg);
		color: var(--ink-mute);
		cursor: pointer;
		transition:
			border-color 0.15s ease,
			color 0.15s ease,
			background-color 0.15s ease;

		&:hover {
			border-color: var(--line-strong);
			color: var(--ink);
		}

		&.active {
			background: var(--accent);
			border-color: var(--accent);
			color: var(--accent-ink);
		}
	}

	.ctz-options {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.ctz-toggle {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: var(--text-2xs);
		color: var(--ink-mute);
		cursor: pointer;

		& code {
			font-family: var(--font-mono);
			font-size: 0.72rem;
		}
	}

	.ctz-editor-wrap {
		display: flex;
		flex-direction: column;
		flex: 1 1 11rem;
		min-block-size: 9.5rem;
		border-block-end: 1px solid var(--line);
	}

	.ctz-editor-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding: 0.35rem var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-raised);
	}

	.ctz-status {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--ink-mute);

		&.warn {
			color: var(--schematic-color-amber, var(--accent));
		}

		&.error {
			color: var(--danger);
		}
	}

	.ctz-textarea {
		flex: 1 1 auto;
		inline-size: 100%;
		min-block-size: 7.5rem;
		padding: var(--space-2) var(--space-3);
		border: 0;
		resize: none;
		background: var(--bg);
		color: var(--ink);
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.55;
		tab-size: 2;

		&:focus {
			outline: none;
		}
	}

	.ctz-actionbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2) var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-raised);
	}

	.ctz-adopt {
		padding: 0.36rem 0.75rem;
		border: 1px solid var(--accent);
		border-radius: var(--radius-sm);
		background: var(--accent);
		color: var(--accent-ink);
		font-size: var(--text-xs);
		font-weight: 600;
		cursor: pointer;

		&:disabled {
			opacity: 0.5;
			cursor: not-allowed;
		}
	}

	.ctz-secondary {
		padding: 0.36rem 0.65rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--bg);
		color: var(--ink);
		font-size: var(--text-xs);
		cursor: pointer;

		&:hover {
			border-color: var(--accent);
			color: var(--accent);
		}
	}

	.ctz-inspector {
		display: flex;
		flex-direction: column;
		flex: 1 1 10rem;
		min-block-size: 8.5rem;
		max-block-size: 40%;
	}

	.ctz-tabs {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.3rem var(--space-3);
		border-block-end: 1px solid var(--line);
		background: var(--bg-inset);

		& button {
			display: inline-flex;
			align-items: center;
			gap: 0.35rem;
			padding: 0.2rem 0.55rem;
			border: 1px solid transparent;
			border-radius: var(--radius-sm);
			background: transparent;
			color: var(--ink-mute);
			font-size: var(--text-2xs);
			font-weight: 600;
			cursor: pointer;

			&[aria-selected='true'] {
				background: var(--bg);
				border-color: var(--line-strong);
				color: var(--ink);
			}
		}
	}

	.ctz-count {
		padding: 0.02rem 0.35rem;
		border-radius: 999px;
		background: var(--bg-raised);
		border: 1px solid var(--line);
		font-family: var(--font-mono);
		font-size: 0.68rem;

		&.danger {
			background: var(--danger);
			border-color: var(--danger);
			color: var(--accent-ink);
		}
	}

	.ctz-panel {
		flex: 1 1 auto;
		overflow: auto;
		padding: var(--space-2) var(--space-3);
		font-size: var(--text-xs);
	}

	.ctz-hint {
		margin: 0 0 var(--space-2);
		color: var(--ink-mute);
		font-size: var(--text-2xs);
	}

	.ctz-empty {
		margin: 0;
		color: var(--ink-mute);
	}

	.ctz-error-text {
		color: var(--danger);
		font-family: var(--font-mono);
	}

	.ctz-map-list,
	.ctz-net-list,
	.ctz-diag-list {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 2px;
	}

	.ctz-map-row {
		display: grid;
		grid-template-columns: 1.75rem minmax(0, 1fr) auto;
		align-items: baseline;
		gap: var(--space-2);
		inline-size: 100%;
		padding: 0.22rem 0.4rem;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink);
		text-align: left;
		cursor: pointer;

		&:hover {
			background: var(--bg-inset);
			border-color: var(--line);
		}

		&.selected {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--line-strong);
		}
	}

	.ctz-ln {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--ink-mute);
		text-align: right;
	}

	.ctz-code {
		font-family: var(--font-mono);
		font-size: 0.76rem;
		overflow-wrap: anywhere;
	}

	.ctz-span-tag {
		font-family: var(--font-mono);
		font-size: 0.68rem;
		color: var(--ink-mute);
		white-space: nowrap;
	}

	.ctz-net-list li {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		padding: 0.28rem 0.4rem;
		border-block-end: 1px solid var(--line);
	}

	.ctz-net-id {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		font-weight: 700;
		color: var(--accent);
		min-inline-size: 1.8rem;
	}

	.ctz-net-terms {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;

		& code {
			padding: 0.05rem 0.35rem;
			border-radius: var(--radius-sm);
			background: var(--bg-inset);
			border: 1px solid var(--line);
			font-family: var(--font-mono);
			font-size: 0.74rem;
		}
	}

	.ctz-diag-row {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.4rem;
		inline-size: 100%;
		padding: 0.35rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--bg-inset);
		color: var(--ink);
		text-align: left;
		cursor: pointer;

		&.is-error {
			border-color: color-mix(in srgb, var(--danger) 50%, var(--line));
			background: color-mix(in srgb, var(--danger) 8%, var(--bg));
		}

		&:hover {
			border-color: var(--accent);
		}
	}

	.ctz-sev {
		padding: 0.05rem 0.35rem;
		border-radius: var(--radius-sm);
		font-family: var(--font-mono);
		font-size: 0.68rem;
		font-weight: 700;
		text-transform: uppercase;
		background: var(--mark);
		color: var(--mark-ink);

		&.is-error {
			background: var(--danger);
			color: var(--accent-ink);
		}
	}

	.ctz-loc,
	.ctz-diag-code {
		font-family: var(--font-mono);
		font-size: 0.74rem;
		color: var(--ink-mute);
	}

	.ctz-diag-msg {
		flex: 1 1 12rem;
		font-size: 0.78rem;
	}
</style>
