<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import CodeEditor from './CodeEditor.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { convertJson, jsonPatch, type StudioPatch } from '#lib/json-studio.ts';
	import { MAX_WORKSPACE_STATE_CHARACTERS, type WorkspaceQueryState } from '#lib/state-uri.ts';
	const { t } = useLanguage();
	let {
		draft = $bindable(),
		initial,
		seed,
		onpreview,
		version,
		lineNets,
		text = $bindable(''),
		ontrace,
		onpick
	}: {
		/** Edited text. Undefined shows `seed` as JSON and follows it as it changes. */
		draft?: string;
		initial?: StudioPatch;
		seed?: WorkspaceQueryState;
		onpreview: (patch: StudioPatch | undefined) => void;
		version?: string;
		lineNets?: ComponentProps<typeof CodeEditor>['lineNets'];
		/** What the editor shows, draft or not. */
		text?: string;
		ontrace?: (line: number | undefined) => void;
		onpick?: (line: number) => void;
	} = $props();
	let view = $state('');
	$effect(() => {
		text = draft ?? view;
	});
	let patch = $derived(initial);
	let issues = $state<readonly { path: string; message: string }[]>([]);
	let busy = $derived(!initial);
	let syntaxLine = $state<number>();
	let api = $state<{ focusLine: (line: number) => void }>();
	$effect(() => {
		if (initial) {
			patch = initial;
			busy = false;
			issues = [];
			syntaxLine = undefined;
			onpreview(initial);
			return;
		}
		const input = draft ?? seed;
		const control = new AbortController();
		const { signal } = control;
		busy = true;
		issues = [];
		syntaxLine = undefined;
		patch = undefined;
		onpreview(undefined);
		const timeout = setTimeout(
			async () => {
				try {
					if (input === undefined) return;
					const result = await convertJson(input, signal, seed);
					if (signal.aborted) return;
					if (!result.ok) {
						issues = result.issues;
						return;
					}
					if ('document' in result) {
						const text = JSON.stringify(result.document, null, 2);
						if (text.length > MAX_WORKSPACE_STATE_CHARACTERS)
							throw new Error(t('File exceeds the playground limit.'));
						view = text;
						return;
					}
					patch = jsonPatch(result);
					onpreview(patch);
				} catch (error) {
					if (signal.aborted) return;
					const message = error instanceof Error ? error.message : t('Conversion failed');
					if (error instanceof SyntaxError && typeof input === 'string') {
						const line = /line (\d+)/i.exec(message);
						if (line) syntaxLine = Number(line[1]) - 1;
						else if (/unexpected end/i.test(message)) syntaxLine = input.split('\n').length - 1;
					}
					issues = [{ path: '', message }];
				} finally {
					if (!signal.aborted) busy = false;
				}
			},
			typeof input === 'string' ? 180 : 0
		);
		return () => {
			clearTimeout(timeout);
			control.abort();
		};
	});
	function format() {
		if (!draft) return;
		try {
			const text = JSON.stringify(JSON.parse(draft), null, 2);
			if (text.length <= MAX_WORKSPACE_STATE_CHARACTERS) draft = text;
		} catch {
			api?.focusLine(syntaxLine ?? 0);
		}
	}
</script>

<section class="json-studio" aria-label={t('JSON editor')}>
	<div class="json-tools">
		<strong>{version ? '@schemd/json ' + version : t('JSON source')}</strong>
		<div>
			<button type="button" class="btn" disabled={!draft || busy} onclick={format}>
				{t('Format JSON')}
			</button>
		</div>
	</div>
	<div class="json-input">
		<CodeEditor
			language="json"
			compact
			ariaLabel="JSON source"
			bind:value={() => draft ?? view, (next) => (draft = next)}
			{lineNets}
			{ontrace}
			{onpick}
			onready={(next) => (api = next)}
			maxLength={MAX_WORKSPACE_STATE_CHARACTERS}
			invalid={issues.length > 0}
			errorLine={syntaxLine}
		/>
	</div>
	<div class="json-state" aria-live="polite">
		{#if issues.length}
			<ul>
				{#each issues as issue}<li>
						{#if issue.path}<code>{issue.path}</code>
						{/if}{issue.message}
					</li>{/each}
			</ul>
		{:else if busy}<span>{t('Converting…')}</span>
		{:else if draft === undefined && seed}
			<span>{t('Read from your source. Edit it to start a draft.')}</span>
		{:else if patch}
			<span>
				{t('Valid JSON')}, {patch.standard.toUpperCase()}, {patch.autoBounds
					? 'auto'
					: patch.width + ' × ' + patch.height}
			</span>
		{/if}
	</div>
	{#if patch && seed}
		<details>
			<summary>{t('Generated schemd')}</summary>
			<CodeEditor fit compact readonly value={patch.source} ariaLabel="Generated schemd" />
		</details>
	{/if}
</section>

<style>
	.json-studio {
		flex: 1 0 23rem;
		min-block-size: min-content;
		display: flex;
		flex-direction: column;
		min-inline-size: 0;
		--editor-min: 0px;
		font-size: var(--text-sm);
	}
	@media (max-width: 860px) {
		.json-studio {
			flex-basis: auto;
			min-height: 24rem;
		}
	}
	.json-input {
		flex: 1 0 11rem;
		min-block-size: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
	}
	.json-input :global(.editor) {
		contain: size;
		border: 0;
		border-radius: 0;
	}
	.json-tools,
	.json-state,
	.json-tools div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.45rem;
		flex-wrap: wrap;
	}
	.json-tools,
	.json-state,
	summary {
		padding: 0.6rem 0.85rem;
		background: var(--wash);
		border-bottom: 1px solid var(--line);
	}
	.json-state {
		border-top: 1px solid var(--line);
		color: var(--ink-mute);
		background: var(--bg-raised);
	}
	.json-tools,
	.json-state {
		flex-shrink: 0;
	}
	.json-studio .btn {
		font-size: 0.81rem;
		min-height: 2rem;
		padding: 0.3rem 0.62rem;
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	details {
		flex-shrink: 0;
		max-height: 13rem;
		overflow: auto;
	}
	ul {
		margin: 0;
		list-style: none;
		color: var(--danger);
		max-height: 8rem;
		overflow: auto;
		padding: 0;
		overflow-wrap: anywhere;
	}
</style>
