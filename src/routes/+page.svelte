<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	import type { PageProps } from './$types';

	import { browser } from '$app/env';
	import Seo from '#lib/components/Seo.svelte';
	import Pronounce from '#lib/components/Pronounce.svelte';
	import PlotterBed from '#lib/components/PlotterBed.svelte';
	import { compileInBrowser, prefetchCompiler } from '#lib/compile-client.ts';
	import type { PlotterEvidence } from '#lib/plotter-evidence.ts';
	import { playgroundHref } from '#lib/state-uri.ts';
	import { trackInteraction } from '#lib/telemetry.ts';
	import FollowOneNet from '#lib/continuity/FollowOneNet.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';

	let { data }: PageProps = $props();

	/* ---------- Plotter Sheet views & motion controls ---------- */
	type View = 'split' | 'live' | 'netlist' | 'svg';
	const VIEWS: readonly { id: View; label: string }[] = [
		{ id: 'split', label: 'Source + drawing' },
		{ id: 'live', label: 'Edit live' },
		{ id: 'netlist', label: 'Netlist' },
		{ id: 'svg', label: 'SVG out' }
	];
	let view = $state<View>('split');
	let stage = $state(300);
	let exploded = $state(false);
	let showNets = $state(false);
	let showGrid = $state(false);
	let plotter = $state<PlotterBed | undefined>();

	const STAGES = [
		{
			id: 0,
			label: 'Source',
			badge: 'Parse',
			detail: 'The parser reads each line and flags syntax errors.'
		},
		{
			id: 1,
			label: 'Draft',
			badge: 'Draft',
			detail: 'The compiler positions the parts and measures the sheet.'
		},
		{
			id: 2,
			label: 'Route',
			badge: 'Route',
			detail: 'The router connects the terminals and marks junctions and crossings.'
		},
		{
			id: 3,
			label: 'Ink',
			badge: 'Ink',
			detail: 'The guides disappear, leaving the finished SVG.'
		}
	] as const;

	const activeStageIndex = $derived(Math.min(3, Math.round(stage / 100)));
	const activeStageInfo = $derived(STAGES[activeStageIndex]!);

	function setStageStep(index: number): void {
		stage = index * 100;
	}

	const specimens = $derived([...data.families, ...Object.values(data.figures)]);
	let specimenIndex = $state(0);
	const specimen = $derived(specimens[specimenIndex]!);
	let fullSource = $state(false);
	let archived = $state(false);
	const companions = $derived(data.ecosystemPackages.filter((pkg) => pkg.slug !== 'core'));

	/* ---------- Live drafting presets ---------- */
	const DRAFTED_RC = `source:VS "5 V" #slate [type=voltage-dc]
resistor:RS "10 k\\Omega" #amber
capacitor:CS "100 nF" #cyan [orientation=down]
ground:GS #slate

VS.positive -> RS.in #blue [ortho]
RS.out -> CS.in #cyan [ortho]
CS.out -> GS.in #slate [ortho]
VS.negative -> GS.in #slate [ortho]`;

	const PRESETS = $derived([
		{ id: 'analog', label: 'Analog', title: 'Drafted RC filter', source: DRAFTED_RC },
		...data.families.map((family) => ({
			id: family.id,
			label: family.family,
			title: family.title,
			source: family.source
		}))
	]);

	let livePreset = $state('analog');
	let liveSource = $state(DRAFTED_RC);
	let liveTitle = $state('Drafted RC filter');
	let liveSvg = $state('');
	let liveEvidence = $state<PlotterEvidence | undefined>();
	let liveError = $state<string | undefined>();
	let liveErrorLine = $state<number | undefined>();

	let liveStats = $state<
		| {
				readonly ms: number;
				readonly components: number;
				readonly connections: number;
				readonly width: number;
				readonly height: number;
		  }
		| undefined
	>();
	let liveGeneration = 0;

	function selectPreset(preset: { id: string; title: string; source: string }): void {
		livePreset = preset.id;
		liveTitle = preset.title;
		liveSource = preset.source;
	}

	function openLiveEditor(): void {
		if (browser) {
			prefetchCompiler();
		}
		view = 'live';
	}

	$effect(() => {
		if (!browser || view !== 'live') return;
		const source = liveSource;
		const title = liveTitle;
		const generation = ++liveGeneration;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			const outcome = await compileInBrowser(
				{ source, width: 840, height: 600, autoBounds: true, title, mode: 'full' },
				controller.signal
			);
			if (generation !== liveGeneration || controller.signal.aborted) return;
			if (!outcome) {
				liveError = 'Compiler unavailable.';
				liveErrorLine = undefined;
				return;
			}
			if (outcome.ok) {
				liveError = undefined;
				liveErrorLine = undefined;
				liveSvg = outcome.svg;
				liveEvidence = outcome.evidence;
				liveStats = {
					ms: outcome.ms,
					components: outcome.metrics.components,
					connections: outcome.metrics.connections,
					width: outcome.sheet?.width ?? 840,
					height: outcome.sheet?.height ?? 600
				};
			} else {
				liveErrorLine = outcome.line === undefined ? undefined : outcome.line - 1;
				liveError =
					outcome.line === undefined ? outcome.message : `Line ${outcome.line}: ${outcome.message}`;
			}
		}, 24);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	/* ---------- Source-line <-> copper highlighting ---------- */
	let focusLine = $state<number | undefined>(undefined);
	let focusNet = $state<string | undefined>(undefined);
	/* The pen plot marks the line it is drawing. It is kept apart from the
	   reader's own focus, so a plot never clears a net the reader traced. */
	let plotLine = $state<number | undefined>(undefined);

	const focusLines = $derived(
		focusLine !== undefined
			? [focusLine]
			: focusNet !== undefined
				? (data.hero.nets.find((entry) => entry.id === focusNet)?.lines ?? [])
				: plotLine !== undefined
					? [plotLine]
					: undefined
	);
	const focusStyle = $derived.by(() => {
		if (focusLines === undefined) return '';
		const lit = focusLines
			.filter(Number.isInteger)
			.map((line) => `[data-source-line="${line}"]`)
			.join(',');
		const host = ':is([data-hero-drawing],[data-hero-stack])';
		const dim = lit === '' ? '' : `:not(${lit})`;
		const bold =
			lit === ''
				? ''
				: `${host} :is(${lit}){filter:drop-shadow(0 0 3px var(--mark)) drop-shadow(0 0 6px var(--mark))}${host} :is(${lit}) .schematic-trace{stroke-width:2.8}${host} .callout-pill:is(${lit}) rect{fill:var(--mark);stroke:var(--ink)}${host} .callout-pill:is(${lit}) text{fill:var(--mark-ink)}`;
		return `<style>${host} [data-source-line]${dim}{opacity:.14}${bold}</style>`;
	});

	function traceNet(id: string): void {
		focusLine = undefined;
		focusNet = id;
		view = 'split';
	}

	/* ---------- Keyboard shortcuts on the Plotter Sheet ---------- */
	function onWindowKeydown(event: KeyboardEvent): void {
		const target = event.target instanceof HTMLElement ? event.target : null;
		if (
			target &&
			(target.tagName === 'INPUT' ||
				target.tagName === 'TEXTAREA' ||
				target.tagName === 'SELECT' ||
				target.isContentEditable)
		) {
			return;
		}
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		if (view !== 'split' && view !== 'live') return;
		if (event.key.toLowerCase() === 'e') {
			exploded = !exploded;
		} else if (event.key.toLowerCase() === 'p') {
			plotter?.pulse();
		} else if (event.key >= '1' && event.key <= '4' && view === 'split') {
			setStageStep(Number(event.key) - 1);
		}
	}

	/* ---------- Installation ---------- */
	const MANAGERS = ['npm', 'pnpm', 'bun', 'yarn', 'deno'] as const;
	type Manager = (typeof MANAGERS)[number];
	const INSTALL: Record<Manager, string> = {
		npm: 'npm i @schemd/core',
		pnpm: 'pnpm add @schemd/core',
		bun: 'bun add @schemd/core',
		yarn: 'yarn add @schemd/core',
		deno: 'deno add npm:@schemd/core'
	};
	let pm = $state<Manager>('npm');
	const installCmd = $derived(INSTALL[pm]);
	let copied = $state(false);
	async function copyInstall(): Promise<void> {
		try {
			await navigator.clipboard.writeText(installCmd);
			trackInteraction('copy_install');
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			/* Clipboard unavailable: the command stays visible to select. */
		}
	}

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'SoftwareApplication',
			name: '@schemd/core',
			alternateName: 'schemd',
			description:
				'A text-to-schematic compiler with no dependencies. It turns lines of text into routed, accessible, deterministic SVG drawings of electrical, digital, quantum and UML diagrams.',
			applicationCategory: 'DeveloperApplication',
			operatingSystem: 'Node.js 24+',
			softwareVersion: data.latest,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
			author: {
				'@type': 'Person',
				name: 'John Owolabi Idogun',
				url: 'https://www.johnowolabiidogun.dev'
			}
		})
	);
