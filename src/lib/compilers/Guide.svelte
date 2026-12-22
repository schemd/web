<script lang="ts">
	import { goto } from '$app/navigation';
	import { useLanguage } from '#lib/i18n/index.ts';
	import Seo from '#lib/components/Seo.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Project from './Project.svelte';
	import type { Guide } from '#lib/server/rust-guide.ts';
	let { data }: { data: Guide } = $props();
	const { href, t } = useLanguage();
	const title = $derived(data.article?.[1] ?? 'schemd-core');
	const install = $derived('cargo add schemd-core@=' + data.rust.version);
	const intro = $derived(
		data.article?.[2] ??
			'Compile schemd diagrams in Rust. Start with a drawing, inspect its typed builder and take the complete Cargo project with you.'
	);
	const slug = $derived(data.article?.[0]);
	const path = $derived(data.topics.find((p) => p.slug === slug)?.path ?? '/packages/core-rs');
	const link = (url: string, id = data.example.id) =>
		href(url + '?example=' + encodeURIComponent(id));
	let line = $state<number>();
	import { port } from './engines';
	import { onDestroy } from 'svelte';
	let controller: AbortController | undefined;
	let run = $state.raw<{ id: string; svg?: string; status: string }>();
	const output = $derived(run?.id === data.example.id ? run : undefined);
	onDestroy(() => controller?.abort());
	async function renderRust() {
		controller?.abort();
		const task = (controller = new AbortController());
		const { id, title, bounds, labels, standard } = data.example;
		const request = {
			source: data.files['diagram.schemd']!,
			title,
			labels,
			standard,
			mode: 'full' as const,
			...(bounds === 'auto' ? { autoBounds: true, width: 760, height: 440 } : bounds)
		};
		run = { id, status: 'Compiling…' };
		try {
			const { compilePort } = await import('./compare');
			if (task.signal.aborted) return;
			const { result, report } = await compilePort(request, task.signal, 'rust', true);
			if (task.signal.aborted) return;
			if (!result?.ok) throw Error();
			run = {
				id,
				svg: result.svg,
				status:
					'Rust ' +
					data.rust.version +
					' · ' +
					result.ms +
					' ms' +
					(report.checks?.SVG
						? ' · SVG matches TypeScript'
						: report.reference
							? ' · SVG differs'
							: '')
			};
		} catch {
			if (!task.signal.aborted) run = { id, status: 'Rust unavailable · TypeScript reference' };
		}
	}

	import Manual from './Manual.svelte';
	import Probe from './Probe.svelte';
	const sections = $derived([
		{ title: 'Overview', path: link('/packages/core-rs'), active: !slug },
		...data.topics.map((item) => ({
			title: item.title,
			path: link(item.path),
			active: slug === item.slug
		}))
	]);
	const active = $derived.by(() => {
		if (line === undefined) return;
		const row = data.files['diagram.schemd']?.split('\n')[line] ?? '';
		const id = row.match(/^\s*[\w-]+:([\w-]+)/)?.[1];
		return id ? [id] : (row.match(/[\w-]+\.[\w-]+/g) ?? undefined);
	});
	const next = $derived(data.topics[data.topics.findIndex((item) => item.slug === slug) + 1]);
</script>

<Seo title={title + ' · Rust · schemd'} description={intro} />
<Manual
	name={data.rust.name}
	version={data.rust.version}
	{sections}
	{title}
	intro={slug
		? intro
		: 'Build an SVG from schemd source or construct the same circuit with the typed Rust builder. Try any of the ' +
			data.examples.length +
			' examples below.'}
>
	{#snippet resources()}
		<a href={'https://docs.rs/schemd-core/' + data.rust.version + '/schemd_core/'}>
			API reference ↗
		</a>
		<a href={'https://crates.io/crates/schemd-core/' + data.rust.version}>crates.io ↗</a>
		<a href={data.tag}>Source ↗</a>
		<a
			href={data.example.id.startsWith('spice-')
				? link('/packages/spice', data.example.id.slice(6))
				: href('/packages/spice')}
		>
			SPICE netlists →
		</a>
	{/snippet}
	{#snippet action()}<div class="install">
			<code>{install}</code><Copy text={install} />
		</div>{/snippet}
	<div class="bar">
		<label>
			{t('Example')}
			<select
				value={data.example.id}
				onchange={(e) => {
					line = undefined;
					void goto(link(path, e.currentTarget.value));
				}}
			>
				{#each data.examples as item (item.id)}<option value={item.id}>{item.title}</option>{/each}
			</select>
		</label>
		<a class="btn" href={href(data.play)}>{t('Open in playground')} ↗</a>
	</div>
	<div class="bench">
		<Probe
			svg={output?.svg ?? data.example.svg}
			caption={data.example.title}
			{active}
			trace={(n) => (line = n)}
		>
			{#snippet foot()}
				<span role="status">{output?.status ?? 'TypeScript ' + data.rust.core}</span>
				{#if port('rust')}<button onclick={renderRust}>{t('Run with Rust')}</button>{/if}
			{/snippet}
		</Probe>
		{#key path}
			<Project
				files={data.files}
				initial={slug === 'builder'
					? 'examples/builder.rs'
					: slug
						? 'src/main.rs'
						: 'diagram.schemd'}
				mappedLine={line}
				trace={(n) => (line = n)}
			/>
		{/key}
	</div>
	<section class="notes">
		<div>
			<h2>{slug ? 'Using the example' : 'Run it locally'}</h2>
			<p>
				{data.article?.[3] ??
					'Extract the Cargo project and run either command with Rust 1.85 or later. Both write diagram.svg. The first reads diagram.schemd at build time. The second constructs the drawing in Rust.'}
			</p>
			{#if slug === 'integrations'}<p>
					<a href={data.tag + '/integrations/typst-plugin'}>Typst plugin ↗</a> ·
					<a href={data.tag + '/integrations/mdbook-schemd'}>mdBook preprocessor ↗</a>
				</p>{/if}
		</div>
		<CodeEditor
			readonly
			compact
			fit
			ariaLabel={title + ' snippet'}
			value={data.snippet ??
				(slug ? 'cargo run --example builder' : 'cargo run\ncargo run --example builder')}
			language={slug === 'integrations'
				? 'toml'
				: slug === 'rendering' || slug === 'diagnostics'
					? 'rust'
					: 'plain'}
		/>
	</section>
	<section class="notes">
		<div>
			<h2>Follow the drawing</h2>
			<p>
				Hover over a component or a wire to find its declaration in diagram.schemd. Select a
				different chapter to keep exploring this circuit.
			</p>
		</div>
		<div>
			<h2>Continue</h2>
			<p>
				{#if next}<a href={link(next.path)}>{next.title} →</a>{:else}<a
						href={data.example.id.startsWith('spice-')
							? link('/packages/spice', data.example.id.slice(6))
							: href('/packages/spice')}
					>
						Export a SPICE netlist →
					</a>{/if}
			</p>
		</div>
	</section>
</Manual>

<style>
	.install {
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.8rem;
		background: var(--bg-inset);
		border-radius: 5px;
		padding: 0.65rem 0.85rem;
		color: var(--ink);
		font-size: var(--text-xs);
		max-width: 100%;
	}
	.install code {
		background: none;
		padding: 0;
		overflow-wrap: anywhere;
	}
</style>
