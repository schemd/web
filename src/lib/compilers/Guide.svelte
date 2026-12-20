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

	function trace(event: PointerEvent) {
		line =
			Number(
				(event.target as Element).closest('[data-source-line]')?.getAttribute('data-source-line')
			) || undefined;
	}
</script>

<Seo title={title + ' · Rust · schemd'} description={intro} />
<article class="page guide" lang="en">
	<nav aria-label="Rust guides">
		{#each [{ path: '/packages/core-rs', slug: undefined, title: 'Rust' }, ...data.topics] as topic (topic.path)}
			<a href={link(topic.path)} aria-current={slug === topic.slug ? 'page' : undefined}>
				{topic.title}
			</a>
		{/each}
	</nav>
	<header>
		<div>
			<small>schemd-core {data.rust.version} &nbsp; / &nbsp; Core {data.rust.core}</small>
			<h1>{title}</h1>
			<p>{intro}</p>
		</div>
		<aside>
			{#if data.snippet}
				<CodeEditor
					readonly
					compact
					fit
					ariaLabel={title + ' snippet'}
					value={data.snippet}
					language={slug === 'integrations'
						? 'toml'
						: slug === 'rendering' || slug === 'diagnostics'
							? 'rust'
							: 'plain'}
				/>
			{:else if !slug}
				<div class="install"><code>{install}</code><Copy text={install} /></div>
			{/if}
			{#if data.article}<p>{data.article[3]}</p>{/if}
			<div class="links">
				{#if slug === 'integrations'}
					<a href={data.tag + '/integrations/typst-plugin'}>Typst</a><a
						href={data.tag + '/integrations/mdbook-schemd'}
					>
						mdBook
					</a>
				{:else}
					<a href={'https://docs.rs/schemd-core/' + data.rust.version + '/schemd_core/'}>
						API reference ↗
					</a>
					<a href={'https://crates.io/crates/schemd-core/' + data.rust.version}>crates.io ↗</a>
					<a href={data.tag}>Source ↗</a>
				{/if}
			</div>
		</aside>
	</header>
	<div class="bar">
		<label>
			Example
			<select value={data.example.id} onchange={(e) => goto(link(path, e.currentTarget.value))}>
				{#each data.examples as item (item.id)}<option value={item.id}>{item.title}</option>{/each}
			</select>
		</label>
		<a class="btn" href={href(data.play)}>{t('Open in playground')} →</a>
	</div>
	<div class="spread">
		<figure onpointerover={trace} onpointerleave={() => (line = undefined)}>
			<div class="drawing">{@html output?.svg ?? data.example.svg}</div>
			<figcaption>
				<span role="status">{output?.status ?? 'TypeScript reference'}</span>
				{#if port('rust')}<button class="btn" onclick={renderRust}>Run with Rust</button>{/if}
			</figcaption>
		</figure>
		{#key path}
			<Project
				files={data.files}
				initial={slug === 'builder'
					? 'examples/builder.rs'
					: slug
						? 'src/main.rs'
						: 'diagram.schemd'}
				mappedLine={line}
			/>
		{/key}
	</div>
</article>

<style>
	.guide {
		padding-block: 1.25rem 4rem;
	}
	nav,
	.bar,
	.install,
	label,
	.links {
		display: flex;
		gap: 0.85rem;
		align-items: center;
		flex-wrap: wrap;
	}
	nav,
	.bar {
		border-block: 1px solid var(--line);
		padding-block: 0.8rem;
		font-size: var(--text-sm);
	}
	nav {
		column-gap: 1.35rem;
		border-top: none;
	}
	nav a {
		color: var(--ink-mute);
	}
	nav a[aria-current],
	a:hover,
	small,
	.links a {
		color: var(--accent);
	}
	nav a[aria-current] {
		font-weight: 650;
	}
	header,
	.spread {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: clamp(1rem, 3vw, 3rem);
	}
	header {
		padding: clamp(1.5rem, 4vw, 3.25rem) 0;
		align-items: center;
	}
	small,
	figcaption,
	label {
		font: var(--text-xs) var(--font-mono);
	}
	h1 {
		font-size: var(--text-2xl);
		margin: 0.35rem 0 0.75rem;
		letter-spacing: var(--tracking-display);
		line-height: 1.08;
	}
	p {
		max-width: 54ch;
		color: var(--ink-mute);
		margin: 0.6rem 0;
		line-height: 1.55;
	}
	aside {
		min-width: 0;
		font-size: var(--text-sm);
	}
	.install,
	.bar {
		justify-content: space-between;
	}
	.install {
		background: var(--bg-inset);
		padding: 0.8rem;
	}
	.links {
		margin-top: 1rem;
	}
	.spread {
		margin-top: 1.25rem;
		gap: 1rem;
	}
	label {
		min-width: 0;
		max-width: 100%;
	}
	select {
		max-width: min(65vw, 30rem);
		font: 500 var(--text-sm) var(--font-sans);
		color: var(--ink);
		background: var(--bg);
		border: 1px solid var(--line);
		padding: 0.6rem;
		border-radius: var(--radius-sm);
	}
	figure {
		margin: 0;
		display: grid;
		grid-template-rows: 1fr auto;
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: radial-gradient(var(--line) 0.75px, transparent 1px) 0 0/20px 20px;
	}
	.drawing {
		align-self: center;
		padding: 1rem;
	}
	.drawing :global(svg) {
		width: 100%;
		height: auto;
		max-height: 44vh;
	}
	figcaption {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		flex-wrap: wrap;
		background: var(--bg-panel);
		padding: 1rem;
		color: var(--ink-mute);
		border-top: 1px solid var(--line);
	}
	@media (max-width: 800px) {
		header,
		.spread {
			grid-template-columns: minmax(0, 1fr);
		}
		nav {
			flex-wrap: nowrap;
			overflow: auto;
			white-space: nowrap;
		}
	}
</style>
