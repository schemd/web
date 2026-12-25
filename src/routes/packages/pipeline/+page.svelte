<script lang="ts">
	/** Each step shows what one package returned, so a surprise can be traced to where it began. */
	import type { PageProps } from './$types';
	import { untrack } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow, linesOf } from '#lib/continuity/follow.svelte.ts';
	import NetText from '#lib/continuity/NetText.svelte';
	import { NOTATIONS, type Notation } from '#lib/circuits.ts';
	import { exportCspSvgInBrowser } from '#lib/compile-client.ts';
	import { downloadBlob } from '#lib/export-svg.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import { runPipeline } from '#lib/packages/client.ts';
	import { latestPlaygroundDraft } from '#lib/playground-draft.ts';
	import { MAX_WORKSPACE_URL_CHARACTERS, playgroundHref } from '#lib/state-uri.ts';
	import { ui } from '#lib/ui.svelte.ts';
	import CopyButton from '../CopyButton.svelte';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();

	let from = $state<Notation>(untrack(() => data.from));
	let text = $state(untrack(() => data.samples[data.from].text));
	let title = $state(untrack(() => data.samples[data.from].title));
	let arrange = $state(true);
	let throughJson = $state(false);
	let standard = $state<'ieee' | 'iec'>('ieee');
	let result = $state.raw(untrack(() => data.result));
	let failed = $state('');
	let note = $state('');
	let busy = $state(false);

	const drawn = $derived(result.steps.find((step) => step.drawing)?.drawing);
	const nets = $derived(drawn?.nets ?? []);
	const follow = new Follow(() => nets);
	const total = $derived(result.steps.reduce((sum, step) => sum + step.ms, 0));
	const link = $derived(
		result.source === undefined
			? ''
			: playgroundHref(data.coreVersion, { source: result.source, ...result.fence })
	);

	let turn = 0;
	/* The server already ran the first one. */
	let settled = untrack(() => JSON.stringify([from, text, title, arrange, throughJson, standard]));
	$effect(() => {
		const request = { from, text, title, arrange, throughJson, standard };
		const key = JSON.stringify(Object.values(request));
		if (key === settled) return;
		const mine = ++turn;
		busy = true;
		const timer = setTimeout(async () => {
			try {
				const next = await runPipeline(request);
				if (mine !== turn) return;
				result = next;
				settled = key;
				failed = '';
			} catch (error) {
				if (mine !== turn) return;
				failed = error instanceof Error ? error.message : String(error);
			}
			busy = false;
		}, 180);
		return () => clearTimeout(timer);
	});

	function start(next: Notation): void {
		from = next;
		({ text, title } = data.samples[next]);
		note = '';
	}
	function useMine(): void {
		const draft = latestPlaygroundDraft();
		if (!draft) {
			note = 'No circuit is saved in this browser yet. Draw one in the playground first.';
			return;
		}
		from = 'schemd';
		text = draft.source;
		title = draft.title || t('Untitled');
		note = 'This is a copy. Editing it here does not change your playground circuit.';
	}
	async function saveSvg(): Promise<void> {
		if (result.source === undefined) return;
		const { fence } = result;
		const sized = fence.bounds === 'auto' ? undefined : fence.bounds;
		const made = await exportCspSvgInBrowser(
			{
				source: result.source,
				title: fence.title,
				labels: fence.labels,
				standard: fence.standard,
				width: sized?.width ?? 760,
				height: sized?.height ?? 440,
				autoBounds: !sized,
				mode: 'full'
			},
			{ palette: ui.blueprint === 'negative' ? 'dark' : 'light' }
		);
		if (made?.ok) downloadBlob(new Blob([made.svg], { type: 'image/svg+xml' }), 'circuit.svg');
		else failed = made?.message ?? t('The SVG could not be written.');
	}
</script>

<Seo
	title={t('Circuit diagram conversion pipeline · schemd')}
	description={t(
		'Follow one circuit through the packages. Each step takes what the last returned.'
	)}
	canonicalPath="/packages/pipeline"
/>
<header class="phead">
	<h1>{t('Pipeline')}</h1>
	<p class="lead">
		{t('Follow one circuit through the packages. Each step takes what the last one returned.')}
	</p>
</header>

