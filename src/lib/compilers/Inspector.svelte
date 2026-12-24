<script lang="ts">
	import type { Report } from './compare';
	import { port } from './engines';
	import { normalizeCompileRequest, type CompileRequest } from '../compile-contract';
	import { rustProject, builderSource } from './rust';
	import { exportSvg } from '../export-svg';
	import Project from './Project.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { href, t } = useLanguage();
	let {
		report,
		request,
		project,
		colors,
		version,
		close
	}: {
		report: Report | undefined;
		request: CompileRequest;
		project: boolean;
		colors: string[];
		version: string;
		close: () => void;
	} = $props();
	const native = $derived(report?.native),
		ref = $derived(report?.reference);
	const runtime = $derived(port(report?.engine ?? ''));
	const files = $derived.by(() => {
		const d = normalizeCompileRequest(request);
		if (!project || !d || !native?.ok || runtime?.language !== 'Rust') return;
		const drawing = {
			...d,
			bounds: d.autoBounds ? ('auto' as const) : { width: d.width, height: d.height }
		};
		const files = rustProject(drawing, runtime.version);
		files['examples/builder.rs'] = builderSource(drawing, native.doc, native.canonical);
		return files;
	});
	let slider = $state(50);
	function modal(node: HTMLDialogElement) {
		node.showModal();
		return {
			destroy() {
				node.close();
			}
		};
	}
	const image = (svg: string) =>
		'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(exportSvg(svg, colors) ?? '');
</script>

<dialog
	use:modal
	onclose={close}
	aria-label={project ? t('Cargo project') : t('Compare compilers')}
>
	<header>
		<h2>{project ? t('Cargo project') : t('Compare compilers')}</h2>
		<button class="btn" onclick={close}>{t('Close')}</button>
	</header>
	{#if !report}<p role="status">{t('Compiling…')}</p>
	{:else if !native}<p role="alert">
			{t('Browser compiler unavailable. Check the connection and retry.')}
		</p>
	{:else if files}
		<p>
			{t(
				'Extract the project and run cargo run. The builder uses fixed positions. The source retains placement rules.'
			)}
		</p>
		<Project {files} />
		<a href={href('/docs/rust/latest/builder')}>{t('Read the builder guide')}</a>
	{:else}
		<div class="runs">
			<section>
				<b>TypeScript {version}</b>
				{#if ref?.svg}<p>
						{t('{0} bytes in {1} ms', [ref.bytes.toLocaleString(), ref.ms])}
					</p>{:else}<p>
						{ref?.message ?? t('Reference unavailable')}
					</p>{/if}
			</section>
			<section>
				<b>{runtime?.language} {runtime?.version}</b>
				{#if native.ok}<p>
						{t('{0} bytes in {1} ms', [
							new TextEncoder().encode(native.svg).length.toLocaleString(),
							native.ms
						])}
					</p>
				{:else}{#each native.issues as issue, i (i + ':' + issue.line + ':' + issue.subcode)}<p>
							{#if issue.line > 0}{t('Line {0}', [issue.line])}:
							{/if}{issue.subcode}<br />{issue.message}
							{issue.hint}
						</p>{/each}{/if}
			</section>
		</div>
		{#each Object.entries(report.checks ?? {}) as [name, match] (name)}
			<div class="check">
				<span>{name === 'Connectivity' ? t('Connectivity') : t(name)}</span><strong
					class:diff={!match}
				>
					{match ? t('Match') : t('Different')}
				</strong>
			</div>
		{/each}
		{#if native.ok && ref?.svg}
			<div class="overlay" style:--split={slider + '%'}>
				<img alt={t('TypeScript drawing')} src={image(ref.svg)} />
				<img alt={runtime?.language + ' drawing'} src={image(native.svg)} />
			</div>
			<input aria-label={t('Reveal TypeScript drawing')} type="range" bind:value={slider} />
			<p>
				{t(
					'Slide to compare TypeScript (left) with {0} (right). Timings exclude download. Wasm also serializes the document and geometry.',
					[runtime?.language ?? '']
				)}
			</p>
		{/if}
	{/if}
</dialog>

<style>
	dialog {
		margin: auto;
		background: var(--bg);
		color: var(--ink);
		width: min(46rem, 94vw);
		max-height: 90dvh;
		overflow: auto;
		border: 0;
		border-radius: var(--radius-md);
		box-shadow: var(--shadow-overlay);
		padding: clamp(0.85rem, 3vw, 1.5rem);
	}
	dialog::backdrop {
		background: color-mix(in srgb, var(--table) 70%, transparent);
	}
	header,
	.check {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	header {
		margin-bottom: 1rem;
	}
	h2 {
		margin: 0;
		font-size: var(--text-lg);
	}
	p {
		color: var(--ink-mute);
		line-height: 1.5;
		margin: 0.6rem 0 1rem;
		overflow-wrap: anywhere;
	}
	.runs {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1rem;
	}
	.check {
		padding: 0.3rem 0;
	}
	strong {
		font-weight: 600;
	}
	.diff {
		color: var(--danger);
	}
	a {
		display: block;
		margin-top: 0.85rem;
	}
	.overlay {
		position: relative;
		height: clamp(9rem, 30vh, 25rem);
		margin: 1rem 0;
		background: white;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
	}
	img:first-child {
		clip-path: inset(0 calc(100% - var(--split)) 0 0);
	}
	img + img {
		clip-path: inset(0 0 0 var(--split));
	}
	.overlay:after {
		content: '';
		position: absolute;
		inset: 0 auto 0 var(--split);
		border-left: 1px solid var(--accent);
	}
	input {
		width: 100%;
		accent-color: var(--accent);
	}
</style>
