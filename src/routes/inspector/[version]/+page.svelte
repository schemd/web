<script lang="ts">
	import Copy from '#lib/components/Copy.svelte';
	import { INTL_LOCALE, useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	/**
	 * Eight stages of one compilation, scrubbable.
	 *
	 * Every panel renders data the server produced from a single `compileSchematic`
	 * call, so no stage can disagree with another about what happened. The stages a
	 * document reaches depend on how far it got: a rejected document still has a
	 * token stream and a diagnostic, which is exactly when this page is most useful.
	 */

	import Seo from '#lib/components/Seo.svelte';
	import CodeEditor, { type CodeEditorApi } from '#lib/components/CodeEditor.svelte';
	import DiagramTour from '#lib/components/DiagramTour.svelte';
	import { encodeWorkspaceState } from '#lib/state-uri.ts';
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const STAGES = [
		{ id: 'lex', label: 'Tokens' },
		{ id: 'parse', label: 'Declarations' },
		{ id: 'place', label: 'Placement' },
		{ id: 'route', label: 'Routing' },
		{ id: 'verify', label: 'Rules' },
		{ id: 'emit', label: 'SVG' },
		{ id: 'describe', label: 'Description' },
		{ id: 'format', label: 'Format' }
	] as const;

	let stage = $state<(typeof STAGES)[number]['id']>('lex');
	let draft = $derived(untrack(() => data.source));
	let selectedLine = $state<number | undefined>();
	let editor: CodeEditorApi | undefined;
	function pick(line: number) {
		if (!dirty) editor?.focusLine(line - 1);
	}

	/* The draft follows whatever document the server compiled, so a shared link
	   never shows one source and reports on another. Reading `data.source` inside
	   the effect is what subscribes it to later navigations. */
	$effect(() => {
		draft = data.source;
	});

	const dirty = $derived(draft !== data.source);

	function applySource(next: string) {
		draft = next;
		void goto(href(`/inspector/${data.version}?code=${encodeWorkspaceState(next)}`), {
			reset: false
		});
	}

	function run() {
		applySource(draft);
	}

	/** The element the guided tour lights nets inside. */
	let tourHost = $state<HTMLElement | undefined>();

	/** Peak occupancy, for scaling the heatmap. */
	const peakLoad = $derived(
		data.ok ? Math.max(1, ...data.routing.congestion.map((cell) => cell.load)) : 1
	);
</script>

<Seo
	title={t('Circuit diagram compiler inspector · schemd')}
	canonicalPath={'/inspector/' + data.latest}
	stateKeys={['code']}
	description={t(
		'Follow a schemd compilation one stage at a time: tokens, AST, resolved placement, routing and congestion, design rules, emitted bytes and derived prose.'
	)}
/>

<header class="phead">
	<h1>{t('Inspector')}</h1>
	<p class="lead">
		{t('What @schemd/core {0} does with a circuit, one stage at a time.', [data.engineVersion])}
	</p>
</header>
<div class="workbench">
	<section class="pane editor" aria-label={t('Document')}>
		<div class="pane-bar">
			<h2>{t('Source')}</h2>
			<button type="button" class="btn primary" onclick={run} disabled={!dirty}>
				{dirty ? t('Run') : t('Compiled')}
			</button>
		</div>
		<CodeEditor
			bind:value={draft}
			onready={(api) => (editor = api)}
			oncaretline={(line) => (selectedLine = dirty ? undefined : line + 1)}
			mappedLine={selectedLine ? selectedLine - 1 : undefined}
			oncompile={run}
			errorLine={data.ok ? undefined : data.failure.line}
		/>
		{#if !data.ok}
			{#if data.structuredDiagnostics.length > 0}
				<ul class="diag-list" role="alert">
					{#each data.structuredDiagnostics as entry, index (index)}
						<li>
							<div class="diag-meta">
								{#if entry.line !== undefined}
									<b class="mono num">
										{entry.line}{#if entry.column !== undefined}:{entry.column}{/if}
									</b>
								{/if}
								<span class="relation">{entry.code}</span>
								<span class="relation subcode">{entry.subcode}</span>
							</div>
							<p>{entry.message}</p>
							{#if entry.hint}<p class="diag-hint">{entry.hint}</p>{/if}
							{#if entry.fields.length > 0}
								<p class="diag-hint mono">
									{entry.fields.map((field) => `${field.key}=${field.value}`).join(' ')}
								</p>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p class="diagnostic" role="alert">
					{#if data.failure.line !== undefined}<b>{t('Line')} {t(data.failure.line)}:</b>{/if}
					{t(data.failure.message)}
				</p>
			{/if}
		{/if}
	</section>
	<!-- The tour lights nets in here, and routing lays its load over it. -->
	<div class="paper" class:stale={dirty} bind:this={tourHost}>
		{#if data.ok}
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
			{@html data.svg}
			{#if stage === 'route'}
				<svg
					class="heatmap"
					viewBox="0 0 {data.bounds.width} {data.bounds.height}"
					role="img"
					aria-label={t('Routing congestion heatmap')}
				>
					{#each data.routing.congestion as cell, index (index)}
						<rect
							x={cell.x}
							y={cell.y}
							width={data.congestionCell}
							height={data.congestionCell}
							class="heat-cell"
							opacity={0.1 + 0.5 * (cell.load / peakLoad)}
						>
							<title>{t('{0} wires', [cell.load])}</title>
						</rect>
					{/each}
				</svg>
			{/if}
		{:else}
			<p>{t('The drawing appears once the source compiles.')}</p>
		{/if}
	</div>
</div>

<div class="seg stages" role="group" aria-label={t('Compilation stages')}>
	{#each STAGES as entry (entry.id)}
		<button type="button" aria-pressed={stage === entry.id} onclick={() => (stage = entry.id)}>
			{t(entry.label)}
		</button>
	{/each}
</div>

<section
	class="stage-body"
	aria-live="polite"
	aria-label={t(STAGES.find((entry) => entry.id === stage)!.label)}
>
	{#if dirty}<p class="stale-note">{t('Run the source to refresh these results.')}</p>{/if}
	{#if stage === 'lex'}
		<p class="note">
			{t('Each line is split into words and marks. Colours show what each one was taken for.')}
		</p>
		<ol class="lex">
			{#each data.lex as line, index (index)}
				<li class:is-selected={selectedLine === index + 1}>
					<button type="button" disabled={dirty} onclick={() => pick(index + 1)}>
						<span class="gutter">{t(index + 1)}</span>
						<span class="tokens">
							{#each line.tokens as token, tokenIndex (tokenIndex)}
								<span
									class="tok {token.cls ? `tok-${token.cls}` : ''}"
									title={t(token.cls ?? 'text')}
								>
									{token.text}
								</span>
							{/each}
						</span>
						<span class="line-kind">{t(line.kind)}</span>
					</button>
				</li>
			{/each}
		</ol>
	{:else if !data.ok}
		<p class="unreached">
			{t('This stage runs once the source compiles.')}
		</p>
	{:else if stage === 'parse'}
		<p class="note">
			{t('{0} parts and {1} wires, each tied to the line that wrote it.', [
				data.metrics.components,
				data.metrics.connections
			])}
		</p>
		<ul class="ast">
			{#each data.ast as node (node.line)}
				<li class:is-selected={selectedLine === node.line}>
					<button type="button" disabled={dirty} onclick={() => pick(node.line)}>
						<span class="gutter">{t(node.line)}</span>
						<span class="ast-id">{t(node.id)}</span>
						<span class="ast-kind">{t(node.summary)}</span>
					</button>
					<dl class="fields">
						{#each node.fields as field (field.name)}
							<div>
								<dt>{t(field.name)}</dt>
								<dd>{t(field.value)}</dd>
							</div>
						{/each}
					</dl>
				</li>
			{/each}
		</ul>
	{:else if stage === 'place'}
		{#if data.placements.length === 0}
			<p class="unreached">
				{t('Every part states its own position, so nothing had to be calculated.')}
			</p>
		{:else}
			<table class="grid">
				<thead>
					<tr>
						<th>{t('Line')}</th><th>{t('Component')}</th><th>{t('Relations')}</th><th>
							{t('Resolved')}
						</th>
					</tr>
				</thead>
				<tbody>
					{#each data.placements as placement (placement.id)}
						<tr class:is-selected={selectedLine === placement.line}>
							<td class="num">
								<button class="jump" disabled={dirty} onclick={() => pick(placement.line)}>
									{placement.line}
								</button>
							</td>
							<td class="mono">{t(placement.id)}</td>
							<td>
								{#each placement.relations as relation, index (index)}
									<span class="relation">
										{t(relation.kind)}
										{t(relation.ref)}{relation.port
											? t(`.${relation.port}`)
											: t('')}{relation.gap !== undefined ? t(' by {0}', [relation.gap]) : t('')}
									</span>
								{/each}
							</td>
							<td class="mono num">({t(placement.resolved.x)}, {t(placement.resolved.y)})</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
	{:else if stage === 'route'}
		<p class="note">
			{t(
				'{0} wires over {1} cells. {2} rerouted in {3} attempts. Darker cells in the drawing carry more wires.',
				[
					data.metrics.connections,
					data.routing.congestion.length,
					data.routing.rippedUp.length,
					data.routing.attempts
				]
			)}
			{#if data.routing.attempts === 0}
				{t('Every wire found a path on the first try.')}
			{/if}
		</p>
		<h3>{t('Path of each wire')}</h3>
		<ul class="traces">
			<!-- Keyed by position, not by endpoint: one terminal can drive several
						     traces, so `data-wire-source` is not unique. -->
			{#each data.traces as trace, index (index)}
				<li><span class="mono">{t(trace.endpoint)}</span><code>{trace.d}</code></li>
			{/each}
		</ul>
	{:else if stage === 'verify'}
		<p class="note">
			{t('Nets: {0}. Parts: {1}. Findings: {2}. Labels touching something: {3}.', [
				data.netlist.nets.length,
				data.netlist.nodes,
				data.diagnostics.length,
				data.labelOverlaps.length
			])}
		</p>
		<h3>{t('Labels that touch something')}</h3>
		{#if data.labelOverlaps.length === 0}
			<p class="note">{t('No label touches anything.')}</p>
		{:else}
			<table class="grid">
				<thead>
					<tr>
						<th>{t('Line')}</th>
						<th>{t('Kind')}</th>
						<th>{t('Subject')}</th>
						<th>{t('Target')}</th>
						<th>{t('Repair')}</th>
					</tr>
				</thead>
				<tbody>
					{#each data.labelOverlaps as overlap, index (index)}
						<tr class:is-selected={selectedLine === overlap.line}>
							<td class="num">{overlap.line}</td>
							<td class="mono">{overlap.kind}</td>
							<td class="mono">{overlap.subjectOwner} ({overlap.subjectRole})</td>
							<td class="mono">{overlap.targetOwner} ({overlap.targetRole})</td>
							<td>
								{#if overlap.patchedSource && overlap.suggestedLabelPos}
									<button
										type="button"
										class="btn"
										onclick={() => applySource(overlap.patchedSource!)}
									>
										label-pos={overlap.suggestedLabelPos}
									</button>
								{:else if overlap.suggestedLabelPos}
									<span class="mono">label-pos={overlap.suggestedLabelPos}</span>
								{:else}
									—
								{/if}
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		{/if}
		<h3>{t('Design rules')}</h3>
		<ul class="rules">
			{#each data.rules as rule (rule.code)}
				<li class:is-fired={rule.fired > 0}>
					<span class="rule-state">{rule.fired || t('none')}</span>
					<span class="mono">{t(rule.code)}</span>
					<span class="rule-summary">{t(rule.summary)}</span>
				</li>
			{/each}
		</ul>
		{#if data.diagnostics.length > 0}
			<h3>{t('Findings')}</h3>
			<ul class="findings">
				{#each data.diagnostics as finding, index (index)}
					<li>
						<b>{t(finding.severity)}</b> <span class="mono">{t(finding.code)}</span>
						{t(finding.message)}
					</li>
				{/each}
			</ul>
		{/if}
		<h3>{t('Nets')}</h3>
		<ul class="nets">
			{#each data.netlist.nets as net (net.id)}
				<li>
					<span class="mono">{t(net.name ?? net.id)}</span>
					<span class="net-terminals">{t(net.terminals.join(', '))}</span>
				</li>
			{/each}
		</ul>
	{:else if stage === 'emit'}
		<p class="note">
			{t('{0} bytes of SVG from {1} characters of source: {2} parts and {3} wires.', [
				data.metrics.svgBytes.toLocaleString(INTL_LOCALE[locale()]),
				data.metrics.sourceCharacters.toLocaleString(INTL_LOCALE[locale()]),
				data.metrics.components,
				data.metrics.connections
			])}
		</p>
		<details>
			<summary>{t('Show the SVG')}</summary>
			<CodeEditor compact fit readonly language="html" value={data.svg} ariaLabel="SVG" />
		</details>
		<h3>{t('Which line drew what')}</h3>
		<table class="grid">
			<thead><tr><th>{t('Line')}</th><th>{t('Drawn')}</th></tr></thead>
			<tbody>
				{#each data.sourceMap.nodes as node (node.id)}
					<tr class:is-selected={selectedLine === node.line}>
						<td class="num">
							<button class="jump" disabled={dirty} onclick={() => pick(node.line)}>
								{node.line}
							</button>
						</td><td class="mono">{t(node.id)}</td>
					</tr>
				{/each}
				{#each data.sourceMap.wires as wire, index (index)}
					<tr class:is-selected={selectedLine === wire.line}>
						<td class="num">
							<button class="jump" disabled={dirty} onclick={() => pick(wire.line)}>
								{wire.line}
							</button>
						</td>
						<td class="mono">{t('{0} to {1}', [wire.source, wire.target])}</td>
					</tr>
				{/each}
				{#each data.sourceMap.annotations ?? [] as mark (mark.index)}
					<tr class:is-selected={selectedLine === mark.line}>
						<td class="num">
							<button class="jump" disabled={dirty} onclick={() => pick(mark.line)}>
								{mark.line}
							</button>
						</td>
						<td class="mono">{mark.quantity} {t('{0} to {1}', [mark.from, mark.to])}</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{:else if stage === 'describe'}
		<p class="headline">{t(data.description.headline)}</p>
		<p class="note">
			{t('Written from the connections. Play it and each net lights up in the drawing.')}
		</p>
		<DiagramTour tour={data.tour} host={tourHost} />
	{:else if stage === 'format'}
		{@const { canonical, materializedAll, materializedDraft } = data.formatted}
		{#snippet formatted(label: string, value: string)}
			<div class="fmt-block">
				<div class="fmt-head">
					<h3>{label}</h3>
					<div class="fmt-actions">
						<Copy text={value} />
						<button
							type="button"
							class="btn"
							disabled={dirty || value === data.source}
							onclick={() => applySource(value)}
						>
							{t('Load in editor')}
						</button>
					</div>
				</div>
				<CodeEditor compact fit readonly {value} ariaLabel={label} />
			</div>
		{/snippet}
		{@render formatted(t('Canonical'), canonical)}
		{#if data.placements.length > 0}
			{#if materializedAll !== canonical}
				{@render formatted(t('All positions written out'), materializedAll)}
			{/if}
			{#if ![data.source, materializedAll, canonical].includes(materializedDraft)}
				{@render formatted(t('Draft positions written out'), materializedDraft)}
			{/if}
		{/if}
	{/if}
</section>

<style>
	.workbench {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 8px;
		block-size: clamp(300px, 46dvh, 520px);
	}
	.paper {
		position: relative;
		display: grid;
		place-items: center;
		min-inline-size: 0;
		padding: 14px;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow: hidden;

		&.stale > :global(*) {
			opacity: 0.45;
		}
		& > :global(*) {
			grid-area: 1 / 1;
		}
		& > :global(figure) {
			display: contents;
		}
		& :global(figcaption),
		& :global(.schematic-grid) {
			display: none;
		}
		& :global(svg) {
			grid-area: 1 / 1;
			inline-size: 100%;
			block-size: calc(clamp(300px, 46dvh, 520px) - 28px);
			min-block-size: 0;
		}
	}
	.heatmap {
		pointer-events: none;
	}
	.heat-cell {
		fill: var(--ink);
	}
	.stages {
		margin-block: 20px 0;
	}
	.stage-body {
		margin-block-start: 16px;
		min-block-size: 40dvh;
	}
	.stale-note {
		font-weight: 600;
	}
	.note {
		max-inline-size: 78ch;
		margin: 0 0 14px;
		font-size: var(--text-base);
		color: var(--ink-mute);
	}
	h3 {
		margin: 28px 0 8px;
	}
	summary {
		padding-block: 6px;
		font-weight: 600;
		cursor: pointer;
	}
	.diagnostic,
	.diag-list {
		margin: 0;
		padding: 10px 14px;
		list-style: none;

		& li + li {
			margin-block-start: 12px;
		}
		& p {
			margin: 2px 0 0;
		}
		& > li > p:first-of-type {
			color: var(--danger);
		}
	}
	p.diagnostic {
		color: var(--danger);
	}
	.diag-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
	}
	.diag-hint {
		color: var(--ink-mute);
	}
	/* The lists themselves are plain stacks. They used to share the flex rule
	   meant for their buttons, which laid every line out as a narrow column,
	   one character wide, side by side. */
	.lex,
	.ast,
	.traces,
	.rules,
	.nets,
	.findings {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.lex li button,
	.ast li button {
		display: flex;
		gap: 14px;
		inline-size: 100%;
		padding: 3px 8px;
		border-radius: var(--radius-sm);
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--ink);
		text-align: start;

		&:hover:not(:disabled) {
			background: var(--wash);
		}
	}
	.lex li.is-selected button,
	.ast li.is-selected button,
	tr.is-selected {
		background: var(--wash);
	}
	.gutter {
		min-inline-size: 2.5ch;
		color: var(--ink-mute);
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.tokens {
		white-space: pre-wrap;
		word-break: break-word;
	}
	.tok-kind,
	.tok-keyword {
		color: var(--tok-kind);
		font-weight: 700;
	}
	.tok-id {
		color: var(--tok-id);
	}
	.tok-label,
	.tok-string {
		color: var(--tok-string);
	}
	.tok-number {
		color: var(--tok-number);
	}
	.tok-comment {
		color: var(--ink-mute);
		font-style: italic;
	}
	.line-kind {
		margin-inline-start: auto;
		font-family: var(--font-sans);
		color: var(--ink-mute);
	}
	.ast li {
		padding-block-end: 8px;
	}
	.ast-id {
		color: var(--tok-id);
	}
	.ast-kind {
		color: var(--ink-mute);
	}
	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 18px;
		margin: 0 0 0 calc(2.5ch + 26px);
		font-size: var(--text-sm);

		& div {
			display: flex;
			gap: 6px;
		}
		& dt {
			color: var(--ink-mute);
		}
		& dd {
			margin: 0;
			overflow-wrap: anywhere;
		}
	}
	.grid {
		display: block;
		max-inline-size: 100%;
		overflow-x: auto;
		border-collapse: collapse;

		& th {
			padding: 4px 28px 4px 0;
			font-weight: 600;
			text-align: start;
		}
		& td {
			padding: 4px 28px 4px 0;
		}
	}
	.jump {
		min-inline-size: 28px;
		font: inherit;
		color: var(--accent);
		text-decoration: underline;
	}
	.mono {
		font-family: var(--font-mono);
		font-size: var(--text-sm);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.relation {
		margin-inline-end: 12px;
	}
	.traces li {
		display: grid;
		grid-template-columns: minmax(0, 14ch) minmax(0, 1fr);
		gap: 18px;

		& code {
			font-size: var(--text-sm);
			color: var(--ink-mute);
			word-break: break-all;
		}
	}
	.rules li,
	.nets li,
	.findings li {
		display: flex;
		flex-wrap: wrap;
		gap: 0 16px;
		align-items: baseline;
		padding-block: 3px;
	}
	.rule-state {
		min-inline-size: 5ch;
		color: var(--ink-mute);
	}
	li.is-fired .rule-state {
		font-weight: 600;
		color: var(--danger);
	}
	.rule-summary,
	.net-terminals {
		color: var(--ink-mute);
	}
	.fmt-block + .fmt-block {
		margin-block-start: 24px;
	}
	.fmt-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-block-end: 6px;

		& h3 {
			margin: 0;
		}
	}
	.fmt-actions {
		display: flex;
		gap: 8px;
	}
	.headline {
		margin: 0 0 6px;
		font-size: var(--text-lg);
		font-weight: 600;
	}
	@media (max-width: 960px) {
		.workbench {
			grid-template-columns: minmax(0, 1fr);
			block-size: auto;
		}
		.editor {
			block-size: 38dvh;
		}
		.paper :global(svg) {
			block-size: auto;
		}
		.traces li {
			grid-template-columns: minmax(0, 1fr);
			gap: 0;
		}
	}
</style>
