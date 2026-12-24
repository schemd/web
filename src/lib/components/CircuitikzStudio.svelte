<script lang="ts">
	/** CircuiTikZ for the playground. It is read in the page, and every generated line keeps its origin. */
	import { untrack, type ComponentProps } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import {
		CIRCUITIKZ_PRESETS,
		VOLTAGE_DIRECTIONS,
		voltageDirection,
		setVoltageDirection
	} from '#lib/circuitikz-presets.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { importTex } from '#lib/packages/client.ts';
	import {
		MAX_WORKSPACE_STATE_CHARACTERS,
		WORKSPACE_LABEL_MODES,
		type WorkspaceLabelMode
	} from '#lib/state-uri.ts';
	import type { CircuitikzConversion } from '@schemd/circuitikz';
	const { t } = useLanguage();

	type Draft = { tex?: string; title?: string; strict: boolean; labels: WorkspaceLabelMode };
	let {
		draft,
		onDraft,
		onPreview,
		onHighlightLine,
		lineNets,
		ontrace,
		onpick
	}: {
		draft: Draft;
		/** `edited` is false for the text this editor opened with, which nobody typed. */
		onDraft: (draft: Required<Draft>, edited: boolean) => void;
		onPreview: (
			patch:
				| {
						source: string;
						title: string;
						labels: WorkspaceLabelMode;
						spans: CircuitikzConversion['sourceMap'];
				  }
				| undefined
		) => void;
		/** A generated line, counted from zero, that the reader chose. */
		onHighlightLine?: (line: number) => void;
		lineNets?: ComponentProps<typeof CodeEditor>['lineNets'];
		ontrace?: (line: number | undefined) => void;
		onpick?: (line: number) => void;
	} = $props();

	const start = untrack(() => draft);
	const sample = CIRCUITIKZ_PRESETS[0]!;
	let tex = $state(start.tex ?? sample.tex);
	let title = $state(start.title || (start.tex ? 'CircuiTikZ' : sample.title));
	let labels = $state<WorkspaceLabelMode>(start.labels);
	let strict = $state(start.strict);
	/* Opening a file or renaming the circuit changes the draft from outside. */
	$effect(() => {
		const next = draft;
		untrack(() => {
			if (next.tex !== undefined && next.tex !== tex) tex = next.tex;
			if (next.title && next.title !== title) title = next.title;
		});
	});

	let made = $state.raw<CircuitikzConversion>();
	let failed = $state('');
	let field = $state<HTMLTextAreaElement>();
	let line = $state<number>();
	const origin = $derived(made?.sourceMap.find((entry) => entry.schemdLine === line));
	const firstError = $derived(made?.diagnostics.find((entry) => entry.severity === 'error'));

	let turn = 0;
	let opened = false;
	$effect(() => {
		const current = { tex, title, strict, labels };
		untrack(() => {
			onDraft(current, opened);
			opened = true;
			onPreview(undefined);
		});
		const mine = ++turn;
		failed = '';
		const timer = setTimeout(async () => {
			try {
				const result = await importTex(tex, { title, strict, labels });
				if (mine !== turn) return;
				made = result;
				line = undefined;
				if (result.ok && result.source !== undefined)
					onPreview({
						source: result.source,
						title: result.fence?.title ?? title,
						labels,
						spans: result.sourceMap
					});
			} catch (error) {
				if (mine !== turn) return;
				made = undefined;
				failed = error instanceof Error ? error.message : String(error);
			}
		}, 160);
		return () => {
			clearTimeout(timer);
			turn += 1;
		};
	});

	function select(at: number, column: number, endColumn: number): void {
		if (!field) return;
		const lines = field.value.split('\n');
		const offset = lines.slice(0, at - 1).reduce((sum, text) => sum + text.length + 1, 0);
		field.focus();
		field.setSelectionRange(offset + column - 1, offset + endColumn - 1);
	}
</script>