<div class="choices">
	<div class="seg" role="group" aria-label={t('Input format')}>
		{#each Object.entries(NOTATIONS) as [key, name] (key)}
			<button type="button" aria-pressed={from === key} onclick={() => start(key as Notation)}>
				{name}
			</button>
		{/each}
	</div>
	<button type="button" class="btn" onclick={useMine}>{t('Use my circuit')}</button>
	<label>
		<input type="checkbox" bind:checked={arrange} disabled={from === 'spice'} />
		{t('Arrange with @schemd/layout')}
	</label>
	<label>
		<input type="checkbox" bind:checked={throughJson} disabled={from === 'json'} />
		{t('Convert to JSON and back')}
	</label>
	<label>
		{t('Symbols')}
		<select class="field" bind:value={standard}>
			<option value="ieee">IEEE</option>
			<option value="iec">IEC</option>
		</select>
	</label>
</div>
{#if note}<p class="note" role="status">{t(note)}</p>{/if}

<ol class="steps" aria-busy={busy} aria-label={t('Pipeline steps')}>
	<li>
		<header>
			<h2>{NOTATIONS[from]}</h2>
			<p>{t('What you start with. Edit it here.')}</p>
		</header>
		<div class="pane input">
			<CodeEditor compact language={from} bind:value={text} ariaLabel={t('Input')} />
		</div>
	</li>
	{#each result.steps as step (step.id)}
		<li data-step={step.id}>
			<header>
				<h2><a href={href(packageHref(step.slug))}>{step.name}</a></h2>
				<code>{step.call}</code>
				<span class="ms tabular">{step.ms.toFixed(1)} ms</span>
			</header>
			{#if step.refused}
				<p class="refused" role="alert">{step.refused}</p>
			{:else if step.drawing}
				<div class="pane drawn"><Drawing {...step.drawing} {follow} /></div>
				<div class="after">
					<button type="button" class="btn" onclick={saveSvg}>{t('Download SVG')}</button>
					{#if link && link.length <= MAX_WORKSPACE_URL_CHARACTERS}
						<a class="btn" href={href(link)}>{t('Open in the playground')}</a>
					{/if}
				</div>
				<details class="fold">
					<summary>{t('Measurements the compiler returned')}</summary>
					<NetText
						fit
						value={step.text}
						language="json"
						label={t('Measurements the compiler returned')}
						lines={new Map()}
						{follow}
					/>
				</details>
			{:else}
				{#if step.warnings?.length}
					<ul class="warnings" aria-label={t('Warnings')}>
						{#each step.warnings as warning, index (index)}<li>{warning}</li>{/each}
					</ul>
				{/if}
				<div class="pane output">
					<div class="copy"><CopyButton text={step.text} /></div>
					<NetText
						value={step.text}
						language={step.language}
						label={step.name}
						lines={linesOf(step.text, nets)}
						{follow}
					/>
				</div>
			{/if}
		</li>
	{/each}
</ol>
{#if failed}<p class="refused" role="alert">{failed}</p>{/if}
<p class="note">
	{t('All of this ran in your browser, in {0} ms. Your circuit was not sent anywhere.', [
		total.toFixed(1)
	])}
</p>

<style>
	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: 8px 16px;
		align-items: center;
	}
	.choices label {
		display: flex;
		gap: 7px;
		align-items: center;
	}
	.steps {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 24px;
		margin: 22px 0 0;
		padding: 0;
		list-style: none;
		counter-reset: step;
	}
	li > header {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		align-items: baseline;
		margin-block-end: 8px;
	}
	li > header h2 {
		margin: 0 !important;
		font-size: 1.1875rem;
	}
	/* These really are steps, in order. */
	li > header h2::before {
		counter-increment: step;
		content: counter(step) '. ';
	}
	li > header p {
		margin: 0;
		color: var(--ink-mute);
	}
	li > header code {
		padding: 0;
		background: none;
		color: var(--ink-mute);
		overflow-wrap: anywhere;
	}
	.ms {
		margin-inline-start: auto;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.steps[aria-busy='true'] li:not(:first-child) {
		opacity: 0.6;
	}
	.pane {
		position: relative;
		max-inline-size: 960px;
	}
	.input,
	.output {
		block-size: 250px;
	}
	.drawn {
		block-size: 330px;
	}
	.copy {
		position: absolute;
		inset: 6px 6px auto auto;
		z-index: 2;
	}
	.after {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block: 8px;
	}
	.fold {
		max-inline-size: 960px;
	}
	.warnings {
		display: grid;
		gap: 6px;
		max-inline-size: 960px;
		margin: 0 0 8px;
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg);
		box-shadow: inset 3px 0 var(--warn);
		list-style: none;
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}
	.refused {
		max-inline-size: 960px;
		margin: 0;
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg);
		box-shadow: inset 3px 0 var(--danger);
		white-space: pre-wrap;
	}
</style>
