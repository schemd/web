<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * Conformance report.
	 *
	 * Every diagram in the documentation, run through `verifyNetlist` at request
	 * time from the same sources the docs render. A rule demonstrated on toy
	 * fixtures proves nothing; this is the corpus a reader can open and check.
	 */

	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import BarSeries, { type BarTone } from '#lib/components/charts/BarSeries.svelte';

	let { data }: PageProps = $props();

	let query = $state('');
	const reports = $derived(
		data.reports.map((group) => ({
			...group,
			items: group.items.filter((item) => item.search.includes(query.trim().toLowerCase()))
		}))
	);
	/*
	 * Severity maps onto the reserved status hues, never onto a categorical slot.
	 * The palette validator puts warning and info inside the 6-8 CVD floor band
	 * for protanopia, which is legal only alongside a second channel — so every
	 * bar also prints its severity as text, and the ordering carries the rest.
	 */
	const TONE: Record<string, BarTone> = {
		error: 'danger',
		warning: 'warn',
		info: 'ok'
	};

	const ruleBars = $derived(
		data.byRule.map((rule) => ({
			label: rule.code,
			value: rule.count,
			note: rule.summary,
			tone: TONE[rule.severity] ?? 'default'
		}))
	);
</script>

<Seo
	title={t('Conformance · schemd')}
	description={t(
		"Every documented schemd diagram checked against the compiler's design rules: shorted rails, width and domain mismatches, contended drivers, and disconnected subcircuits."
	)}
/>

<article class="desk">
	<header class="desk-title">
		<h1>{t('Conformance')}</h1>
		<input
			class="desk-search"
			type="search"
			bind:value={query}
			placeholder={t('Find diagram or rule')}
			aria-label={t('Find diagram or rule')}
		/>
	</header>
	<dl class="stat-band">
		<div>
			<dt>{t('Diagrams')}</dt>
			<dd>{t(data.totals.diagrams)}</dd>
		</div>
		<div>
			<dt>{t('Clean')}</dt>
			<dd class="ok">{t(data.totals.clean)}</dd>
		</div>
		<div>
			<dt>{t('Errors')}</dt>
			<dd class:bad={data.totals.errors > 0}>{t(data.totals.errors)}</dd>
		</div>
		<div>
			<dt>{t('Warnings')}</dt>
			<dd>{t(data.totals.warnings)}</dd>
		</div>
		<div>
			<dt>{t('Notes')}</dt>
			<dd>{t(data.totals.infos)}</dd>
		</div>
		<div>
			<dt>{t('Demonstrations')}</dt>
			<dd>{t(data.totals.demonstrations)}</dd>
		</div>
	</dl>

	{#if data.byRule.length && !query.trim()}
		<section aria-labelledby="rules-heading">
			<h2 id="rules-heading">{t('Which rules fired')}</h2>
			<BarSeries
				items={ruleBars}
				summary={t('How many documented diagrams each design rule fired on, by severity.')}
				unit="diagrams"
			/>
		</section>
	{/if}

	{#each reports as group}
		{#if group.items.length || !query}
			<section>
				<h2>
					{group.expected ? t('Deliberate demonstrations') : t('Flagged diagrams')}
					<span class="desk-count">{group.items.length}</span>
				</h2>
				{#if group.expected}<p class="lede">
						{t('These examples intentionally trigger a rule.')}
					</p>{/if}
				<ul class="flagged">
					{#each group.items as entry (entry.id)}
						<li class={entry.verdict}>
							<h3>{t(entry.title)} <a href={href('/docs/latest/' + entry.doc)}>{entry.doc}</a></h3>
							<ul>
								{#each entry.diagnostics as diagnostic}
									<li>
										<span class="severity">
											{group.expected ? t('expected') : t(diagnostic.severity)}
										</span>
										<code>{diagnostic.code}</code>
										{diagnostic.message}
										{#if diagnostic.line !== undefined}<span class="line">
												{t('Line')}
												{diagnostic.line}
											</span>{/if}
									</li>
								{/each}
							</ul>
							<a href={href(entry.link)}>{t('Open in the playground')} ↗</a>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/each}
	{#if query && reports.every((g) => !g.items.length)}<button
			class="btn"
			onclick={() => (query = '')}
		>
			{t('Reset filters')}
		</button>{/if}
	<section aria-labelledby="service-heading">
		<h2 id="service-heading">{t('Check your own diagrams')}</h2>
		<p class="lede">
			{t(
				'The same rules run as a service, so a project can gate its own build without installing the compiler. Nothing is stored and no source leaves the request.'
			)}
		</p>
		<CodeEditor
			compact
			fit
			readonly
			language="plain"
			value={String.raw`curl -X POST https://schemd.johnowolabiidogun.dev/api/verify \
  -H 'content-type: application/json' \
  -d '{"source": "source:V1 \"AC\" at (100,150) #blue [type=voltage-ac]\n..."}'

{"ok": false, "counts": {"errors": 1, "warnings": 0, "notes": 0},
 "diagnostics": [{"code": "shorted-supply", "severity": "error", "line": 4, ...}]}`}
			ariaLabel="curl"
		/>
		<p class="lede">
			<code>ok</code>
			{t('answers the only question a build asks. The badge below reports this corpus:')}
		</p>
		<p>
			<img
				src="/badge/conformance.svg"
				alt={t('schemd conformance badge')}
				width="228"
				height="20"
			/>
		</p>
	</section>
</article>

<style>
	.flagged {
		display: grid;
		gap: 10px;
		list-style: none;
		padding: 0;
	}
	.lede {
		color: var(--ink-mute);
		max-width: 66ch;
	}
	.severity,
	.flagged a {
		font-size: 0.83rem;
	}
	.flagged code {
		color: var(--accent);
	}
	.flagged > li {
		padding: var(--space-3);
		border: 1px solid var(--line);
		border-inline-start: 3px solid var(--ink-faint);
		border-radius: 8px;
		overflow-wrap: anywhere;
		background: var(--wash);
	}
	.flagged > li.error {
		border-inline-start-color: var(--danger);
	}
	.flagged > li.warning {
		border-inline-start-color: var(--ink);
	}
	.flagged h3 {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: baseline;
		margin: 0 0 var(--space-2);
		font-size: 1rem;
	}
	.flagged h3 a {
		color: var(--ink-mute);
		font: 500 0.7rem/1 var(--font-sans);
		font-variant-numeric: tabular-nums;
	}
	.flagged ul {
		display: grid;
		gap: var(--space-1);
		margin: 0 0 var(--space-2);
		padding: 0;
		list-style: none;
	}
	.flagged ul li {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: baseline;
		font-size: 0.92rem;
	}
	.line {
		color: var(--ink-faint);
		font: 500 0.72rem/1.4 var(--font-sans);
		font-variant-numeric: tabular-nums;
	}
</style>
