<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import type { PageProps } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Seo from '#lib/components/Seo.svelte';
	import {
		MAX_WORKSPACE_URL_CHARACTERS,
		playgroundHref,
		playgroundJsonHref,
		playgroundTexHref
	} from '#lib/state-uri.ts';
	import { exportSvg } from '#lib/export-svg.ts';
	import { run, type Stage, type Step, type Format } from './run';
	import Copy from '#lib/components/Copy.svelte';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();
	let format = $state<Format>('tex');
	let samples = $state({ tex: '', json: '', schemd: '' });
	let direction = $state<'right' | 'down' | 'keep'>('right');
	let standard = $state<'ieee' | 'iec'>('ieee');
	let cspStandalone = $state(false);
	let roundTripJson = $state(false);
	let themeTick = $state(0);
	let steps = $state.raw<Step[]>([]);
	let active = $state<Stage>();
	let current = $state<Stage>();
	let failure = $state('');
	let running = $state(false);
	let raw = $state(false);
	let controller: AbortController | undefined;
	const selected = $derived(steps.find((s) => s.id === active));
	const displayText = $derived.by(() => {
		if (!selected) return '';
		if (selected.id === 'svg' && cspStandalone && selected.cspSvg) return selected.cspSvg;
		if (selected.id === 'svg' && selected.rawSvg) {
			void themeTick;
			return exportSvg(selected.rawSvg, data.colors) ?? selected.text;
		}
		return selected.text;
	});
	const link = $derived(
		selected?.id === 'json'
			? playgroundJsonHref(data.coreVersion, selected.text)
			: selected?.id === 'circuitikz'
				? playgroundTexHref(data.coreVersion, { tex: samples.tex, title: selected.fence.title })
				: selected
					? playgroundHref(data.coreVersion, { source: selected.source, ...selected.fence })
					: ''
	);
	const pins = $derived(
		new URLSearchParams({
			core: data.coreVersion,
			...(format !== 'schemd' || roundTripJson
				? data.jsonVersion
					? { json: data.jsonVersion }
					: {}
				: {}),
			...(direction !== 'keep' && data.layoutVersion ? { layout: data.layoutVersion } : {}),
			...(format === 'tex' && data.texPublished && data.texVersion
				? { circuitikz: data.texVersion }
				: {})
		})
	);
	const stages = $derived([
		...(format === 'tex'
			? [
					{
						id: 'circuitikz',
						name: 'CircuiTikZ',
						hint: data.texVersion
							? data.texPublished
								? 'v' + data.texVersion
								: t('Preview')
							: t('Local reader')
					} as const
				]
			: []),
		...(format !== 'schemd' || roundTripJson
			? [
					{
						id: 'json',
						name: 'JSON IR',
						hint: data.jsonVersion ? 'v' + data.jsonVersion : t('Unavailable')
					} as const
				]
			: []),
		...(direction === 'keep'
			? []
			: [
					{
						id: 'layout',
						name: t('Layout'),
						hint: data.layoutVersion ? 'v' + data.layoutVersion : t('Unavailable')
					} as const
				]),
		{ id: 'core', name: 'Core', hint: 'v' + data.coreVersion },
		{ id: 'svg', name: 'SVG', hint: t('Output') }
	] as const);
	function clear() {
		controller?.abort();
		steps = [];
		failure = '';
		active = undefined;
		current = undefined;
		running = false;
		raw = false;
	}
	async function execute() {
		clear();
		running = true;
		controller = new AbortController();
		const { signal } = controller;
		try {
			await run(
				{
					input: samples[format],
					colors: data.colors,
					format,
					converter: !!data.texVersion,
					direction,
					standard,
					palette:
						typeof document !== 'undefined' &&
						document.documentElement.getAttribute('data-blueprint') === 'negative'
							? 'dark'
							: 'light',
					roundTripJson
				},
				signal,
				(id) => {
					current = id;
				},
				(step) => {
					steps = [...steps, step];
					active = step.id;
				}
			);
			current = undefined;
		} catch (e) {
			if (!signal.aborted) failure = e instanceof Error ? e.message : String(e);
		} finally {
			if (!signal.aborted) running = false;
		}
	}
	$effect(() => {
		const initial = data.initial;
		const examples = data.samples;
		const timer = setTimeout(() => {
			format = initial;
			samples = { ...examples };
			void execute();
		}, 0);
		return () => {
			clearTimeout(timer);
			controller?.abort();
		};
	});
	$effect(() => {
		const obs = new MutationObserver(() => {
			themeTick += 1;
		});
		obs.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['data-theme', 'class']
		});
		return () => obs.disconnect();
	});
	let url = $state('');
	$effect(() => {
		if (selected?.id !== 'svg') {
			url = '';
			return;
		}
		const blob = URL.createObjectURL(new Blob([displayText], { type: 'image/svg+xml' }));
		url = blob;
		return () => URL.revokeObjectURL(blob);
	});