<section class="ctkz-studio" aria-label={t('{0} editor', ['CircuiTikZ'])}>
	<div class="settings">
		<select
			class="field"
			aria-label={t('CircuiTikZ presets')}
			value={CIRCUITIKZ_PRESETS.find((preset) => preset.tex === tex)?.id ?? ''}
			onchange={(event) => {
				const preset = CIRCUITIKZ_PRESETS.find((item) => item.id === event.currentTarget.value);
				if (!preset) return;
				tex = preset.tex;
				title = preset.title;
				strict = Boolean(preset.strict);
			}}
		>
			<option disabled value="">{t('Your own')}</option>
			{#each CIRCUITIKZ_PRESETS as preset (preset.id)}
				<option value={preset.id}>{t(preset.label)}</option>
			{/each}
		</select>
		<details>
			<summary>{t('Options')}</summary>
			<div class="options">
				<label>
					<span>{t('Labels')}</span>
					<select class="field" bind:value={labels}>
						{#each WORKSPACE_LABEL_MODES as mode (mode)}<option value={mode}>
								{t(mode)}
							</option>{/each}
					</select>
				</label>
				<label>
					<span>{t('Voltage direction')}</span>
					<select
						class="field"
						value={voltageDirection(tex)}
						onchange={(event) => (tex = setVoltageDirection(tex, event.currentTarget.value))}
					>
						<option value="">{t('Default')}</option>
						{#each VOLTAGE_DIRECTIONS as direction (direction)}<option value={direction}>
								{direction}
							</option>{/each}
					</select>
				</label>
				<label class="tick">
					<input type="checkbox" bind:checked={strict} />
					{t('Refuse anything it would approximate')}
				</label>
			</div>
		</details>
	</div>
	<CodeEditor
		language="tex"
		compact
		bind:field
		bind:value={tex}
		{lineNets}
		{ontrace}
		{onpick}
		maxLength={MAX_WORKSPACE_STATE_CHARACTERS}
		ariaLabel="CircuiTikZ LaTeX source"
		errorLine={firstError?.line ? firstError.line - 1 : undefined}
	/>
	<div class="state" aria-live="polite" role="status" aria-label={t('Converter diagnostics')}>
		{#if failed}<p class="failed">{failed}</p>
		{:else if !made}<p>{t('Converting…')}</p>
		{:else if made.diagnostics.length}
			<ul>
				{#each made.diagnostics as item, index (index)}
					<li>
						<button
							type="button"
							class:failed={item.severity === 'error'}
							onclick={() => select(item.line, item.column, item.endColumn)}
						>
							<strong>{t('Line {0}', [item.line])}</strong>
							{item.message}
						</button>
					</li>
				{/each}
			</ul>
		{:else}<p>{t('Every line was read.')}</p>{/if}
	</div>
	{#if made?.source}
		<details class="generated">
			<summary>{t('Generated schemd')}</summary>
			<p>
				{#if origin}
					{t('Line {0} came from line {1} of the CircuiTikZ:', [origin.schemdLine, origin.line])}
					<code>
						{tex.split('\n')[origin.line - 1]?.slice(origin.column - 1, origin.endColumn - 1)}
					</code>
				{:else}{t('Choose a line to see the CircuiTikZ it came from.')}{/if}
			</p>
			<CodeEditor
				readonly
				compact
				fit
				ariaLabel="Generated schemd"
				value={made.source.trimEnd()}
				mappedLine={line === undefined ? undefined : line - 1}
				onpick={(index) => {
					const entry = made?.sourceMap.find((item) => item.schemdLine === index + 1);
					if (!entry) return;
					line = index + 1;
					onHighlightLine?.(index);
					select(entry.line, entry.column, entry.endColumn);
				}}
			/>
		</details>
	{/if}
</section>

<style>
	.ctkz-studio {
		display: flex;
		flex-direction: column;
		min-inline-size: 0;
		font-size: var(--text-sm);
	}
	.ctkz-studio > :global(.editor) {
		flex: 1 0 9rem;
		border: 0;
	}
	.settings {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 14px;
		padding: 0 10px 8px;
	}
	.settings details[open] {
		flex: 1 0 100%;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	.options {
		display: grid;
		gap: 8px;
		padding-block: 8px;
	}
	label:not(.tick) {
		display: grid;
		grid-template-columns: 130px minmax(0, 1fr);
		align-items: center;
	}
	.state {
		flex: none;
		max-block-size: 9rem;
		overflow: auto;
		padding: 8px 12px 4px;
		color: var(--ink-mute);
	}
	p {
		margin: 0;
	}
	ul {
		display: grid;
		gap: 4px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li button {
		text-align: start;
		color: var(--ink);
	}
	li button:hover {
		text-decoration: underline;
	}
	.failed {
		color: var(--danger);
	}
	.generated {
		flex: none;
		max-block-size: 45%;
		overflow: auto;
		padding: 4px 12px;
	}
	.generated p {
		padding-block: 6px;
		color: var(--ink-mute);
	}
</style>
