<script lang="ts">
	import { goto } from '$app/navigation';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { workflow } from '#lib/server/package-workflows.ts';
	import Copy from '#lib/components/Copy.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Probe from './Probe.svelte';
	const { t, href } = useLanguage();
	let { demo }: { demo: ReturnType<typeof workflow> } = $props();
	let source = $state(false);
	const route = (slug: string, example = demo.id) =>
		href('/packages?tool=' + slug + '&example=' + example);
	const ids = $derived(
		[...demo.source.matchAll(/^(?:resistor|inductor|source|capacitor):([\w-]+)/gm)].map(
			(m) => m[1]!
		)
	);
	let pinned = $state('');
	const selected = $derived(ids.includes(pinned) ? pinned : '');
	const code = $derived(source ? demo.source : demo.code);
	const name = $derived(
		demo.task[0] === 'spice'
			? 'schemd-spice'
			: demo.task[0] === 'core-rs'
				? 'schemd-core'
				: '@schemd/' + demo.task[0]
	);
	const hasToken = (text: string, token: string) =>
		new RegExp(
			'(?:^|[^\\w-])' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$|[^\\w-])'
		).test(text);
	let hovered = $state<string>();
	const line = $derived.by(() => {
		const target = hovered || selected;
		if (!target) return undefined;
		const idx = code.split('\n').findIndex((row) => hasToken(row, target));
		return idx >= 0 ? idx : undefined;
	});
	const revealOffset = $derived.by(() => {
		if (!selected) return undefined;
		const rows = code.split('\n');
		let offset = 0;
		for (const row of rows) {
			if (hasToken(row, selected)) return offset;
			offset += row.length + 1;
		}
		return undefined;
	});
	let active = $state<string[]>();
	function trace(n?: number) {
		const id =
			n === undefined
				? undefined
				: demo.source.split('\n')[n]?.match(/^(?:\w+:)?([A-Za-z]\w*)/)?.[1];
		hovered = id;
	}
	function highlight(n?: number) {
		const row = n === undefined ? '' : (code.split('\n')[n] ?? '');
		const id = ids.find((id) => hasToken(row, id));
		active = id ? [id] : undefined;
	}
</script>

