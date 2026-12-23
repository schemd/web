<script lang="ts">
	import { codeExamples } from '#lib/code-examples.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	import type { PageProps } from './$types';

	import { browser } from '$app/env';
	import Seo from '#lib/components/Seo.svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { page } from '$app/state';
	import Pronounce from '#lib/components/Pronounce.svelte';
	import PlotterBed from '#lib/components/PlotterBed.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { onMount } from 'svelte';
	import EnginePicker from '#lib/compilers/EnginePicker.svelte';
	import { preferred, compileSelected } from '#lib/compilers/engines.ts';
	let engine = $state('typescript');
	onMount(() => {
		engine = preferred(null);
	});
	import { prefetchCompiler } from '#lib/compile-client.ts';
	import { playgroundHref } from '#lib/state-uri.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import { ui, setDocsNavCollapsed } from '#lib/ui.svelte.ts';
	import 'katex/dist/katex.min.css';

	let { data }: PageProps = $props();

	/* ---------- Bi-directional scroll alignment ----------
	 * Scope the observed heading to the current `data.doc` instance so a route
	 * change resets `activeSectionId` synchronously without a cascading `$effect`
	 * write racing against the rail `{#key}` block (sveltejs/svelte#19371). */
	let observedSection = $state.raw<
		{ readonly doc: typeof data.doc; readonly id: string } | undefined
	>();
	const activeSectionId = $derived(
		observedSection?.doc === data.doc ? observedSection.id : 'intro'
	);
	let prose = $state<HTMLElement | undefined>();
	let railOpenMobile = $state(false);
	let reading = $state(false);
	let previewWidth = $state(31);
	let mobileIndexOpen = $state(false);

	/**
	 * Resolve which compiled example the rail should show for a section:
	 * the section's own first example, else the nearest preceding one.
	 */
	const exampleForSection = $derived.by(() => {
		const map = new SvelteMap<string, (typeof data.doc.examples)[number]>();
		let previous: (typeof data.doc.examples)[number] | undefined;
		for (const section of [{ id: 'intro', title: '' }, ...data.doc.sections]) {
			const own = data.doc.examples.find((example) => example.sectionId === section.id);
			if (own) previous = own;
			if (previous) map.set(section.id, previous);
		}
		return map;
	});

	const activeExample = $derived(exampleForSection.get(activeSectionId) ?? data.doc.examples[0]);

	/* ---------- Living notebook rail: inline IDE, geometry grid, 4-plate explode, pulse, copy SVG ----------
	 * Scope per-example edits to `activeExample.id` so switching sections or
	 * documents drops stale overrides in derivation instead of a second `$effect`. */
	interface RailOverride {
		readonly id: string;
		editing: boolean;
		exploded: boolean;
		source: string;
		svg: string | undefined;
		evidence: PlotterEvidence | undefined;
		error: string | undefined;
		errorLine: number | undefined;
		ms: number | undefined;
	}
	let railOverride = $state<RailOverride | undefined>();
	let railGeometry = $state(false);
	let railPlotter = $state<PlotterBed | undefined>();

	let railCopied = $state(false);
	let railGeneration = 0;

	const currentRail = $derived(
		activeExample && railOverride?.id === activeExample.id ? railOverride : undefined
	);
	const railEditing = $derived(currentRail?.editing ?? false);
	const railExploded = $derived(currentRail?.exploded ?? false);
	const railSource = $derived(currentRail?.source ?? activeExample?.source ?? '');
	const railSvg = $derived(currentRail?.svg);
	const railEvidence = $derived(currentRail?.evidence);
	const railError = $derived(currentRail?.error);
	const railErrorLine = $derived(currentRail?.errorLine);
	const railMs = $derived(currentRail?.ms);

	function ensureRail(): RailOverride | undefined {
		if (!activeExample) return undefined;
		if (railOverride?.id === activeExample.id) return railOverride;
		railOverride = {
			id: activeExample.id,
			editing: false,
			exploded: false,
			source: activeExample.source,
			svg: undefined,
			evidence: undefined,
			error: undefined,
			errorLine: undefined,
			ms: undefined
		};
		return railOverride;
	}

	function setRailExploded(next: boolean): void {
		const slot = ensureRail();
		if (slot) slot.exploded = next;
	}

	function setRailSource(next: string): void {
		const slot = ensureRail();
		if (slot) slot.source = next;
	}

	$effect(() => {
		if (!browser || !railEditing || !activeExample) return;
		const exampleId = activeExample.id;
		const primary = engine;
		const source = railSource;
		const title = activeExample.fenceTitle;
		const labels = activeExample.labels;
		const standard = activeExample.standard;
		const bounds = activeExample.bounds;
		const generation = ++railGeneration;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			const { result: outcome } = await compileSelected(
				{
					source,
					width: bounds && bounds !== 'auto' ? bounds.width : 840,
					height: bounds && bounds !== 'auto' ? bounds.height : 520,
					autoBounds: !bounds || bounds === 'auto',
					...(labels ? { labels } : {}),
					...(standard ? { standard } : {}),
					title,
					mode: 'embedded-css'
				},
				controller.signal,
				primary
			);
			if (generation !== railGeneration || controller.signal.aborted) return;
			if (!outcome || railOverride?.id !== exampleId) return;
			if (outcome.ok) {
				railOverride.error = undefined;
				railOverride.errorLine = undefined;
				railOverride.svg = outcome.svg;
				railOverride.evidence = outcome.evidence;
				railOverride.ms = outcome.ms;
			} else {
				railOverride.errorLine = outcome.line === undefined ? undefined : outcome.line - 1;
				railOverride.error =
					outcome.line === undefined ? outcome.message : `Line ${outcome.line}: ${outcome.message}`;
			}
		}, 24);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	function toggleRailEdit(): void {
		const slot = ensureRail();
		if (!slot || !activeExample) return;
		if (!slot.editing && browser) {
			prefetchCompiler();
		}
		slot.editing = !slot.editing;
		if (!slot.editing) {
			slot.source = activeExample.source;
			slot.svg = undefined;
			slot.evidence = undefined;
			slot.error = undefined;
			slot.errorLine = undefined;
			slot.ms = undefined;
		}
	}

	async function copyRailSvg(): Promise<void> {
		const markup = railSvg ?? activeExample?.svg;
		if (!markup) return;
		try {
			await navigator.clipboard.writeText(markup);
			railCopied = true;
			setTimeout(() => (railCopied = false), 1500);
		} catch {
			/* Clipboard unavailable. */
		}
	}

	/* A folded note's heading stays visible, so the browser follows a link to it
	 * without opening it. Someone who asked for that note wants to read it. */
	function openNote(id: string): void {
		const note = prose?.querySelector('#' + CSS.escape(id))?.closest('details');
		if (note) note.open = true;
	}
	$effect(() => {
		void data.doc;
		const id = page.url.hash.slice(1);
		if (prose && id) openNote(decodeURIComponent(id));
	});

	$effect(() => {
		const doc = data.doc;
		const root = prose;
		if (!root) return;
		const headings = Array.from(root.querySelectorAll<HTMLElement>('.prose h2[id]'));
		if (!headings.length) return;

		const firstHeading = headings[0]!;
		let frame = 0;
		let previousId: string | undefined;
		function readSection() {
			frame = 0;
			// A scroll jump can take a heading from below the viewport to above it in
			// one frame. Read the current positions even when no heading is visible.
			// Fragment links land below the sticky header, including on short screens.
			const anchorOffset = parseFloat(getComputedStyle(firstHeading).scrollMarginBlockStart) || 0;
			const readingLine = Math.max(window.innerHeight * 0.25, anchorOffset + 1);
			const heading = headings.findLast((el) => el.getBoundingClientRect().top <= readingLine);
			const id = heading?.id ?? 'intro';
			if (id !== previousId) {
				observedSection = { doc, id };
				previousId = id;
			}
		}
		function scheduleRead() {
			if (!frame) frame = requestAnimationFrame(readSection);
		}
		const resize = new ResizeObserver(scheduleRead);
		resize.observe(root);
		window.addEventListener('scroll', scheduleRead, { passive: true });
		window.addEventListener('resize', scheduleRead);
		scheduleRead();
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			window.removeEventListener('scroll', scheduleRead);
			window.removeEventListener('resize', scheduleRead);
		};
	});

	const groups = $derived.by(() => {
		const order: string[] = [];
		const byGroup = new SvelteMap<string, (typeof data.manifest)[number][]>();
		for (const entry of data.manifest) {
			const bucket = byGroup.get(entry.group);
			if (bucket) {
				bucket.push(entry);
			} else {
				byGroup.set(entry.group, [entry]);
				order.push(entry.group);
			}
		}
		return order.map((group) => ({ group, pages: byGroup.get(group) ?? [] }));
	});

	/* ---------- Smart previous / next document ---------- */
	const docIndex = $derived(data.manifest.findIndex((entry) => entry.slug === data.meta.slug));
	const prevDoc = $derived(docIndex > 0 ? data.manifest[docIndex - 1] : undefined);
	const nextDoc = $derived(
		docIndex >= 0 && docIndex < data.manifest.length - 1 ? data.manifest[docIndex + 1] : undefined
	);

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'TechArticle',
			headline: `${data.meta.title} — schemd v${data.version}`,
			description: data.meta.summary,
			version: data.version,
			inLanguage: data.contentLocale,
			url: `${page.url.origin}${href(`/docs/${data.version}/${data.meta.slug}`)}`,
			author: { '@type': 'Person', name: 'John Owolabi Idogun' },
			about: { '@type': 'SoftwareApplication', name: '@schemd/core' }
		})
	);