</script>

<Seo
	title={t('Pipeline') + ' · schemd'}
	description={t('Follow a drawing from source to SVG and inspect each step.')}
/>
<article class="page suite">
	<header class="head">
		<div>
			<h1>{t('Pipeline')}</h1>
			<p>{t('Follow a drawing from source to SVG and inspect each step.')}</p>
		</div>
		<button class="btn btn-solid" onclick={() => (running ? clear() : execute())}>
			{running ? t('Cancel') : t('Run pipeline')}
			<span aria-hidden="true">{running ? '×' : '▶'}</span>
		</button>
	</header>
	<div class="flow" role="group" aria-label={t('Pipeline stages')}>
		{#each stages as stage, i (stage.id)}
			{@const output = steps.find((s) => s.id === stage.id)}
			<button
				aria-pressed={active === stage.id}
				disabled={!output}
				class:failed={current === stage.id && !!failure}
				onclick={() => {
					active = stage.id;
					raw = false;
				}}
			>
				<span class="dot">
					{current === stage.id ? (failure ? '!' : '…') : output ? '✓' : i + 1}
				</span><span><b>{stage.name}</b><small>{stage.hint}</small></span>
			</button>
		{/each}
	</div>
	<div class="split">
		<section class="panel editor">
			<div class="line">
				<select aria-label={t('Input format')} bind:value={format} onchange={clear}>
					<option value="tex">CircuiTikZ</option><option value="schemd">schemd</option><option
						value="json"
					>
						JSON IR
					</option>
				</select>
				<button
					class="action"
					onclick={() => {
						clear();
						samples[format] = data.samples[format];
					}}
				>
					{t('Reset example')}
				</button>
			</div>
			<div class="pipeline-code">
				<CodeEditor
					ariaLabel="Pipeline source"
					language={format}
					bind:value={samples[format]}
					onedit={clear}
					oncompile={() => void execute()}
				/>
			</div>
			<div class="line">
				<div class="row">
					<label for="direction">{t('Layout')}</label><select
						id="direction"
						bind:value={direction}
						onchange={clear}
					>
						<option value="right">{t('Left to right')}</option><option value="down">
							{t('Top to bottom')}
						</option><option value="keep">{t('Keep positions')}</option>
					</select>
					<label for="pipeline-standard">{t('Standard')}</label><select
						id="pipeline-standard"
						bind:value={standard}
						onchange={clear}
					>
						<option value="ieee">IEEE</option><option value="iec">IEC</option>
					</select>
				</div>
				{#if format === 'schemd'}
					<label class="row muted">
						<input type="checkbox" bind:checked={roundTripJson} onchange={clear} />
						{t('Round-trip JSON IR')}
					</label>
				{/if}
			</div>
		</section>
		<section class="panel result" aria-live="polite">
			{#if selected}
				<div class="line">
					<div>
						<b>{stages.find((s) => s.id === active)?.name}</b>
						{#if selected.summary}<div class="muted mono">{selected.summary}</div>{/if}
					</div>
					<div class="row">
						{#if active === 'svg' && selected.cspSvg}<button
								class="action"
								aria-pressed={cspStandalone}
								onclick={() => (cspStandalone = !cspStandalone)}
							>
								{cspStandalone ? t('Themed SVG') : t('CSP standalone')}
							</button>{/if}
						{#if active === 'svg'}<button class="action" onclick={() => (raw = !raw)}>
								{raw ? t('Preview') : t('View SVG')}
							</button>{/if}
						<Copy text={displayText} />
					</div>
				</div>
				{#if active === 'svg' && !raw}<div class="art">
						{#if url}<img src={url} alt={t('Compiled drawing')} />{/if}
					</div>
				{:else}<div class="pipeline-code">
						<CodeEditor
							readonly
							language={active === 'svg' ? 'plain' : active === 'json' ? 'json' : 'schemd'}
							value={displayText}
							ariaLabel="Pipeline output"
						/>
					</div>{/if}
				<div class="line">
					<span class="muted mono">
						{active === 'svg' ? t('Total') + ' ' : ''}{(active === 'svg'
							? steps.reduce((total, s) => total + s.ms, 0)
							: selected.ms
						).toFixed(1)} ms
					</span>
					{#if active === 'svg' && url}<a href={url} download="schemd.svg">
							{t('Download SVG')}
						</a>{/if}
					{#if link.length <= MAX_WORKSPACE_URL_CHARACTERS}<a href={href(link)}>
							{active === 'json'
								? t('Edit JSON in playground')
								: active === 'circuitikz'
									? t('Edit TeX in playground')
									: t('Open in playground')} ↗
						</a>{/if}
				</div>
			{:else}<div class="art">
					{running
						? t('Running…')
						: failure
							? t('No output')
							: t('Run the pipeline to see the result.')}
				</div>{/if}
		</section>
	</div>
	{#if failure}<div role="alert" class="error pad">
			<b>{stages.find((s) => s.id === current)?.name}</b> · {failure}
		</div>{/if}
	<div class="foot row muted">
		<span>{t('Run sends input to this site for conversion and layout.')}</span>
		{#if format === 'tex' && !data.texVersion}<details>
				<summary>{t('Local reader limits')}</summary>{t(
					'Use numeric coordinates and R, C, L, D, V or short wires. The full converter supports a different set of TeX commands.'
				)}
			</details>{/if}
		<a href={href('/packages/compatibility?' + pins)}>
			{t('Check versions')} →
		</a>
	</div>
</article>

<style>
	.flow {
		display: flex;
		justify-content: space-between;
		position: relative;
		margin-bottom: 1.5rem;
		gap: 0.25rem;
	}
	.flow:before {
		content: '';
		position: absolute;
		left: 5%;
		right: 5%;
		top: 50%;
		border-top: 2px dashed var(--line-strong);
	}
	.flow button {
		display: flex;
		align-items: center;
		gap: 0.8rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		background: var(--bg);
		padding: 0.85rem 1rem;
		position: relative;
		text-align: left;
	}
	.flow button:hover:enabled {
		border-color: var(--accent);
	}
	.flow button[aria-pressed='true'] {
		background: var(--mark);
		color: var(--mark-ink);
		border-color: var(--accent);
		box-shadow: inset 0 -2px var(--accent);
	}
	.flow small {
		display: block;
		font: 0.75rem var(--font-mono);
		margin-top: 0.2rem;
	}
	.dot {
		display: grid;
		place-items: center;
		background: var(--bg);
		color: var(--ok);
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		font-weight: bold;
	}
	.flow button:disabled .dot {
		background: var(--bg-inset);
		color: var(--ink-mute);
	}
	.flow button.failed {
		border-color: var(--danger);
		color: var(--danger);
	}
	.suite .split {
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
	}
	.line {
		min-height: 4.45rem;
		padding: 0.8rem 1rem;
	}
	.pipeline-code,
	.art {
		display: block;
		width: 100%;
		height: clamp(17rem, 36vh, 29rem);
		margin: 0;
		border: 0;
		border-bottom: var(--rule);
		padding: 1.4rem;
		overflow: auto;
	}
	.pipeline-code {
		padding: 0;
		overflow: hidden;
	}
	.art {
		display: grid;
		place-items: center;
		background: var(--canvas-dots), var(--bg-inset);
	}
	img {
		width: 100%;
		height: 100%;
		min-height: 0;
		object-fit: contain;
		background: var(--schematic-surface);
		border-radius: 6px;
	}
	.foot {
		justify-content: space-between;
		margin-top: 1rem;
	}
	@media (max-width: 820px) {
		.suite .split {
			grid-template-columns: minmax(0, 1fr);
		}
		.flow button {
			flex-direction: column;
			text-align: center;
			gap: 0.3rem;
			padding: 0.5rem;
			font-size: 0.8rem;
		}
		.flow small {
			display: none;
		}
		.pipeline-code {
			height: 14rem;
		}
	}
	@media (max-width: 450px) {
		.flow button {
			font-size: 0.72rem;
			padding: 0.4rem 0.2rem;
		}
		.flow {
			gap: 0;
		}
	}
	@media (max-width: 500px) {
		.flow {
			overflow: auto;
		}
		.flow button {
			flex: 0 0 auto;
		}
		.flow .dot {
			width: 1.25rem;
			height: 1.25rem;
		}
		.pipeline-code {
			font-size: 0.81rem;
		}
		.editor .line {
			padding: 0.65rem;
		}
		.editor select {
			font-size: 0.8rem;
			padding: 0.42rem;
		}
		.editor .action {
			font-size: 0.81rem;
		}
	}
	details {
		max-width: 34ch;
	}
	summary {
		cursor: pointer;
		color: var(--accent);
		font-weight: 600;
	}
	.error {
		white-space: pre-wrap;
	}
</style>