</script>

<svelte:window onkeydown={onWindowKeydown} />

<Seo
	title={t('schemd: text-to-schematic compiler')}
	description={t(
		'schemd (pronounced “skemd”) compiles lines of text into routed, accessible, deterministic SVG drawings of electrical, digital, quantum and UML diagrams. No dependencies, Node 24 or newer.'
	)}
	canonicalPath="/"
	{jsonLd}
/>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- built from integer line numbers only -->
	{@html focusStyle}
</svelte:head>

<article class="front page">
	<header class="intro">
		<div>
			<h1>{t('Schematics from plain text')}</h1>
			<p class="lede">
				{t(
					'Write one part or one wire per line. schemd places the parts, routes the wires and draws the SVG.'
				)}
			</p>
		</div>
		<div class="tb-actions">
			<a
				class="btn btn-solid"
				href={href(
					playgroundHref(data.latest, {
						source: data.follow.source,
						title: 'Voltage divider',
						bounds: 'auto'
					})
				)}
			>
				{t('Open the playground')}
			</a>
			<a class="btn" href={href(`/docs/${data.latest}/overview`)}>
				{t('Read the documentation')}
			</a>
		</div>
	</header>

	<FollowOneNet demo={data.follow} />

	<section class="promises" aria-labelledby="promises">
		<h2 id="promises">{t('What stays true while you work')}</h2>
		<div>
			<h3>{t('Looking never edits')}</h3>
			<p>
				{t(
					'Open a circuit as JSON, SVG or a Markdown fence and your source stays as you wrote it. A change made in another format is a draft until you apply it.'
				)}
			</p>
		</div>
		<div>
			<h3>{t('A net keeps its identity')}</h3>
			<p>
				{t(
					'Rename it, move its parts or reorder the lines. The net you follow keeps its colour and its pins, and if an edit splits or removes it, the page tells you.'
				)}
			</p>
		</div>
		<div>
			<h3>{t('A check says what it checked')}</h3>
			<p>
				{t(
					'Compiled means every line was read, placed and wired. A conversion check compares connections pin by pin. Neither says the circuit will work.'
				)}
			</p>
		</div>
	</section>

	<section class="plotter-hero" aria-labelledby="stages">
		<h2 id="stages">{t('Watch it being drawn')}</h2>
		<div class="margin-col">
			{#if view === 'live'}
				<div class="live-margin">
					<div class="live-head">
						<div class="presets" role="group" aria-label={t('Starter examples')}>
							{#each PRESETS as preset (preset.id)}
								<button
									type="button"
									aria-pressed={livePreset === preset.id}
									onclick={() => selectPreset(preset)}
								>
									{t(preset.label)}
								</button>
							{/each}
						</div>
						<a
							class="live-open"
							href={href(
								playgroundHref(data.latest, {
									source: liveSource,
									bounds: 'auto',
									title: liveTitle
								})
							)}
						>
							{t('Open in playground')}
						</a>
					</div>
					<div class="live-editor-host">
						<CodeEditor
							bind:value={liveSource}
							errorLine={liveErrorLine}
							ariaLabel={t('Live schemd source')}
							compact={true}
						/>
					</div>
					{#if liveError}
						<p class="live-error" role="alert">{liveError}</p>
					{/if}
				</div>
			{:else}
				<div class="source-plate">
					<div class="source-head">
						<span class="mono-tag">{t(data.hero.title)}</span>
						<span class="mono-hint">{t('Hover a line to find its wire.')}</span>
					</div>
					<div class="source-list">
						<CodeEditor
							readonly
							fit
							compact
							ariaLabel="Source; hover or focus a line to trace it"
							value={data.hero.source}
							mappedLine={focusLines?.[0] === undefined ? undefined : focusLines[0] - 1}
							ontrace={(line) => {
								focusNet = undefined;
								focusLine = line === undefined ? undefined : line + 1;
							}}
							oncaretline={(line) => {
								if (browser && document.activeElement?.closest('.source-list')) {
									focusNet = undefined;
									focusLine = line + 1;
								}
							}}
						/>
					</div>
				</div>
			{/if}
		</div>

		<div class="bed-col">
			<div class="instrument-bar">
				<div class="views" role="tablist" aria-label={t('Compiler views')}>
					{#each VIEWS as option (option.id)}
						<button
							type="button"
							role="tab"
							aria-selected={view === option.id}
							onclick={() => (option.id === 'live' ? openLiveEditor() : (view = option.id))}
						>
							{t(option.label)}
						</button>
					{/each}
				</div>
			</div>

			{#if view === 'split'}
				<PlotterBed
					bind:this={plotter}
					bind:stage
					bind:exploded
					grid={showGrid}
					heroHost={true}
					autoPlot={false}
					svg={data.hero.svg}
					sheetWidth={data.hero.sheet.width}
					sheetHeight={data.hero.sheet.height}
					evidence={data.hero.evidence}
					ms={data.hero.ms}
					onfocusline={(line) => {
						/* Hovering a wire picks its line; moving off one only drops
						   the hovered line and leaves a traced net in place. */
						if (line === undefined) {
							focusLine = undefined;
							return;
						}
						focusNet = undefined;
						focusLine = line;
					}}
					onplotline={(line) => {
						plotLine = line;
					}}
				/>
				{#if showNets}
					<div class="net-strip" role="group" aria-label={t('Highlight a net on the drawing')}>
						{#each data.hero.nets as net (net.id)}
							<button
								type="button"
								class="net-pill"
								aria-pressed={focusNet === net.id}
								onclick={() => {
									focusLine = undefined;
									focusNet = focusNet === net.id ? undefined : net.id;
								}}
							>
								{t(net.id)}
							</button>
						{/each}
					</div>
				{/if}
			{:else if view === 'live'}
				{#if liveSvg}
					<PlotterBed
						bind:this={plotter}
						bind:stage
						bind:exploded
						grid={showGrid}
						svg={liveSvg}
						sheetWidth={liveStats?.width}
						sheetHeight={liveStats?.height}
						evidence={liveEvidence}
						ms={liveStats?.ms}
					/>
				{:else}
					<div class="inset live-waiting">
						<p class="note">{t('Compiling in this tab…')}</p>
					</div>
				{/if}
			{:else if view === 'netlist'}
				<div class="inset netlist">
					<p class="table-caption">
						{t('Nets of the drawing, from')} <code>buildNetlist</code>
					</p>
					<table class="spec">
						<thead>
							<tr>
								<th scope="col">{t('Net')}</th>
								<th scope="col">{t('Terminals')}</th>
								<th scope="col">{t('Lines')}</th>
							</tr>
						</thead>
						<tbody>
							{#each data.hero.nets as net (net.id)}
								<tr>
									<td>
										<button
											type="button"
											class="net-id"
											onclick={() => traceNet(net.id)}
											aria-label={t('Trace net {0} on the drawing', [net.id])}
										>
											{t(net.id)}
										</button>
									</td>
									<td><code>{net.terminals.join(', ')}</code></td>
									<td class="tabular">{t(net.lines.join(', '))}</td>
								</tr>
							{/each}
						</tbody>
					</table>
					<p class="note">
						{data.hero.issues === 0
							? t('verifyNetlist reports no problems with this circuit.')
							: t('verifyNetlist reports {0} findings.', [data.hero.issues])}
					</p>
				</div>
			{:else}
				<div class="svg-out">
					<CodeEditor
						readonly
						fit
						compact
						language="plain"
						value={data.hero.svgHead}
						ariaLabel="The beginning of the compiled SVG"
					/>
				</div>
			{/if}

			{#if view === 'split' || view === 'live'}
				<div class="motion-controls" role="group" aria-label={t('Plotter controls')}>
					<button type="button" onclick={() => plotter?.plot()}>
						<svg
							aria-hidden="true"
							viewBox="0 0 18 18"
							width="15"
							height="15"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linejoin="round"
						>
							<path d="M4 3L14 9L4 15Z" />
						</svg>{t('Plot')}
					</button>

					<button type="button" aria-pressed={exploded} onclick={() => (exploded = !exploded)}>
						<svg
							aria-hidden="true"
							viewBox="0 0 18 18"
							width="15"
							height="15"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linejoin="round"
						>
							<path d="M1 5L9 1L17 5L9 9ZM1 9L9 13L17 9M1 13L9 17L17 13" />
						</svg>{t('Explode')}
					</button>
					<button type="button" aria-pressed={showGrid} onclick={() => (showGrid = !showGrid)}>
						<svg
							aria-hidden="true"
							viewBox="0 0 18 18"
							width="15"
							height="15"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linejoin="round"
						>
							<path d="M2 2H16V16H2ZM2 9H16M9 2V16" />
						</svg>{t('Geometry')}
					</button>
					{#if view === 'split'}
						<button type="button" aria-pressed={showNets} onclick={() => (showNets = !showNets)}>
							<svg
								aria-hidden="true"
								viewBox="0 0 18 18"
								width="15"
								height="15"
								fill="none"
								stroke="currentColor"
								stroke-width="1.5"
								stroke-linejoin="round"
							>
								<path d="M2 14V5H12M9 5V14H16M1 13H3V15H1ZM12 4H14V6H12ZM15 13H17V15H15Z" />
							</svg>{t('Nets')}
						</button>
					{/if}
					<button type="button" onclick={() => plotter?.pulse()}>
						<svg
							aria-hidden="true"
							viewBox="0 0 18 18"
							width="15"
							height="15"
							fill="none"
							stroke="currentColor"
							stroke-width="1.5"
							stroke-linejoin="round"
						>
							<path d="M0 9H5L8 2L11 16L14 9H18" />
						</svg>{t('Pulse')}
					</button>
				</div>
			{/if}
			<div class="bed-caption tabular">
				<span>
					{#if view === 'live' && liveStats}
						{t(liveTitle)}: {t(liveStats.components)}
						{t('parts')}, {t(liveStats.connections)}
						{t('wires')}, {t(liveStats.width)}×{t(liveStats.height)}
					{:else}
						{t(data.hero.title)}: {t(data.hero.components)}
						{t('parts on')}
						{t(data.hero.nets.length)}
						{t('nets')}
					{/if}
				</span>
				{#if view === 'split' || view === 'live'}<button
						type="button"
						class="tabular"
						onclick={() => plotter?.flashRealSpeed()}
					>
						{t(view === 'live' && liveStats ? liveStats.ms : data.hero.ms)}
						{t('ms')}
					</button>{/if}
			</div>
		</div>
	</section>

	<section class="instrument-strip" aria-label={t('Compiler pipeline and title block')}>
		<div class="vernier-panel">
			<div class="vernier-head">
				<span class="vernier-title">{t('Compiler pipeline')}</span>
				<div class="stage-stops" role="group" aria-label={t('Pipeline stages')}>
					{#each STAGES as stop (stop.id)}
						<button
							type="button"
							aria-pressed={activeStageIndex === stop.id}
							onclick={() => {
								if (view !== 'split' && view !== 'live') view = 'split';
								setStageStep(stop.id);
							}}
						>
							{t(stop.label)}
						</button>
					{/each}
				</div>
			</div>
			<div class="vernier-track vernier-rail">
				<input
					type="range"
					min="0"
					max="300"
					bind:value={stage}
					aria-label={t('Scrub compiler stages from source to inked SVG')}
				/>
			</div>
			<div class="stage-note">
				<span class="visually-hidden">{t(activeStageInfo.badge)}</span>
				<p>{t(activeStageInfo.detail)}</p>
			</div>
		</div>

		<div class="title-block">
			<div class="tb-top">
				<div class="install">
					<div class="seg" role="tablist" aria-label={t('Package manager')}>
						{#each MANAGERS as manager (manager)}
							<button
								type="button"
								role="tab"
								aria-selected={pm === manager}
								onclick={() => (pm = manager)}
							>
								{t(manager)}
							</button>
						{/each}
					</div>
					<div class="command">
						<code>{installCmd}</code>
						<button
							type="button"
							class="copy"
							onclick={copyInstall}
							aria-label={t('Copy install command')}
						>
							{copied ? t('Copied') : t('Copy')}
						</button>
					</div>
				</div>
			</div>
			<div class="tb-foot tabular">
				<span><Pronounce /></span>
				<span class="tb-meta">
					{t(data.latest)}, {t(data.evidence.kinds)}
					{t('kinds')}, 0 {t('deps')}
				</span>
			</div>
		</div>
	</section>

	<section class="showcase" aria-labelledby="draws">
		<header class="section-title">
			<h2 id="draws">{t('What it draws')}</h2>
			<a href={href('/examples')}>{t('Example gallery')}</a>
		</header>
		<div class="examples">
			<div class="compact-choices">
				<select
					aria-labelledby="draws"
					bind:value={specimenIndex}
					onchange={() => (archived = false)}
				>
					{#each specimens as item, index (item.id)}
						<option value={index}>{t(item.family)}: {t(item.title)}</option>
					{/each}
				</select>
				{#each [-1, 1] as step}
					<button
						type="button"
						aria-label={step === 1 ? t('Next') : t('Previous')}
						onclick={() => {
							specimenIndex = (specimenIndex + step + specimens.length) % specimens.length;
							archived = false;
						}}
					>
						{step === 1 ? '→' : '←'}
					</button>
				{/each}
			</div>
			<div class="choices" role="group" aria-labelledby="draws">
				{#each specimens as item, index (item.id)}
					<button
						type="button"
						aria-pressed={index === specimenIndex}
						onclick={() => {
							specimenIndex = index;
							archived = false;
						}}
					>
						<span><small>{t(item.family)}</small>{t(item.title)}</span>
					</button>
				{/each}
			</div>
			<figure class="specimen-plate">
				<div class="sheet-view" class:compare={specimen.id === 'junction'}>
					{#if specimen.id === 'junction'}
						<div class="seg" role="group" aria-label={t('Compare releases')}>
							<button type="button" aria-pressed={archived} onclick={() => (archived = true)}>
								0.8
							</button>
							<button type="button" aria-pressed={!archived} onclick={() => (archived = false)}>
								{data.latest}
							</button>
						</div>
					{/if}
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- built-in examples and the archived reference drawing -->
					{@html archived ? data.junction08 : specimen.svg}
				</div>
				<figcaption>
					<div class="example-actions">
						<button
							type="button"
							aria-expanded={fullSource}
							aria-controls="specimen-source"
							onclick={() => (fullSource = !fullSource)}
						>
							<span aria-hidden="true">{fullSource ? '−' : '+'}</span>
							{fullSource ? t('Collapse source') : t('Full source')}
						</button>
						<a
							href={href(
								playgroundHref(data.latest, {
									source: specimen.source,
									title: specimen.title,
									bounds: { width: specimen.width, height: specimen.height }
								})
							)}
						>
							{t('Open in playground')} <span aria-hidden="true">↗</span>
						</a>
					</div>
					<div id="specimen-source">
						{#key specimen.id}
							<CodeEditor
								readonly
								fit
								compact
								firstLineNumber={fullSource ? 1 : specimen.sampleLine}
								value={fullSource
									? specimen.source
									: specimen.source.split('\n')[specimen.sampleLine - 1]!}
								ariaLabel={t(specimen.title)}
							/>
						{/key}
					</div>
				</figcaption>
			</figure>
		</div>
	</section>

	<div class="reference">
		<section aria-labelledby="glance">
			<h2 id="glance">{t('At a glance')}</h2>
			<a class="core-link" href={href(`/docs/${data.docLines[0] ?? data.latest}/overview`)}>
				<code>@schemd/core</code> <span>v{data.latest} ↗</span>
			</a>
			<dl>
				<div>
					<dt>{t('Runs on')}</dt>
					<dd>{t('Node.js 24 or newer, browsers, web workers')}</dd>
				</div>
				<div>
					<dt>{t('Dependencies')}</dt>
					<dd>{t('None')}</dd>
				</div>
				<div>
					<dt>{t('Output')}</dt>
					<dd>{t('The same SVG bytes on every engine')}</dd>
				</div>
				<div>
					<dt>{t('Licence')}</dt>
					<dd>{t('MIT')}</dd>
				</div>
			</dl>
			<div class="counts">
				<a href={href('/components')}>
					<strong>{data.evidence.kinds}</strong>{t('Component kinds')}
				</a>
				<a href={href('/conformance')}>
					<strong>{data.evidence.clean}<span> / {data.evidence.diagrams}</span></strong>{t(
						'Diagrams with a clean report'
					)}
				</a>
			</div>
		</section>
		{#if companions.length}
			<section aria-labelledby="ecosystem-heading">
				<div class="section-title">
					<h2 id="ecosystem-heading">{t('Companions')}</h2>
					<a href={href('/packages')}>{t('Explore packages')}</a>
				</div>
				<ul class="packages">
					{#each companions as pkg (pkg.slug)}
						<li>
							<a href={href('/packages/' + pkg.slug)}>
								<strong>{pkg.name}</strong><span class="version">
									{pkg.latest ? 'v' + pkg.latest : t('Preview')}
								</span>
								<span class="description">{t(pkg.summary)}</span>
								<span class="pick" aria-hidden="true">↗</span>
							</a>
						</li>
					{/each}
				</ul>
				<a class="pipeline" href={href('/packages/pipeline')}>
					<svg
						width="30"
						height="16"
						viewBox="0 0 30 16"
						stroke="currentColor"
						fill="none"
						stroke-width="1.5"
						aria-hidden="true"
					>
						<rect x="1" y="1" width="6" height="6" /><rect x="23" y="9" width="6" height="6" /><path
							d="M7 4H15V12H23"
						/>
					</svg>{t('Run pipeline')}
				</a>
			</section>
		{/if}
	</div>
</article>

<style>
	.front {
		padding-block: clamp(1rem, 3vw, 3rem) var(--space-12);
	}
	.plotter-hero,
	.instrument-strip {
		display: grid;
		grid-template-columns: minmax(0, 4.7fr) minmax(0, 7.3fr);
		gap: clamp(1.5rem, 3.8vw, 4rem);
		align-items: start;
	}
	.margin-col,
	.bed-col {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-7);
	}
	.intro {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 14px 40px;
		padding-block-end: 22px;
	}
	.intro h1 {
		margin: 0;
		font-size: clamp(1.9rem, 1.3rem + 2.2vw, 3rem);
		line-height: 1.05;
		letter-spacing: -0.025em;
	}
	.lede {
		max-inline-size: 58ch;
		margin: 10px 0 0;
		font-size: 1.0625rem;
		color: var(--ink-mute);
	}
	.promises {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px 40px;
		padding-block: 52px;
	}
	.promises h2 {
		grid-column: 1 / -1;
	}
	.promises h3 {
		margin: 8px 0 6px;
		font-size: 1.0625rem;
	}
	.promises p {
		margin: 0;
		color: var(--ink-mute);
	}
	.plotter-hero > h2 {
		grid-column: 1 / -1;
		margin-block-end: -12px;
	}
	@media (max-width: 800px) {
		.promises {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.source-plate {
		overflow: hidden;
		border-block: 1px solid var(--line);
	}
	.source-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		padding-block: 0.65rem;
		font-size: var(--text-xs);
		color: var(--ink-mute);
	}
	.mono-tag {
		font: 600 var(--text-xs) var(--font-mono);
		color: var(--ink);
	}
	.source-list {
		--editor-max: 250px;
	}
	.source-list :global(.editor) {
		border: 0;
		border-top: 1px solid var(--line);
		border-radius: 0;
	}
	.stage-note {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
		line-height: 1.45;
	}
	.stage-note p {
		display: inline;
	}
	/* Live margin editor */
	.live-margin {
		display: grid;
		gap: var(--space-2);
		border-block: 1px solid var(--line-strong);
		padding-block: var(--space-3);
	}

	.live-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);

		& button {
			padding: 0.18rem 0.5rem;
			border: 1px solid var(--line);
			border-radius: var(--radius-sm);
			font-size: 0.78rem;
			font-weight: 600;
			color: var(--ink-mute);

			&[aria-pressed='true'] {
				background: var(--mark);
				color: var(--mark-ink);
				border-color: var(--mark);
			}
		}
	}

	.live-open {
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--accent);
	}

	.live-editor-host {
		block-size: 248px;
		min-block-size: 220px;
	}

	.live-error {
		margin: 0;
		font-size: var(--text-sm);
		color: var(--danger);
	}

	.bed-col {
		gap: 0;
		background: var(--bg);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.instrument-bar,
	.views,
	.motion-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
	}
	.instrument-bar {
		justify-content: space-between;
		padding-inline: 1rem;
		border-bottom: 1px solid var(--line);
	}
	.views {
		gap: clamp(0.8rem, 2vw, 2rem);
	}
	.views button,
	.motion-controls button {
		font-size: var(--text-sm);
		font-weight: 550;
		color: var(--ink-mute);
	}
	.views button {
		padding: 0.85rem 0;
		box-shadow: inset 0 -2px transparent;
	}
	.views button[aria-selected='true'] {
		color: var(--ink);
		box-shadow: inset 0 -2px var(--accent);
	}
	.motion-controls {
		border-top: 1px solid var(--line);
		padding: 0.4rem 0.6rem;
		gap: 0.3rem;
	}
	.motion-controls button {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		padding: 0.42rem 0.6rem;
		border-radius: var(--radius-sm);
	}
	.motion-controls button:first-child {
		background: var(--ink);
		color: var(--bg);
	}
	.motion-controls button[aria-pressed='true'] {
		background: var(--mark);
		color: var(--mark-ink);
	}
	.views button:hover,
	.bed-caption > button:hover {
		color: var(--accent);
	}
	.motion-controls button:hover {
		background: var(--wash);
		color: var(--ink);
	}
	.bed-col :global(.plotter-bed) {
		border-radius: 0;
		border: 0;
	}
	.bed-col :global(.plotter-bed:not(.show-grid)) {
		background: var(--canvas-dots), var(--bg);
		--schematic-surface: transparent;
	}

	.bed-col > .net-strip {
		padding: 0.6rem 1rem;
	}
	.bed-caption {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.4rem 1rem;
		min-height: 42px;

		background: var(--bg-inset);
		border-top: 1px solid var(--line);
		font-size: var(--text-xs);
		color: var(--ink-mute);
	}
	.bed-caption > button {
		font: 500 var(--text-xs) var(--font-mono);
		color: var(--ok);
		padding-block: 0.3rem;
		white-space: nowrap;
		text-decoration: underline dotted;
		text-underline-offset: 0.2em;
	}
	.net-strip {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
	}

	.net-pill {
		padding: 0.18rem 0.55rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		font-family: var(--font-mono);
		font-size: 0.78rem;
		font-weight: 600;
		color: var(--ink-mute);
		background: var(--wash);

		&[aria-pressed='true'] {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--mark);
		}
	}

	.inset {
		margin: 0;
		padding: var(--space-5);
		background: var(--wash);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
	}

	.live-waiting {
		min-block-size: 320px;
		display: grid;
		place-items: center;
	}

	.net-id {
		font-weight: 700;
		color: var(--accent);
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.note {
		margin-block-end: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}

	.svg-out {
		max-block-size: 460px;
		overflow: auto;
		font-size: 0.8rem;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.instrument-strip {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		margin-top: 2rem;
		padding-block: 1.4rem;
		border-block: 1px solid var(--line-strong);
		align-items: center;
	}
	.vernier-panel {
		display: grid;
		gap: var(--space-2);
	}
	.vernier-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.vernier-title {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		font-weight: 700;
		color: var(--ink-mute);
	}

	.stage-stops {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);

		& button {
			padding: 0.15rem 0.5rem;
			border: 1px solid var(--line);
			border-radius: var(--radius-sm);
			background: var(--bg);
			font-family: var(--font-mono);
			font-size: 0.74rem;
			color: var(--ink-mute);

			&[aria-pressed='true'] {
				background: var(--mark);
				color: var(--mark-ink);
				border-color: var(--mark);
				font-weight: 700;
			}
		}
	}

	.vernier-track {
		display: flex;
		align-items: center;
		block-size: 34px;
		padding-inline: var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background-color: var(--bg);

		& input {
			inline-size: 100%;
			accent-color: var(--accent);
			cursor: ew-resize;
		}
	}

	.title-block {
		display: grid;
		gap: 1rem;
	}
	.install {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
	}

	.command {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-block-size: 34px;
		padding: 0.15rem var(--space-2) 0.15rem var(--space-3);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--wash);

		& code {
			font-size: 0.875rem;
		}
	}

	.copy {
		padding: 0.1rem 0.45rem;
		border-radius: var(--radius-sm);
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--accent);

		&:hover {
			background: var(--bg);
		}
	}

	.tb-actions {
		display: flex;
		flex-wrap: wrap;
		margin-top: 1.35rem;
		gap: 0.6rem;
	}
	.tb-actions .btn {
		min-height: 44px;
		padding-inline: 0.9rem;
		font-size: 0.95rem;
	}
	.tb-actions .btn:not(.btn-solid) {
		border-color: transparent;
		background: none;
		text-decoration: underline;
		text-decoration-color: var(--line-strong);
		text-underline-offset: 0.3em;
	}
	.tb-actions .btn:not(.btn-solid):hover {
		text-decoration-color: var(--accent);
		color: var(--accent);
	}
	.tb-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);

		font-size: 0.75rem;
		color: var(--ink-mute);
	}

	.tb-meta {
		font-family: var(--font-mono);
	}

	/* Browse one drawing at a scale that keeps its labels readable. */
	.showcase,
	.reference {
		margin-block-start: clamp(2.5rem, 5vw, 4.5rem);
	}
	.section-title,
	.example-actions,
	.core-link,
	.pipeline {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.65rem;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	h2 {
		font-size: clamp(1.65rem, 3vw, 2.3rem);
		line-height: 1.12;
		letter-spacing: -0.04em;
	}
	.examples {
		display: grid;
		grid-template-columns: minmax(16rem, 1fr) minmax(0, 2.15fr);
		gap: clamp(1.4rem, 4vw, 4rem);
		align-items: start;
		margin-top: 1.6rem;
	}
	.choices {
		display: grid;
		border-top: 1px solid var(--line-strong);
	}
	.choices button {
		text-align: left;
		display: grid;
		grid-template-columns: auto 1fr auto;
		gap: 1rem;
		align-items: center;
		min-height: 5.5rem;
		padding: 0.85rem 0.5rem;
		border-bottom: 1px solid var(--line);
		font-weight: 600;
		font-size: 1.12rem;
		line-height: 1.25;
	}
	.choices small,
	.version,
	.core-link span {
		font: 500 var(--text-xs) var(--font-mono);
		color: var(--ink-mute);
	}
	.choices small {
		display: block;
		margin-bottom: 0.35rem;
	}
	.choices button:is(:hover, [aria-pressed='true']) {
		background: var(--bg-inset);
	}
	.choices button[aria-pressed='true'] {
		box-shadow: inset 3px 0 var(--accent);
	}
	.choices button[aria-pressed='true'] small {
		color: var(--accent);
	}
	.pick {
		font-size: 1.35rem;
		color: var(--accent);
	}
	.specimen-plate {
		margin: 0;
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--bg);
	}
	.sheet-view {
		display: grid;
		position: relative;
		place-items: center;
		background: var(--canvas-dots), var(--bg);
		--schematic-surface: transparent;
		padding: 1rem;
	}
	.sheet-view :global(figure) {
		width: 100%;
		min-width: 0;
		margin: 0;
	}
	.sheet-view :global(figcaption) {
		display: none;
	}
	.sheet-view :global(svg) {
		display: block;
		width: 100%;
		height: clamp(15rem, 24vw, 20rem);
	}
	.sheet-view.compare {
		padding-block-start: 2.6rem;
	}
	.sheet-view .seg {
		position: absolute;
		top: 0.6rem;
		left: 0.6rem;
	}
	.example-actions {
		border-block: 1px solid var(--line);
		padding: 0.6rem 1rem;
	}
	.example-actions button {
		min-height: 1.75rem;
		font-weight: 600;
	}
	.example-actions button:hover {
		color: var(--accent);
	}
	#specimen-source {
		--editor-max: 18rem;
	}
	#specimen-source :global(.editor) {
		border: none;
		border-radius: 0;
	}
	.reference {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: clamp(2rem, 6vw, 6rem);
		padding-block: clamp(2rem, 4vw, 3.5rem) 0;
		border-top: 1px solid var(--line-strong);
	}
	.reference h2 {
		font-size: clamp(1.55rem, 2.4vw, 1.95rem);
	}
	.core-link,
	.packages {
		margin-top: 1.4rem;
		border-top: 1px solid var(--line-strong);
	}
	.core-link {
		padding-block: 1.2rem 0.85rem;
		color: var(--ink);
	}
	.core-link code,
	.packages strong {
		font: 650 1rem var(--font-mono);
	}
	dl {
		margin: 0;
		font-size: 0.93rem;
	}
	dl div {
		display: grid;
		grid-template-columns: minmax(6rem, 0.8fr) minmax(0, 2fr);
		gap: 0.8rem;
		padding-block: 0.55rem;
		border-top: 1px solid var(--line);
	}
	dt,
	.description {
		color: var(--ink-mute);
	}
	.counts {
		display: flex;
		gap: clamp(1rem, 4vw, 3rem);
		font-size: var(--text-sm);
		border-top: 1px solid var(--line-strong);
		margin-top: 1rem;
		padding-top: 1rem;
	}
	.counts a {
		color: var(--ink-mute);
	}
	.counts strong {
		font-size: 2.1rem;
		letter-spacing: -0.04em;
		display: block;
		color: var(--ink);
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}
	.counts strong span {
		color: var(--ink-mute);
		font-weight: 450;
		font-size: 1.5rem;
	}
	.counts a:hover,
	.packages a:hover,
	.core-link:hover {
		text-decoration: none;
	}
	.counts a:hover strong,
	.packages a:hover strong,
	.core-link:hover code {
		color: var(--accent);
	}
	.packages {
		padding: 0;
		margin-bottom: 0;
		list-style: none;
	}
	.packages a {
		display: grid;
		grid-template-columns: auto 1fr auto;
		align-items: center;
		gap: 0.35rem 0.85rem;
		padding-block: 0.95rem;
		border-bottom: 1px solid var(--line);
		color: var(--ink);
	}
	.packages .pick {
		grid-row: 1/3;
		grid-column: 3;
		color: var(--ink-mute);
	}
	.packages a:hover .pick {
		color: var(--accent);
	}
	.description {
		grid-column: 1/3;
		font-size: 0.92rem;
		line-height: 1.45;
	}
	.pipeline {
		justify-content: flex-start;
		margin-top: 1.25rem;
		width: fit-content;
	}
	.compact-choices {
		display: none;
	}
	@media (max-width: 800px) {
		.examples,
		.reference {
			grid-template-columns: minmax(0, 1fr);
		}
		.examples {
			gap: 0.7rem;
		}
		.choices {
			display: none;
		}
		.compact-choices {
			display: flex;
			gap: 0.25rem;
		}
		.compact-choices button,
		.compact-choices select {
			color: var(--ink);
			background: var(--bg);
			border: 1px solid var(--line-strong);
			border-radius: var(--radius-sm);
			min-height: 44px;
		}
		.compact-choices select {
			flex: 1;
			min-width: 0;
			padding-inline: 0.45rem;
			font-size: var(--text-sm);
		}
		.compact-choices button {
			width: 44px;
		}
		.compact-choices button:hover {
			border-color: var(--accent);
			color: var(--accent);
		}
		.sheet-view {
			padding: 0.75rem 0.2rem;
		}
		.sheet-view :global(svg) {
			height: clamp(11rem, 49vw, 19rem);
		}
		.example-actions {
			padding: 0.4rem 0.6rem;
		}
	}
	@media (max-width: 960px) {
		.plotter-hero,
		.instrument-strip {
			grid-template-columns: minmax(0, 1fr);
		}
		.margin-col {
			display: contents;
		}
		.plotter-hero > h2 {
			order: -2;
		}
		.bed-col {
			order: -1;
		}
		.source-list {
			--editor-max: 180px;
		}
	}
	@media (max-width: 540px) {
		.lede {
			font-size: 1.05rem;
		}
		.bed-col :global(.plotter-bed:not(.exploded)) {
			padding-block-end: 2.5rem;
		}
		.instrument-bar {
			padding-inline: var(--space-2);
		}

		.views button,
		.motion-controls button {
			font-size: var(--text-xs);
		}
		.motion-controls {
			justify-content: space-between;
			padding-inline: 0.35rem;
			gap: 0.1rem;
		}

		.motion-controls svg {
			display: none;
		}
		.tb-actions .btn {
			padding-inline: 0.45rem;
			font-size: var(--text-sm);
		}
		.tb-actions .btn-solid {
			padding-inline: 0.9rem;
		}
		.tb-actions {
			gap: 0.15rem 0.5rem;
		}
		.tb-actions .btn:not(.btn-solid) {
			padding-inline: 0;
		}
		.bed-caption {
			padding-inline: 0.65rem;
		}
		.views {
			inline-size: 100%;
			justify-content: space-between;
			gap: var(--space-1);
		}
		.views button {
			padding-block: 0.6rem;
		}

		.motion-controls button {
			padding: 0.5rem 0.35rem;
		}
	}
	@media (max-width: 375px) {
		/* Keep the drawing and tabs usable with a classic scrollbar gutter. */
		.bed-col {
			margin-inline: calc(-1 * var(--space-2));
		}
	}
</style>