</script>

<Seo
	title={t('{0} · schemd v{1} docs', [data.meta.title, data.version])}
	description={t(data.meta.summary)}
	canonicalPath={`/docs/${data.version}/${data.meta.slug}`}
	type="article"
	{jsonLd}
/>
{#if data.version !== data.latestDocLine}
	<p class="page historical-notice" role="note">
		{t('You are reading documentation for version {0}. The latest line is {1}.', [
			data.version,
			data.latestDocLine
		])}
		<a href={href(`/docs/${data.latestDocLine}/${data.latestDocSlug}`)}>
			{t('Switch to {0}', [data.latestDocLine])}
		</a>
	</p>
{/if}
{#if locale() !== 'en' && data.contentLocale === 'en'}
	<p class="page historical-notice">
		{t(
			'This documentation is available in English. Documentation in this language starts at version {0}.',
			[data.firstLocalizedDocLine ?? data.latestDocLine]
		)}
	</p>
{/if}

{#snippet sectionLinks(sections: typeof data.doc.sections)}
	{#each sections as section (section.id)}
		<li>
			<a
				href={href(`#${section.id}`)}
				class:active={section.id === activeSectionId}
				onclick={() => {
					mobileIndexOpen = false;
					openNote(section.id);
				}}
			>
				{t(section.title)}
			</a>
		</li>
	{/each}
{/snippet}

<div
	class="docs-shell"
	class:reading
	class:nav-collapsed={ui.docsNavCollapsed}
	style:--preview-width={previewWidth + '%'}
>
	<div class="reader-tools">
		<button class="btn" aria-pressed={reading} onclick={() => (reading = !reading)}>
			{t('Reading mode')}
		</button>
		{#if !reading}<label>
				{t('Preview width')}<input type="range" min="24" max="42" bind:value={previewWidth} />
			</label>{/if}
	</div>
	<!-- LEFT: the contents -->
	<aside class="doc-nav" class:mobile-open={mobileIndexOpen} aria-label={t('Documentation index')}>
		<div class="doc-nav-head">
			<div class="nav-heading">
				<p class="nav-title">{t('Contents')}</p>
				<p class="nav-meta">
					{t('Documentation')}
					{t(data.version)}, {t(data.manifest.length)}
					{t('pages')}
				</p>
			</div>
			<button
				type="button"
				class="collapse-toggle"
				onclick={() => setDocsNavCollapsed(true)}
				aria-expanded="true"
				aria-label={t('Hide contents')}
			>
				{t('Hide')}
			</button>
			<button
				type="button"
				class="mobile-index-toggle"
				onclick={() => (mobileIndexOpen = !mobileIndexOpen)}
				aria-expanded={mobileIndexOpen}
			>
				<span>{t('Contents:')} {t(data.meta.label)}</span>
				<span aria-hidden="true">{mobileIndexOpen ? t('−') : t('+')}</span>
			</button>
		</div>

		<nav class="doc-nav-tree">
			{#each groups as { group, pages } (group)}
				<details open>
					<summary>{t(group)}</summary>
					<ul>
						{#each pages as pageMeta (pageMeta.slug)}
							<li>
								<a
									href={href(`/docs/${data.version}/${pageMeta.slug}`)}
									aria-current={pageMeta.slug === data.meta.slug ? 'page' : undefined}
									onclick={() => (mobileIndexOpen = false)}
								>
									{t(pageMeta.label)}
								</a>
								{#if pageMeta.slug === data.meta.slug && data.doc.sections.length > 0}
									{@const notes = data.doc.sections.filter((section) => section.release)}
									<ol class="section-tree">
										{@render sectionLinks(data.doc.sections.filter((section) => !section.release))}
									</ol>
									{#if notes.length}
										<details
											class="release-tree"
											open={notes.some((note) => note.id === activeSectionId)}
										>
											<summary>{t('Release notes')}</summary>
											<ol class="section-tree">{@render sectionLinks(notes)}</ol>
										</details>
									{/if}
								{/if}
							</li>
						{/each}
					</ul>
				</details>
			{/each}
			{#if data.ecosystemPackages?.length}
				<details open class="ecosystem-nav">
					<summary>{t('Ecosystem packages')}</summary>
					<ul>
						{#each data.ecosystemPackages.filter((pkg) => pkg.slug !== 'core') as pkg (pkg.name)}
							<li>
								<a
									class="eco-link"
									href={href('/packages/' + pkg.slug)}
									onclick={() => (mobileIndexOpen = false)}
								>
									<span>{pkg.name}</span>
									<span class="eco-ver">{pkg.latest ? 'v' + pkg.latest : t('Preview')}</span>
								</a>
							</li>
						{/each}
						<li>
							<a href={href('/packages/pipeline')} onclick={() => (mobileIndexOpen = false)}>
								{t('Interactive pipeline')}
							</a>
						</li>
						<li>
							<a href={href('/packages/compatibility')} onclick={() => (mobileIndexOpen = false)}>
								{t('Compatibility matrix')}
							</a>
						</li>
					</ul>
				</details>
			{/if}
		</nav>
	</aside>

	<!-- CENTER: the reading column -->
	<article lang={data.contentLocale} class="doc-article" bind:this={prose}>
		{#if ui.docsNavCollapsed}
			<button
				type="button"
				class="show-contents"
				onclick={() => setDocsNavCollapsed(false)}
				aria-expanded="false"
			>
				{t('Show contents')}
			</button>
		{/if}
		<header class="doc-header">
			<p class="doc-group">{t(data.meta.group)}</p>
			<h1>{t(data.meta.title)}</h1>
			{#if data.meta.slug === 'overview'}
				<Pronounce />
			{/if}
			<p class="doc-summary">{t(data.meta.summary)}</p>
		</header>
		<div class="prose" use:codeExamples={data.doc.html}>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- rendered from the docs corpus -->
			{@html data.doc.html}
		</div>

		<nav class="doc-pager" aria-label={t('Adjacent documentation')}>
			{#if prevDoc}
				<a class="pager-link prev" href={href(`/docs/${data.version}/${prevDoc.slug}`)}>
					<span class="pager-dir">{t('Previous')}</span>
					<span class="pager-title">{t(prevDoc.title)}</span>
				</a>
			{:else}
				<span></span>
			{/if}
			{#if nextDoc}
				<a class="pager-link next" href={href(`/docs/${data.version}/${nextDoc.slug}`)}>
					<span class="pager-dir">{t('Next')}</span>
					<span class="pager-title">{t(nextDoc.title)}</span>
				</a>
			{/if}
		</nav>
	</article>

	<!-- RIGHT: the figure for the section being read -->
	<aside
		class="doc-rail"
		class:open={railOpenMobile}
		aria-label={t('Compiled example for the active section')}
	>
		{#if activeExample}
			{#key activeExample.id}
				<div class="rail-body">
					<div class="rail-tools" role="group" aria-label={t('Example controls')}>
						<button type="button" aria-pressed={railEditing} onclick={toggleRailEdit}>
							{railEditing ? t('Done editing') : t('Edit here')}
						</button>
						<button
							type="button"
							aria-pressed={railGeometry}
							onclick={() => (railGeometry = !railGeometry)}
						>
							{t('Geometry')}
						</button>
						<button
							type="button"
							aria-pressed={railExploded}
							onclick={() => setRailExploded(!railExploded)}
						>
							{t('Explode')}
						</button>
						<button type="button" onclick={() => railPlotter?.pulse()}>
							{t('Pulse')}
						</button>
						<button type="button" onclick={copyRailSvg}>
							{railCopied ? t('Copied') : t('Copy SVG')}
						</button>
					</div>
					<figure class="rail-figure">
						<PlotterBed
							bind:this={railPlotter}
							bind:exploded={() => railExploded, setRailExploded}
							grid={railGeometry}
							compact={true}
							svg={railSvg ?? activeExample.svg}
							evidence={railSvg ? railEvidence : activeExample.evidence}
							ms={railMs}
						/>
						<figcaption class="rail-caption">
							{t(activeExample.title)}
							{#if railEditing && railMs !== undefined}
								<span class="tabular">{t(railMs)} {t('ms')}</span>
							{/if}
						</figcaption>
					</figure>
					{#if railEditing}
						<div class="rail-editor-host">
							<CodeEditor
								bind:value={() => railSource, setRailSource}
								errorLine={railErrorLine}
								ariaLabel={t('Edit active example source')}
								compact={true}
							/>
						</div>
						{#if railError}
							<p class="rail-error" role="alert">{railError}</p>
						{/if}
					{:else}
						<div class="rail-src">
							<CodeEditor
								readonly
								fit
								compact
								ariaLabel="Scrollable active example source"
								value={activeExample.source}
							/>
						</div>{/if}
					<EnginePicker bind:engine version={data.latest} />
					<a
						class="btn rail-open"
						href={href(
							playgroundHref(data.latest, {
								source: railEditing ? railSource : activeExample.source,
								bounds: activeExample.bounds,
								title: activeExample.fenceTitle,
								labels: activeExample.labels,
								standard: activeExample.standard
							}) +
								'&engine=' +
								engine
						)}
					>
						{t('Open in playground')}
					</a>
					<a
						class="btn"
						href={href(
							'/docs/rust/latest/getting-started' +
								(data.version === data.latestDocLine && /-example-\d+$/.test(activeExample.id)
									? '?example=' +
										encodeURIComponent(activeExample.id.replace(/-example-(\d+)$/, '-$1'))
									: '')
						)}
					>
						{t('Rust guide')}
					</a>
				</div>
			{/key}
		{:else}
			<p class="rail-empty">{t('This page has no figures.')}</p>
		{/if}
	</aside>

	<!-- Mobile bottom-sheet toggle -->
	<button
		type="button"
		class="rail-toggle btn"
		aria-expanded={railOpenMobile}
		onclick={() => (railOpenMobile = !railOpenMobile)}
	>
		{railOpenMobile ? t('Hide compiled example') : t('Show compiled example')}
	</button>
</div>

<style>
	.release-tree summary {
		padding: 0.3rem 0.9rem;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
	}
	.prose :global(.release-note) {
		border-block-start: 1px solid var(--line);
	}
	.prose :global(.release-note > summary) {
		display: flex;
		align-items: baseline;
		gap: 0.7rem;
		cursor: pointer;
	}
	.prose :global(.release-note > summary::before) {
		content: '';
		flex: none;
		inline-size: 0.5rem;
		block-size: 0.5rem;
		border-inline-end: 2px solid var(--ink-mute);
		border-block-end: 2px solid var(--ink-mute);
		rotate: -45deg;
	}
	.prose :global(.release-note[open] > summary::before) {
		rotate: 45deg;
	}
	.prose :global(.release-note > summary h2) {
		margin-block: 0.8rem;
		font-size: 1.125rem;
	}
	.docs-shell {
		display: grid;
		grid-template-columns: clamp(190px, 16vw, 244px) minmax(0, 1fr) minmax(
				270px,
				var(--preview-width)
			);
		inline-size: min(100%, 1440px);
		margin-inline: auto;
		min-block-size: calc(100vh - var(--header-h));

		&.nav-collapsed {
			grid-template-columns: minmax(0, 1fr) minmax(270px, var(--preview-width));
		}
	}

	/* ----- left: contents ----- */
	.doc-nav {
		position: sticky;
		inset-block-start: var(--header-h);
		block-size: calc(100vh - var(--header-h));
		overflow-y: auto;
		padding: var(--space-6) var(--space-4) var(--space-6) 0;
		border-inline-end: 1px solid var(--line);
		font-size: var(--text-sm);
	}

	.docs-shell.nav-collapsed .doc-nav {
		display: none;
	}

	.doc-nav-head {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: var(--space-2);
		margin-block-end: var(--space-4);
	}

	.nav-title {
		margin: 0;
		font-weight: 700;
		font-size: var(--text-base);
	}

	.nav-meta {
		margin: 0;
		color: var(--ink-mute);
	}

	.collapse-toggle,
	.show-contents {
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--accent);
	}

	.show-contents {
		margin-block-end: var(--space-4);
	}

	.mobile-index-toggle {
		display: none;
		inline-size: 100%;
		justify-content: space-between;
		font-weight: 600;
	}

	.doc-nav details {
		margin-block-end: var(--space-4);

		& summary {
			list-style: none;
			cursor: pointer;
			font-weight: 700;
			color: var(--ink);
			margin-block-end: var(--space-1);

			&::-webkit-details-marker {
				display: none;
			}
		}

		& ul {
			list-style: none;
			margin: 0;
			padding: 0;
		}

		& li a {
			display: block;
			padding: 0.25rem var(--space-2);
			border-radius: 6px;
			color: var(--ink);

			&:hover {
				text-decoration: none;
				background: var(--wash);
			}

			/* The page being read carries the highlighter. */
			&[aria-current='page'] {
				font-weight: 600;
				background: var(--mark);
				color: var(--mark-ink);
			}
		}
	}

	.ecosystem-nav {
		margin-block-start: var(--space-5);
		padding-block-start: var(--space-4);
		border-block-start: 1px solid var(--line);
	}

	.doc-nav details.ecosystem-nav li a.eco-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.eco-ver {
		font-family: var(--font-mono);
		font-size: 0.72rem;
		color: var(--ink-mute);
		flex-shrink: 0;
	}

	.section-tree {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;

		& a {
			display: flex;
			gap: var(--space-2);
			padding-inline-start: var(--space-5) !important;
			color: var(--ink-mute) !important;
			font-weight: 400 !important;

			&.active {
				color: var(--ink) !important;
				border-inline-start-color: var(--accent) !important;
			}
		}
	}

	/* ----- center: the reading column ----- */
	.doc-article {
		padding: 24px clamp(16px, 1.8vw, 28px) var(--space-16);
		min-inline-size: 0;
	}

	.doc-header {
		max-inline-size: var(--measure);
		margin-block-end: var(--space-8);

		& h1 {
			margin-block: var(--space-1) var(--space-3);
		}
	}

	.doc-group {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}

	.doc-summary {
		margin: var(--space-3) 0 0;
		font-size: var(--text-md);
		line-height: 1.45;
		color: var(--ink-mute);
	}

	.doc-pager {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-6);
		max-inline-size: var(--measure);
		margin-block-start: var(--space-12);
		padding-block-start: var(--space-4);
		border-block-start: 1px solid var(--line);
	}

	.pager-link {
		display: grid;
		gap: var(--space-1);
		color: var(--ink);

		&.next {
			text-align: end;
		}

		&:hover .pager-title {
			text-decoration: underline;
			text-underline-offset: 0.2em;
		}

		&:hover {
			text-decoration: none;
		}
	}

	.pager-dir {
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}

	.pager-title {
		font-weight: 700;
		font-size: var(--text-md);
		color: var(--accent);
	}

	/* ----- right: the figure ----- */
	.doc-rail {
		position: sticky;
		inset-block-start: var(--header-h);
		block-size: calc(100vh - var(--header-h));
		overflow-y: auto;
		padding: var(--space-8) 0 var(--space-8) var(--space-6);
		border-inline-start: 1px solid var(--line);
	}

	.rail-figure {
		margin: 0;
	}

	/* The compiler's own caption repeats the figure title; the numbered caption
	   below the frame replaces it. */
	.rail-figure :global(.schemd-frame figcaption) {
		display: none;
	}

	.rail-caption {
		margin-block: var(--space-2) var(--space-4);
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}

	.rail-src {
		--editor-max: 40vh;
		font-size: 0.8125rem;
	}

	.rail-tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-block-end: var(--space-2);

		& button {
			padding: 0.2rem 0.55rem;
			border: 1px solid var(--line);
			border-radius: 6px;
			font-size: 0.75rem;
			font-weight: 600;
			color: var(--ink-mute);
			background: var(--wash);

			&:hover {
				color: var(--ink);
			}

			&[aria-pressed='true'] {
				background: var(--mark);
				color: var(--mark-ink);
				border-color: var(--mark);
			}
		}
	}

	.rail-editor-host {
		block-size: 210px;
		min-block-size: 180px;
		margin-block-end: var(--space-3);
	}

	.rail-error {
		margin: calc(-1 * var(--space-2)) 0 var(--space-3);
		font-size: var(--text-sm);
		color: var(--danger);
	}

	.rail-open {
		margin-block-start: var(--space-4);
	}

	.rail-empty {
		color: var(--ink-mute);
	}

	.rail-toggle {
		display: none;
	}

	/* ----- narrower screens: contents as a disclosure, figure as a sheet ----- */
	@media (max-width: 1080px) {
		.docs-shell,
		.docs-shell.nav-collapsed {
			grid-template-columns: minmax(0, 1fr);
			--rail-toggle-clearance: calc(var(--space-4) * 2 + 2.75rem);
		}

		.doc-nav,
		.docs-shell.nav-collapsed .doc-nav {
			display: block;
			position: static;
			block-size: auto;
			border-inline-end: none;
			border-block-end: 1px solid var(--line);
			padding: var(--space-3) 0;
			overflow: visible;
		}

		.doc-nav-head {
			margin: 0;
		}

		.nav-heading,
		.collapse-toggle,
		.show-contents {
			display: none;
		}

		.mobile-index-toggle {
			display: flex;
		}

		.doc-nav-tree {
			display: none;
			margin-block-start: var(--space-3);
			max-block-size: 60vh;
			overflow-y: auto;
		}

		.doc-nav.mobile-open .doc-nav-tree {
			display: block;
		}

		.doc-article {
			padding-inline: 0;
		}

		.doc-rail {
			position: fixed;
			inset-inline: 0;
			inset-block: auto 0;
			block-size: min(70vh, 560px);
			z-index: 60;
			padding: var(--space-4);
			padding-block-end: var(--rail-toggle-clearance);
			background: var(--bg);
			border: 1px solid var(--edge);
			border-radius: var(--radius-lg) var(--radius-lg) 0 0;
			box-shadow: var(--shadow-overlay);
			transform: translateY(100%);
			transition: transform var(--dur-sheet) var(--ease-sheet);

			&.open {
				transform: translateY(0);
			}
		}

		.rail-toggle {
			display: inline-flex;
			position: fixed;
			inset-block-end: var(--space-4);
			inset-inline-end: var(--space-4);
			z-index: 61;
		}
	}

	@media (max-width: 620px) {
		.doc-article {
			padding-block: var(--space-5) calc(var(--space-16) + 3rem);
			overflow: hidden;
		}

		.doc-header h1 {
			font-size: clamp(1.75rem, 9vw, var(--text-2xl));
		}

		.doc-summary {
			font-size: var(--text-base);
		}

		.docs-shell,
		.docs-shell.nav-collapsed {
			--rail-toggle-clearance: calc(var(--space-3) * 2 + 2.75rem);
		}

		.doc-rail {
			block-size: min(82vh, 620px);
			padding: var(--space-3);
			padding-block-end: var(--rail-toggle-clearance);
		}

		.rail-toggle {
			inset-inline: var(--space-3);
			inset-block-end: var(--space-3);
			justify-content: center;
		}
	}

	.reader-tools {
		display: none;
	}
	@media (min-width: 1081px) {
		.docs-shell {
			grid-template-rows: auto 1fr;
		}
		.reader-tools {
			display: flex;
			grid-column: 1/-1;
			align-items: center;
			justify-content: flex-end;
			gap: 18px;
			border-bottom: 1px solid var(--line);
			padding-block: 10px;
		}
		.reader-tools label {
			display: flex;
			align-items: center;
			gap: 8px;
			font-size: 0.82rem;
			font-weight: 600;
		}
		.reader-tools input {
			accent-color: var(--accent);
			direction: ltr;
		}
		.docs-shell.reading {
			grid-template-columns: minmax(0, 1fr);
			max-width: 970px;
		}
		.reading :is(.doc-nav, .doc-rail, .show-contents) {
			display: none;
		}
		.reading .reader-tools {
			position: sticky;
			top: var(--header-h);
			background: var(--bg);
			z-index: 5;
		}
		.reading .reader-tools button {
			background: var(--accent);
			color: var(--accent-ink);
		}
		.reading .doc-header,
		.reading .prose {
			max-inline-size: none;
		}
		.reading .prose :global(:is(p, ul, ol, h2, h3)) {
			max-width: 70ch;
		}
		.reading .doc-article {
			padding-inline: 0;
		}
		.doc-rail {
			padding: 20px 0 20px 16px;
		}
	}
	.doc-article :global(.code-example .editor.fit) {
		resize: vertical;
		max-block-size: 78dvh;
		min-block-size: 2.3rem;
	}
	.doc-header h1 {
		letter-spacing: -0.045em;
	}
</style>
