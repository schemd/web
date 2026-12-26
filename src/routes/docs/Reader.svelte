<script lang="ts">
	/**
	 * The drawing stays in the text, the source of the one in view stays beside it, and the nets
	 * join them.
	 */
	import { untrack, type Snippet } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { page } from '$app/state';
	import Pronounce from '#lib/components/Pronounce.svelte';
	import Cables from '#lib/continuity/Cables.svelte';
	import { Follow, linesOf } from '#lib/continuity/follow.svelte.ts';
	import NetStrip from '#lib/continuity/NetStrip.svelte';
	import NetText from '#lib/continuity/NetText.svelte';
	import { paintNets } from '#lib/continuity/paint.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { CircuitError, drawCircuit } from '#lib/packages/client.ts';
	import type { Drawing } from '#lib/packages/run.ts';
	import { playgroundHref } from '#lib/state-uri.ts';
	import type { ReaderPage } from '#lib/server/reader.ts';
	import CopyButton from '../packages/CopyButton.svelte';
	import Contents from './Contents.svelte';
	import 'katex/dist/katex.min.css';
	const { t, href, locale } = useLanguage();

	let {
		data,
		after,
		foot
	}: {
		data: ReaderPage;
		/** What follows the text at the full width of the page. */
		after?: Snippet;
		/** Links on from the end of the text. */
		foot?: Snippet;
	} = $props();
	const path = $derived(`/docs/${data.line}/${data.meta.slug}`);
	const examples = $derived(data.doc.examples);

	let root = $state<HTMLElement>();
	let prose = $state<HTMLElement>();

	/* ---------- What is being read ---------- */
	/* Both are kept with the document they were read in, so a new page starts from its own first. */
	let seen = $state.raw<{ doc: typeof data.doc; section: string; example: string }>();
	const reading = $derived(seen?.doc === data.doc ? seen.section : '');
	const example = $derived(
		(seen?.doc === data.doc && examples.find((item) => item.id === seen!.example)) || examples[0]
	);
	const figure = (id: string) =>
		prose?.querySelector<HTMLElement>(`[data-example="${CSS.escape(id)}"]`);

	$effect(() => {
		const { doc } = data;
		const host = prose;
		if (!host) return;
		const headings = [...host.querySelectorAll<HTMLElement>('h2[id]')];
		const figures = [...host.querySelectorAll<HTMLElement>('[data-example]')];
		let frame = 0;
		function read(): void {
			frame = 0;
			const offset = headings[0]
				? parseFloat(getComputedStyle(headings[0]).scrollMarginBlockStart) || 0
				: 0;
			const line = Math.max(innerHeight * 0.25, offset + 1);
			const section =
				headings.findLast((item) => {
					const { top, height } = item.getBoundingClientRect();
					return height > 0 && top <= line;
				})?.id ?? '';
			/* The drawing nearest the middle of what is on screen is the one being read. */
			const middle = innerHeight * 0.42;
			let nearest = '';
			let distance = Infinity;
			for (const item of figures) {
				const { top, height } = item.getBoundingClientRect();
				if (!height) continue;
				const away = Math.abs(top + Math.min(height, 400) / 2 - middle);
				if (away < distance) [distance, nearest] = [away, item.dataset.example!];
			}
			const before = untrack(() => seen);
			if (before?.doc === doc && before.section === section && before.example === nearest) return;
			seen = { doc, section, example: nearest };
		}
		const schedule = () => (frame ||= requestAnimationFrame(read));
		const resize = new ResizeObserver(schedule);
		resize.observe(host);
		addEventListener('scroll', schedule, { passive: true });
		addEventListener('resize', schedule);
		schedule();
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			removeEventListener('scroll', schedule);
			removeEventListener('resize', schedule);
		};
	});

	/* A folded note's heading stays visible, so the browser follows a link to it without
	 * opening it. Someone who asked for that note wants to read it. */
	$effect(() => {
		void data.doc;
		const id = decodeURIComponent(page.url.hash.slice(1));
		const note = id && prose?.querySelector('#' + CSS.escape(id))?.closest('details');
		if (note) note.open = true;
	});

	/* ---------- The source beside it ---------- */
	interface Draft {
		text: string;
		drawing?: Drawing;
		message?: string;
		line?: number;
	}
	const drafts = new SvelteMap<string, Draft>();
	const draft = $derived(example && drafts.get(example.id));
	const source = $derived(draft?.text ?? example?.source ?? '');
	const shown = $derived(draft?.drawing ?? example);
	const nets = $derived(shown?.nets ?? []);
	const follow = new Follow(() => nets);
	const lines = $derived(linesOf(source, nets));

	let turn = 0;
	function edit(text: string): void {
		const item = example;
		if (!item || text === source) return;
		const mine = ++turn;
		drafts.set(item.id, { ...draft, text });
		setTimeout(async () => {
			if (mine !== turn) return;
			const was = drafts.get(item.id);
			try {
				const { drawing } = await drawCircuit({
					circuit: { id: item.id, from: 'schemd', title: item.fenceTitle, text },
					fence: {
						title: item.fenceTitle,
						bounds: 'auto',
						labels: item.labels,
						standard: item.standard
					},
					idPrefix: item.id,
					previous: was?.drawing?.nets ?? item.nets
				});
				if (mine === turn) drafts.set(item.id, { text, drawing });
			} catch (error) {
				if (mine === turn)
					drafts.set(item.id, {
						text,
						drawing: was?.drawing,
						message: error instanceof Error ? error.message : String(error),
						line: error instanceof CircuitError ? error.line : undefined
					});
			}
		}, 120);
	}
	/** The server's drawings, kept so Reset can put one back. */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing renders from it
	const originals = new Map<string, string>();
	$effect(() => {
		const id = example?.id;
		const drawing = draft?.drawing;
		const box = id && figure(id)?.querySelector('.drawn');
		if (!box) return;
		if (!originals.has(id)) originals.set(id, box.innerHTML);
		const next = drawing?.svg ?? originals.get(id)!;
		if (box.innerHTML !== next && (drawing || box.hasAttribute('data-edited')))
			box.innerHTML = next;
		box.toggleAttribute('data-edited', !!drawing);
		const svg = box.querySelector('svg');
		if (svg && shown) return paintNets(svg, nets, follow.active, follow.active, shown.wires);
	});
	$effect(() => {
		const item = example && figure(example.id);
		item?.classList.add('current');
		return () => item?.classList.remove('current');
	});
	$effect(() => {
		void example?.id;
		follow.picked = undefined;
	});
	/** On a wide page the title selects its drawing. On a narrow one it unfolds the source. */
	function choose(event: MouseEvent): void {
		const target = event.target as Element;
		const id = target.closest<HTMLElement>('[data-example]')?.dataset.example;
		if (!id || !matchMedia('(min-width: 1181px)').matches) return;
		if (target.closest('summary')) event.preventDefault();
		seen = { doc: data.doc, section: reading, example: id };
	}

	const at = $derived(data.manifest.findIndex((entry) => entry.slug === data.meta.slug));
	const before = $derived(data.manifest[at - 1]);
	const next = $derived(data.manifest[at + 1]);
