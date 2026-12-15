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
		{ id: 'lex', label: 'Lex', blurb: 'Every line as the tokenizer sees it.' },
		{ id: 'parse', label: 'Parse', blurb: 'The validated AST, in source order.' },
		{ id: 'place', label: 'Place', blurb: 'Relations lowered to coordinates.' },
		{ id: 'route', label: 'Route', blurb: 'Traces, retries, and canvas pressure.' },
		{ id: 'verify', label: 'Verify', blurb: 'Design rules and label-overlap geometry.' },
		{ id: 'emit', label: 'Emit', blurb: 'The markup, and what it costs.' },
		{ id: 'describe', label: 'Describe', blurb: 'Prose derived from the same model.' },
		{ id: 'format', label: 'Format', blurb: 'Canonical DSL and materialized coordinates.' }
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
	title={t('Compiler inspector')}
	description={t(
		'Scrub through a schemd compilation stage by stage — tokens, AST, resolved placement, routing and congestion, design rules, emitted bytes, and derived prose.'
	)}
/>

<div class="desk">
	<header class="desk-title">
		<h1>{t('Compiler inspector')}</h1>
		<span class="desk-count">@schemd/core {data.engineVersion}</span>
	</header>
	<nav class="stage-rail" aria-label={t('Compilation stages')}>
		{#each STAGES as entry, index (entry.id)}
			<button
				type="button"
				class="stage-tab"
				aria-pressed={stage === entry.id}
				onclick={() => (stage = entry.id)}
			>
				<span class="stage-index">{t(index + 1)}</span>
				<span class="stage-label">{t(entry.label)}</span>
			</button>
		{/each}
	</nav>
	<div class="workbench">
		<section class="editor" aria-label={t('Document')}>
			<div class="panel-head">
				<h2>{t('Document')}</h2>
				<button type="button" class="run" onclick={run} disabled={!dirty}>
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

		<section class="stages" aria-label={t('Compilation stages')}>
			<div class="stage-body">
				{#if dirty}<p class="stale">{t('Run to refresh the results.')}</p>{/if}
				<p class="stage-blurb">{t(STAGES.find((entry) => entry.id === stage)!.blurb)}</p>

				{#if stage === 'lex'}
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
						{t(
							'This stage was never reached — the document did not get past validation. The token stream and the diagnostic are what there is to look at.'
						)}
					</p>
				{:else if stage === 'parse'}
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
							{t('Every declaration in this document states')} <code>at (x, y)</code>{t(
								', so the placement pass had nothing to lower. Write a relation —'
							)} <code>right-of R1 by 150</code>
							{t('— and it will show its work here.')}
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
														: t('')}{relation.gap !== undefined
														? t(' by {0}', [relation.gap])
														: t('')}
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
					<dl class="tiles">
						<div>
							<dt>{t('Retries')}</dt>
							<dd>{t(data.routing.attempts)}</dd>
						</div>
						<div>
							<dt>{t('Traces torn up')}</dt>
							<dd>{t(data.routing.rippedUp.length)}</dd>
						</div>
						<div>
							<dt>{t('Occupied cells')}</dt>
							<dd>{t(data.routing.congestion.length)}</dd>
						</div>
						<div>
							<dt>{t('Peak load')}</dt>
							<dd>{t(peakLoad)}</dd>
						</div>
					</dl>
					<p class="note">
						{#if data.routing.attempts === 0}
							{t(
								'Routed on the first pass — the greedy source-order route placed every trace, so rip-up was never entered.'
							)}
						{:else}
							{t(
								'The first pass could not place every trace. Each retry tore up what had been laid, promoted the failed trace to the front, and reordered the rest shortest-span-first.'
							)}
						{/if}
					</p>

					<h3>{t('Congestion')}</h3>
					<p class="note">
						{t('Occupancy per')}
						{t(data.congestionCell)}{t(
							'-unit routing cell, read out of the hash the router already filled. Darker is tighter.'
						)}
					</p>
					<svg
						class="heatmap"
						viewBox="0 0 {data.bounds.width} {data.bounds.height}"
						role="img"
						aria-label={t('Routing congestion heatmap')}
					>
						<rect width={data.bounds.width} height={data.bounds.height} class="heat-bg" />
						{#each data.routing.congestion as cell, index (index)}
							<rect
								x={cell.x}
								y={cell.y}
								width={data.congestionCell}
								height={data.congestionCell}
								class="heat-cell"
								opacity={0.15 + 0.85 * (cell.load / peakLoad)}
							>
								<title>{t(cell.load)} {t('spans')}</title>
							</rect>
						{/each}
					</svg>

					<h3>{t('Traces')}</h3>
					<ul class="traces">
						<!-- Keyed by position, not by endpoint: one terminal can drive several
						     traces, so `data-wire-source` is not unique. -->
						{#each data.traces as trace, index (index)}
							<li><span class="mono">{t(trace.endpoint)}</span><code>{trace.d}</code></li>
						{/each}
					</ul>
				{:else if stage === 'verify'}
					<dl class="tiles">
						<div>
							<dt>{t('Nodes')}</dt>
							<dd>{t(data.netlist.nodes)}</dd>
						</div>
						<div>
							<dt>{t('Nets')}</dt>
							<dd>{t(data.netlist.nets.length)}</dd>
						</div>
						<div>
							<dt>{t('Edges')}</dt>
							<dd>{t(data.netlist.edges)}</dd>
						</div>
						<div>
							<dt>{t('Findings')}</dt>
							<dd>{t(data.diagnostics.length)}</dd>
						</div>
						<div>
							<dt>{t('Label overlaps')}</dt>
							<dd>{t(data.labelOverlaps.length)}</dd>
						</div>
					</dl>
					<h3>{t('Label overlaps')}</h3>
					{#if data.labelOverlaps.length === 0}
						<p class="note">{t('No label overlaps detected.')}</p>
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
													class="mini-btn"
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
								<span class="rule-state">{rule.fired > 0 ? t('fired') : t('clean')}</span>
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
					<dl class="tiles">
						<div>
							<dt>{t('SVG bytes')}</dt>
							<dd>{data.metrics.svgBytes.toLocaleString(INTL_LOCALE[locale()])}</dd>
						</div>
						<div>
							<dt>{t('Components')}</dt>
							<dd>{t(data.metrics.components)}</dd>
						</div>
						<div>
							<dt>{t('Connections')}</dt>
							<dd>{t(data.metrics.connections)}</dd>
						</div>
						<div>
							<dt>{t('Source chars')}</dt>
							<dd>
								{data.metrics.sourceCharacters.toLocaleString(INTL_LOCALE[locale()])}
							</dd>
						</div>
					</dl>
					<div class="preview sheet-grid trace-on">{@html data.svg}</div>
					<h3>{t('Source map')}</h3>
					<table class="grid">
						<thead><tr><th>{t('Line')}</th><th>{t('Vector')}</th></tr></thead>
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
									<td class="mono">{t(wire.source)} → {t(wire.target)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{:else if stage === 'describe'}
					<p class="headline">{t(data.description.headline)}</p>
					<p class="note">
						{t(
							'Derived from the netlist, not written by hand — the same connectivity the design rules read. Play the tour and each net lights up in the diagram as it is described.'
						)}
					</p>
					<!-- The tour lights nets inside this element, which is why the preview
					     is rendered here rather than only in the Emit stage. -->
					<div class="tour-stage" bind:this={tourHost}>
						{@html data.svg}
					</div>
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
										class="mini-btn"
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
					{@render formatted(t('Canonical DSL'), canonical)}
					{#if data.placements.length > 0}
						{#if materializedAll !== canonical}
							{@render formatted(t('Materialized coordinates'), materializedAll)}
						{/if}
						{#if ![data.source, materializedAll, canonical].includes(materializedDraft)}
							{@render formatted(t('Drafted only'), materializedDraft)}
						{/if}
					{/if}
				{/if}
			</div>
		</section>
	</div>
</div>

<style>
	.jump {
		color: var(--accent);
		font: inherit;
		text-decoration: underline;
		min-width: 28px;
	}
	.stale {
		background: var(--wash);
		padding: 12px;
		font-size: 0.88rem;
	}
	.editor {
		display: grid;
		grid-template-rows: auto minmax(300px, 58dvh) auto;
		grid-template-columns: minmax(0, 1fr);
	}
	.workbench {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		gap: var(--space-5);
		align-items: start;
	}
	.editor,
	.stages {
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-lg);
		background: var(--bg-raised);
		overflow: hidden;
	}
	.panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--line);
		background: var(--bg-panel);
	}
	.panel-head h2 {
		margin: 0;
		font-size: 0.84rem;
		font-family: var(--font-sans);
		color: var(--ink-faint);
		font-weight: 500;
	}
	.run {
		font-family: var(--font-sans);
		font-size: 0.84rem;
		min-block-size: 36px;
		padding: 0 var(--space-4);
		border-radius: var(--radius-md);
		border: 1px solid var(--ink);
		background: var(--ink);
		color: var(--bg);
		cursor: pointer;
	}
	.run:disabled {
		background: transparent;
		border-color: var(--line-strong);
		color: var(--ink-faint);
		cursor: default;
	}
	.diagnostic,
	.diag-list {
		margin: 0;
		padding: var(--space-3) var(--space-4);
		border-top: 1px solid var(--line);
		background: color-mix(in oklab, var(--danger) 12%, var(--bg-raised));
		color: var(--ink);
		font-size: var(--text-sm);
		list-style: none;
	}
	.diag-list li + li {
		margin-top: var(--space-3);
		padding-top: var(--space-3);
		border-top: 1px solid var(--line);
	}
	.diag-list p {
		margin: var(--space-1) 0 0;
	}
	.diag-meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		align-items: center;
	}
	.subcode {
		border-color: var(--danger);
		color: var(--ink);
	}
	.diag-hint {
		font-size: var(--text-2xs);
		color: var(--ink-mute);
	}
	.fmt-block + .fmt-block {
		margin-top: var(--space-5);
	}
	.fmt-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
	}
	.fmt-head h3 {
		margin: 0 0 var(--space-2);
	}
	.fmt-actions {
		display: flex;
		gap: var(--space-2);
	}
	.mini-btn {
		font-family: var(--font-mono);
		font-size: var(--text-2xs);
		padding: 0.2rem 0.55rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);
		cursor: pointer;
	}
	.mini-btn:hover {
		border-color: var(--accent);
	}

	.stage-rail {
		display: grid;
		grid-template-columns: repeat(8, 1fr);
		padding: 5px;
		border-radius: 10px;
		background: var(--wash);
		border: 1px solid var(--line);
		gap: 4px;
	}
	.stage-tab {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 7px;
		border-radius: 6px;
		min-height: 42px;
		font-size: 0.86rem;
		font-weight: 600;
	}
	.stage-tab[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.stage-tab:hover {
		box-shadow: inset 0 0 0 1px var(--accent);
	}
	.stage-index {
		font: 0.76rem var(--font-mono);
	}
	@media (max-width: 970px) {
		.stage-rail {
			grid-template-columns: repeat(4, 1fr);
		}
		.editor {
			grid-template-rows: auto 32dvh auto;
		}
	}
	@media (max-width: 580px) {
		.stage-index {
			display: none;
		}
		.stage-tab {
			font-size: 0.73rem;
			overflow-wrap: anywhere;
			min-width: 0;
		}
	}
	.stage-body {
		padding: var(--space-5);
		max-height: calc(58dvh + 62px);
		overflow: auto;
	}
	.stage-blurb {
		margin: 0 0 var(--space-5);
		color: var(--ink-faint);
		font-size: var(--text-sm);
	}
	h3 {
		font-family: var(--font-sans);
		font-size: 0.84rem;
		color: var(--ink-faint);
		margin: var(--space-6) 0 var(--space-3);
		font-weight: 500;
	}
	.unreached,
	.note {
		color: var(--ink-mute);
		font-size: var(--text-sm);
		margin: 0 0 var(--space-4);
		max-width: 72ch;
	}
	.unreached code {
		font-family: var(--font-mono);
		color: var(--ink);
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
		gap: var(--space-3);
		width: 100%;
		text-align: left;
		background: none;
		border: 0;
		padding: var(--space-1) var(--space-2);
		cursor: pointer;
		font-family: var(--font-mono);
		font-size: var(--text-sm);
		color: var(--ink);
		border-radius: var(--radius-sm);
	}
	.lex li.is-selected button,
	.ast li.is-selected button,
	tr.is-selected {
		background: var(--wash);
	}
	.gutter {
		color: var(--ink-faint);
		min-width: 2.5ch;
		text-align: right;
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
		color: var(--ink-faint);
		font-style: italic;
	}
	.line-kind {
		margin-left: auto;
		color: var(--ink-faint);
		font-size: var(--text-2xs);
	}
	.ast li {
		border-bottom: 1px solid var(--line);
		padding-bottom: var(--space-2);
		margin-bottom: var(--space-2);
	}
	.ast-id {
		color: var(--tok-id);
	}
	.ast-kind {
		color: var(--ink-faint);
	}
	.fields {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin: var(--space-1) 0 0 3.5ch;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
	}
	.fields div {
		display: flex;
		gap: var(--space-1);
	}
	.fields dt {
		color: var(--ink-faint);
	}
	.fields dt::after {
		content: '=';
	}
	.fields dd {
		margin: 0;
		color: var(--ink-mute);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
		gap: 1px;
		background: var(--line);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		overflow: hidden;
		margin: 0 0 var(--space-5);
	}
	.tiles div {
		background: var(--bg-panel);
		padding: var(--space-3) var(--space-4);
	}
	.tiles dt {
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--ink-faint);
		margin-bottom: var(--space-1);
	}
	.tiles dd {
		margin: 0;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-lg);
		font-variant-numeric: tabular-nums;
	}
	.grid {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--text-sm);
	}
	.grid th {
		text-align: left;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--ink-faint);
		font-weight: 500;
		padding: var(--space-2);
		border-bottom: 1px solid var(--line-strong);
	}
	.grid td {
		padding: var(--space-2);
		border-bottom: 1px solid var(--line);
	}
	.mono {
		font-family: var(--font-mono);
	}
	.num {
		font-variant-numeric: tabular-nums;
	}
	.relation {
		display: inline-block;
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		padding: 0.05rem 0.35rem;
		margin: 0 var(--space-1) var(--space-1) 0;
		color: var(--ink-mute);
	}
	.heatmap {
		width: 100%;
		height: auto;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--bg-inset);
	}
	.heat-bg {
		fill: var(--bg-inset);
	}
	.heat-cell {
		fill: var(--ink);
	}
	.traces li {
		display: flex;
		gap: var(--space-3);
		padding: var(--space-1) 0;
		border-bottom: 1px solid var(--line);
		font-size: var(--text-2xs);
	}
	.traces code {
		font-family: var(--font-mono);
		color: var(--ink-mute);
		word-break: break-all;
	}
	.rules li,
	.nets li,
	.findings li {
		display: flex;
		gap: var(--space-3);
		align-items: baseline;
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--line);
		font-size: var(--text-sm);
	}
	.rule-state {
		font-family: var(--font-sans);
		font-variant-numeric: tabular-nums;
		font-size: var(--text-2xs);
		color: var(--ok);
		min-width: 5ch;
	}
	li.is-fired .rule-state {
		color: var(--danger);
	}
	.rule-summary,
	.net-terminals {
		color: var(--ink-mute);
	}
	/* The emitted drawing, on the sheet's ruled paper rather than its own panel. */
	.preview {
		--schematic-surface: transparent;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-md);
		padding: var(--space-4);
		overflow-x: auto;
	}
	.preview :global(.schematic-grid) {
		display: none;
	}
	.preview :global(svg) {
		max-width: 100%;
		height: auto;
	}
	.headline {
		font-size: var(--text-md);
		margin: 0 0 var(--space-4);
	}
	@media (max-width: 960px) {
		.workbench {
			grid-template-columns: minmax(0, 1fr);
		}
		.stage-body {
			max-height: none;
			padding: var(--space-4);
		}
	}
</style>
