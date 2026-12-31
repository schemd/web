<script lang="ts">
	/** A whole Cargo project for a circuit the reader picks, to run here or take away. */
	import { onDestroy } from 'svelte';
	import { goto } from '$app/navigation';
	import { port } from '#lib/compilers/engines.ts';
	import Listing from '#lib/components/Listing.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow, linesOf } from '#lib/continuity/follow.svelte.ts';
	import Harness from '#lib/continuity/Harness.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import type { SourceLanguage } from '#lib/source-tokens.ts';
	import NetText from '#lib/continuity/NetText.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { Guide } from '#lib/server/rust-guide.ts';
	import CopyButton from '../packages/CopyButton.svelte';
	const { href, t } = useLanguage();

	let {
		data,
		path,
		first
	}: {
		data: Guide;
		/** Path of the page this is on. */
		path: string;
		/** The file to open on. */
		first: string;
	} = $props();
	const link = (id: string) => href(path + '?example=' + encodeURIComponent(id));

	let picked = $state<string>();
	const names = $derived(Object.keys(data.files));
	const file = $derived(
		picked && names.includes(picked) ? picked : names.includes(first) ? first : names[0]!
	);
	const text = $derived(data.files[file] ?? '');
	const nets = $derived(data.example.nets);
	const follow = new Follow(() => nets);
	const LANGUAGES: Record<string, SourceLanguage> = {
		schemd: 'schemd',
		kicad_sch: 'kicad',
		net: 'kicad',
		cir: 'spice',
		rs: 'rust',
		toml: 'toml'
	};
	const language = $derived(LANGUAGES[file.split('.').at(-1)!] ?? 'text');
	/* A schematic names its pins by position and an arriving netlist has nodes of its own, so nets
	   are followed only in the files made from this drawing. */
	const traced = $derived(/^diagram\.(?:schemd|net|cir)$/.test(file));
	const lines = $derived(
		traced
			? linesOf(text, nets, file === 'diagram.cir' ? data.nodes : undefined)
			: new Map<string, readonly number[]>()
	);

	/* ---------- Run the Rust compiler here ---------- */
	let controller: AbortController | undefined;
	let run = $state.raw<{
		id: string;
		svg?: string;
		ms?: number;
		same?: boolean;
		state: 'busy' | 'done' | 'failed';
	}>();
	const output = $derived(run?.id === data.example.id ? run : undefined);
	onDestroy(() => controller?.abort());
	async function compile() {
		controller?.abort();
		const task = (controller = new AbortController());
		const { id, title, bounds, labels, standard } = data.example;
		run = { id, state: 'busy' };
		try {
			const { compilePort } = await import('#lib/compilers/compare.ts');
			const { result, report } = await compilePort(
				{
					source: data.files['diagram.schemd']!,
					title,
					labels,
					standard,
					mode: 'full' as const,
					...(bounds === 'auto' ? { autoBounds: true, width: 760, height: 440 } : bounds)
				},
				task.signal,
				'rust',
				true
			);
			if (task.signal.aborted) return;
			if (!result?.ok) throw new Error('The Rust compiler returned no drawing.');
			run = { id, state: 'done', svg: result.svg, ms: result.ms, same: report.checks?.SVG };
		} catch {
			if (!task.signal.aborted) run = { id, state: 'failed' };
		}
	}
	async function download() {
		(await import('#lib/compilers/archive.ts')).downloadProject(data.files);
	}
</script>

<h2 id="project">{t('The whole project, with any circuit')}</h2>
<div class="bar">
	<label>
		{t('Circuit')}
		<select
			class="field"
			value={data.example.id}
			onchange={(event) => {
				follow.picked = undefined;
				void goto(link(event.currentTarget.value), { reset: false });
			}}
		>
			{#each data.examples as item (item.id)}<option value={item.id}>
					{t(item.title)}
				</option>{/each}
		</select>
	</label>
	<button type="button" class="btn" onclick={download}>{t('Download project')}</button>
	<a class="btn" href={href(data.play)}>{t('Open in the playground')}</a>
</div>
<Harness {nets} {follow} lines={{ left: lines }}>
	{#snippet left()}
		<div class="pane-bar tabs" role="group" aria-label={t('Cargo project')}>
			{#each names as name (name)}
				<button type="button" aria-pressed={name === file} onclick={() => (picked = name)}>
					{name}
				</button>
			{/each}
			<CopyButton {text} />
		</div>
		{#if traced}
			{#key file}<NetText value={text} {language} label={file} {lines} {follow} />{/key}
			{#if file !== 'diagram.schemd' && data.check}
				<div class="pane-foot"><CheckNote check={data.check} /></div>
			{/if}
		{:else}
			<div class="file"><Listing {text} {language} label={file} /></div>
		{/if}
	{/snippet}
	{#snippet right()}
		<div class="pane-bar">
			<h3>{t(data.example.title)}</h3>
			{#if port('rust')}
				<button type="button" class="btn" disabled={output?.state === 'busy'} onclick={compile}>
					{output?.state === 'busy' ? t('Compiling…') : t('Compile it with Rust')}
				</button>
			{/if}
		</div>
		<Drawing svg={output?.svg ?? data.example.svg} wires={data.example.wires} {nets} {follow} />
		<div class="pane-foot" role="status">
			{#if output?.state === 'done'}
				<span class:bad={!output.same}>
					{output.same
						? t(
								'schemd-core {0} drew this here in {1} ms. Its SVG is the same as @schemd/core {2}, byte for byte.',
								[data.rust.version, output.ms!, data.coreVersion]
							)
						: t('schemd-core {0} drew this here. Its SVG differs from @schemd/core {1}.', [
								data.rust.version,
								data.coreVersion
							])}
				</span>
			{:else if output?.state === 'failed'}
				{t('The Rust compiler could not run here. This drawing is from @schemd/core {0}.', [
					data.coreVersion
				])}
			{:else}
				{t('Drawn by @schemd/core {0}. The Rust compiler can draw it here too.', [
					data.coreVersion
				])}
			{/if}
		</div>
	{/snippet}
</Harness>

<style>
	h2 {
		margin: 40px 0 14px;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 8px;
		margin-block-end: 12px;
	}
	.bar label {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		min-inline-size: 0;
	}
	select {
		max-inline-size: min(100%, 26rem);
	}
	.tabs {
		flex-wrap: wrap;
		gap: 4px;
	}
	.tabs button {
		min-block-size: 30px;
		padding: 0 10px;
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		font-weight: 600;
	}
	.tabs button:hover {
		background: var(--wash);
	}
	.tabs button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.tabs :global(.btn) {
		margin-inline-start: auto;
	}
	.bad {
		color: var(--danger);
	}
	.file {
		flex: 1;
		min-block-size: 0;
		overflow: auto;
		background: var(--bg);
	}
</style>