</script>

{#snippet pager()}
	<nav class="pager" aria-label={t('Adjacent documentation')}>
		{#each [[before, 'Previous'], [next, 'Next']] as const as [entry, label] (label)}
			{#if entry}
				<a
					class="btn"
					rel={label === 'Next' ? 'next' : 'prev'}
					href={href(`/docs/${data.line}/${entry.slug}`)}
				>
					<span class="visually-hidden">{t(label)}: </span>{entry.label}
				</a>
			{:else}<span></span>{/if}
		{/each}
	</nav>
{/snippet}

<div class="reader" class:bare={!examples.length} bind:this={root}>
	<div class="contents">
		<Contents
			volumes={data.volumes}
			line={data.line}
			current={path}
			sections={data.doc.sections}
			{reading}
		/>
	</div>
	<!-- The titles inside are the controls; a click on a drawing is a shortcut to its title. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
	<article lang={data.contentLocale} bind:this={prose} onclick={choose}>
		{#if data.line !== data.newest}
			{@const newest = data.newest.split('/').at(-1)}
			<p class="notice" role="note">
				{t('You are reading documentation for version {0}. The latest line is {1}.', [
					data.version,
					newest
				])}
				<a href={href(`/docs/${data.newest}/${data.newestSlug}`)}>
					{t('Switch to {0}', [newest])}
				</a>
			</p>
		{/if}
		{#if locale() !== 'en' && data.contentLocale === 'en'}
			<p class="notice" lang={locale()}>
				{t(
					'This documentation is available in English. Documentation in this language starts at version {0}.',
					[data.firstLocalizedDocLine ?? data.version]
				)}
			</p>
		{/if}
		<header class="phead">
			<h1>{data.meta.title}</h1>
			{#if data.line === data.version && data.meta.slug === 'overview'}<Pronounce />{/if}
			<p class="lead">{data.meta.summary}</p>
		</header>
		<div class="prose">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- rendered from the docs corpus -->
			{@html data.doc.html}
		</div>
		{@render foot?.()}
		{#if !after}{@render pager()}{/if}
	</article>
	{#if example}
		<div class="strip">
			<NetStrip
				{nets}
				followed={follow.followed}
				bind:hovered={follow.hovered}
				onfollow={(key) => (follow.picked = key)}
			/>
		</div>
		<aside
			class="pane"
			data-cable-side="right"
			data-cable-text="right"
			aria-label={t('Source of the drawing in view')}
		>
			<div class="pane-bar"><h2>{example.fenceTitle}</h2></div>
			{#key example.id}
				<NetText
					bind:value={() => source, edit}
					editable
					fit
					language="schemd"
					label={t('Source of {0}', [example.fenceTitle])}
					{lines}
					{follow}
					errorLine={draft?.line}
				/>
			{/key}
			<p class="pane-foot" class:bad={draft?.message} role="status">
				{#if draft?.message}
					{draft.line ? t('Line {0}', [draft.line]) + ': ' : ''}{draft.message}
				{:else if draft}{t('Edited here. The drawing in the text follows it.')}
				{:else}{t('Edit it, and the drawing in the text follows.')}{/if}
			</p>
			<div class="actions">
				{#if draft}
					<button type="button" class="btn" onclick={() => drafts.delete(example.id)}>
						{t('Reset')}
					</button>
				{/if}
				<CopyButton text={source} />
				<a
					class="btn primary"
					href={href(
						playgroundHref(data.latest, {
							source,
							bounds: example.bounds,
							title: example.fenceTitle,
							labels: example.labels,
							standard: example.standard
						})
					)}
				>
					{t('Open in the playground')}
				</a>
			</div>
		</aside>
		<Cables {root} {nets} shown={follow.active} active={follow.active} lines={{ right: lines }} />
	{/if}
	{#if after}
		<div class="after">
			{@render after()}
			{@render pager()}
		</div>
	{/if}
</div>

<style>
	.reader {
		position: relative;
		display: grid;
		grid-template-columns: 200px minmax(0, 1fr) 150px minmax(0, 0.92fr);
		align-items: start;
	}
	.reader > .contents {
		block-size: 100%;
	}
	.after {
		grid-column: 2 / -1;
		min-inline-size: 0;
		padding-inline-start: 32px;
	}
	/* The contents run beside what follows the text as well. */
	.reader:has(> .after) > .contents {
		grid-row: 1 / span 2;
	}
	article {
		min-inline-size: 0;
		padding-inline-start: 32px;
	}
	.bare article {
		grid-column: 2 / -1;
	}
	.strip,
	aside {
		position: sticky;
		--top: calc(var(--header-h) + 18px);
		inset-block-start: var(--top);
		/* As tall as its source, so it stays in view to the end of the page. */
		max-block-size: calc(100dvh - var(--top) - 18px);
	}
	.strip {
		z-index: 4;
		display: flex;
		justify-content: center;
		padding-block-start: 44px;
	}
	.strip :global([data-strip]) {
		inline-size: 106px;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		padding: 0 14px 12px;
	}
	.actions .btn {
		min-block-size: 32px;
		padding-block: 0.2rem;
		font-size: var(--text-sm);
	}
	.bad {
		color: var(--danger);
	}
	.notice {
		margin: 0 0 18px;
		padding: 10px 14px;
		border-radius: var(--radius-sm);
		background: var(--mark);
		color: var(--mark-ink);
	}
	.notice a {
		color: inherit;
		text-decoration: underline;
	}
	.prose {
		max-inline-size: 74ch;
	}

	.prose :global(.caption) {
		margin-block: 18px 6px;
		color: var(--ink-mute);
		font-size: var(--text-sm);
	}
	.prose :global(.caption + pre) {
		margin-block-start: 0;
	}

	/* ---------- Drawings in the text ---------- */
	.prose :global(.doc-example) {
		margin: 22px 0;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow: hidden;
	}
	.prose :global(.doc-example .drawn) {
		--schematic-surface: transparent;
		position: relative;
		padding: 10px 14px;
	}
	.prose :global(.doc-example .drawn :is(figure, svg)) {
		display: block;
		margin: 0 auto;
		border: 0;
		background: none;
	}
	.prose :global(.doc-example .drawn svg) {
		inline-size: 100%;
		block-size: auto;
		max-block-size: 420px;
	}
	/* The title is below; the compiler's caption is still read aloud. */
	.prose :global(.doc-example .drawn figcaption) {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
	}
	.prose :global(.doc-example .drawn .schematic-grid) {
		display: none;
	}
	.prose :global(.doc-source) {
		background: var(--bg-panel);
	}
	.prose :global(.doc-source summary) {
		padding: 9px 14px;
		font-weight: 600;
		cursor: pointer;
	}
	.prose :global(.doc-open) {
		margin: 0;
		padding: 10px 14px;
	}
	.prose :global(.doc-source pre) {
		margin: 0;
		padding-block: 10px;
		border-radius: 0;
		background: var(--bg);
		font-size: 0.8125rem;
		line-height: 1.55;
		overflow-x: auto;
	}

	/* ---------- Release notes ---------- */
	.prose :global(.release-note) {
		margin-block-start: 2px;
		padding-inline: 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
	}
	.prose :global(.release-note[open]) {
		padding-block-end: 14px;
	}
	.prose :global(.release-note > summary) {
		cursor: pointer;
	}
	.prose :global(.release-note > summary h2) {
		display: inline-block;
		margin-block: 11px;
		font-size: 1.0625rem;
		scroll-margin-block-start: calc(var(--header-h) + 20px);
	}
	.prose :global(:not(.release-note) + .release-note) {
		margin-block-start: 48px;
	}

	@media (min-width: 1181px) {
		.prose :global(.doc-source summary) {
			list-style: none;
		}
		.prose :global(.doc-source summary::-webkit-details-marker) {
			display: none;
		}
		.prose :global(.current .doc-source summary) {
			background: var(--accent);
			color: var(--accent-ink);
		}
		.prose :global(.doc-example:not(.current)) {
			cursor: pointer;
		}
	}
	@media (max-width: 1180px) {
		.reader {
			--cables: none;
			grid-template-columns: 200px minmax(0, 1fr);
		}
		.strip,
		aside {
			display: none;
		}
		.bare article,
		.after {
			grid-column: auto;
		}
	}
	@media (max-width: 1100px) {
		.reader {
			grid-template-columns: minmax(0, 1fr);
			gap: 20px;
		}
		article,
		.after {
			padding: 0;
		}
		.reader:has(> .after) > .contents {
			grid-row: auto;
		}
	}
</style>