<div class="controls">
	<label>
		{t('Example')}<select
			value={demo.id}
			onchange={(e) => {
				pinned = '';
				void goto(route(demo.task[0], e.currentTarget.value), { reset: false });
			}}
		>
			{#each demo.examples as item (item.id)}<option value={item.id}>{item.title}</option>{/each}
		</select>
	</label>
	<div role="group" aria-label={t('Trace component')}>
		<span>{t('Trace part')}</span>
		{#each ids as id (id)}<button
				aria-pressed={selected === id}
				onclick={() => (pinned = selected === id ? '' : id)}
			>
				{id}
			</button>{/each}
	</div>
</div>
<section class="route">
	<nav aria-label={t('Choose a workflow')}>
		{#each demo.routes as [slug, task, format], index (slug)}
			<a
				href={route(slug)}
				data-sveltekit-reset="false"
				onclick={() => {
					source = false;
					active = undefined;
					hovered = undefined;
				}}
				aria-current={demo.task[0] === slug ? 'page' : undefined}
			>
				<small>0{index + 1}</small>
				<div><strong>{t(task)}</strong><span>{format}</span></div>
				<i aria-hidden="true">→</i>
			</a>
		{/each}
	</nav>
	{#key demo.task[0] + demo.id}
		<Probe
			active={active ?? (selected ? [selected] : undefined)}
			{trace}
			svg={demo.svg}
			caption={demo.title}
		>
			{#snippet foot()}
				<a href={href(demo.play)}>{t('Open in playground')} ↗</a>
			{/snippet}
		</Probe>
		<div class="program">
			<div class="tabs">
				<button aria-pressed={!source} onclick={() => (source = false)}>{demo.file}</button><button
					aria-pressed={source}
					onclick={() => (source = true)}
				>
					schemd
				</button><Copy text={code} />
			</div>
			<div class="editor">
				{#snippet tokens()}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- escaped server tokens for a static example -->
					{@html demo.highlighted ?? ''}
				{/snippet}
				{#key code}<CodeEditor
						paint={!source && demo.highlighted ? tokens : undefined}
						value={code}
						readonly
						compact
						language={source ? 'schemd' : demo.language}
						ariaLabel={source ? 'Circuit source' : demo.file}
						ontrace={highlight}
						mappedLine={line}
						reveal={revealOffset}
					/>{/key}
			</div>
			<div class="target"><a href={href(demo.guide)}><span>{name}</span> {t('Guide')} →</a></div>
		</div>
	{/key}
</section>

<style>
	.controls,
	.controls label,
	.controls div {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		flex-wrap: wrap;
		font: var(--text-xs) var(--font-mono);
		color: var(--ink-mute);
	}
	.controls {
		margin-top: 1.8rem;
		justify-content: space-between;
	}
	.controls select,
	.controls button {
		background: var(--bg-panel);
		color: var(--ink);
		border: 1px solid var(--line);
		border-radius: 4px;
		padding: 0.48rem 0.7rem;
		font: 600 var(--text-sm) var(--font-sans);
	}
	.controls button:hover,
	.controls button[aria-pressed='true'] {
		background: var(--ink);
		color: var(--bg);
		box-shadow: none;
	}
	.route {
		display: grid;
		grid-template-columns: minmax(12rem, 0.54fr) minmax(0, 1fr) minmax(0, 1.08fr);
		margin: 0.85rem 0 2.8rem;
		box-shadow: 0 0 0 1px var(--line);
		border-radius: 8px;
		overflow: hidden;
	}
	nav {
		display: grid;
		background: var(--bg-panel);
	}
	nav a {
		display: flex;
		gap: 0.8rem;
		align-items: center;
		padding: 0.8rem;
		border-bottom: 1px solid var(--line);
		color: var(--ink);
		border-left: 3px solid transparent;
		line-height: 1.25;
	}
	nav a:last-child {
		border-bottom: 0;
	}
	nav a[aria-current] {
		border-left-color: var(--accent);
		background: var(--bg-inset);
	}
	nav a:hover,
	nav a[aria-current] small,
	nav a[aria-current] i {
		color: var(--accent);
	}
	nav span,
	small {
		color: var(--ink-mute);
		font: var(--text-xs) var(--font-mono);
	}
	strong {
		display: block;
		font-size: 0.93rem;
		margin-bottom: 0.15rem;
	}
	i {
		margin-left: auto;
		font-style: normal;
		color: transparent;
	}
	.program {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		background: var(--bg-panel);
		min-width: 0;
	}
	.tabs,
	.target a {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		flex-wrap: wrap;
		min-height: 3.45rem;
		padding: 0.35rem 0.9rem;
		font: var(--text-xs) var(--font-mono);
	}
	.tabs {
		border-bottom: 1px solid var(--line);
	}
	button {
		padding: 0.6rem 0;
		color: var(--ink-mute);
	}
	button[aria-pressed='true'] {
		color: var(--accent);
		box-shadow: 0 2px currentColor;
	}
	.tabs :global(.copy) {
		margin-left: auto;
	}
	.target a {
		border-top: 1px solid var(--line);
		justify-content: space-between;
		font: 600 var(--text-sm) var(--font-sans);
		color: var(--accent);
	}
	.target span {
		font-family: var(--font-mono);
		color: var(--ink);
	}
	.editor {
		position: relative;
		min-height: 16rem;
	}
	.editor :global(.editor) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.route :global(.foot a) {
		color: #ffdf99;
	}
	@media (max-width: 960px) {
		.route {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		nav {
			grid-column: 1/-1;
			display: flex;
			overflow: auto;
		}
		nav a {
			flex-shrink: 0;
			border-left: 0;
			border-bottom: 3px solid transparent;
		}
		nav a[aria-current] {
			border-bottom-color: var(--accent);
		}
		small,
		i {
			display: none;
		}
	}
	@media (max-width: 690px) {
		.route {
			grid-template-columns: minmax(0, 1fr);
		}
		nav {
			display: grid;
			grid-template-columns: repeat(2, 1fr);
		}
		nav a {
			padding: 0.6rem;
		}
		nav span {
			display: none;
		}
		strong {
			font-size: 0.85rem;
		}
	}
</style>
