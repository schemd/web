<script lang="ts">
	import Command from '../packages/Command.svelte';
	import Listing from '#lib/components/Listing.svelte';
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
		info: 'default'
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

<article>
	<header class="phead">
		<h1>{t('Conformance')}</h1>
		<p class="lead">
			{t(
				'{0} diagrams in the documentation, checked against the design rules just now. {1} have nothing to report. Errors: {2}. Warnings: {3}. Notes: {4}.',
				[
					data.totals.diagrams,
					data.totals.clean,
					data.totals.errors,
					data.totals.warnings,
					data.totals.infos
				]
			)}
		</p>
	</header>
	<label class="finder">
		{t('Find a diagram or rule')}
		<input class="field" type="search" bind:value={query} />
	</label>

	{#if data.byRule.length && !query.trim()}
		<section aria-labelledby="rules-heading">
			<h2 id="rules-heading">{t('Which rules fired')}</h2>
			<BarSeries
				items={ruleBars}
				summary={t('How many documented diagrams each design rule fired on, by severity.')}
				unit={t('diagrams')}
			/>
		</section>
	{/if}

	{#each reports as group (group.expected)}
		{#if group.items.length || !query}
			<section>
				<h2>
					{group.expected
						? t('Shown to break a rule, {0}', [group.items.length])
						: t('Worth a look, {0}', [group.items.length])}
				</h2>
				{#if group.expected}<p class="about">
						{t('These examples intentionally trigger a rule.')}
					</p>{/if}
				<ul class="flagged">
					{#each group.items as entry (entry.id)}
						<li class={entry.verdict}>
							<h3>{entry.title} <a href={href('/docs/latest/' + entry.doc)}>{entry.doc}</a></h3>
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
							<a href={href(entry.link)}>{t('Open in the playground')}</a>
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
			{t('Show all')}
		</button>{/if}
	<section aria-labelledby="service-heading">
		<h2 id="service-heading">{t('Check your own diagrams')}</h2>
		<p class="about">
			{t(
				'The same rules run as a service, so a project can gate its own build without installing the compiler. Nothing is stored and no source leaves the request.'
			)}
		</p>
		<Command
			text={String.raw`curl -X POST https://schemd.johnowolabiidogun.dev/api/verify \
  -H 'content-type: application/json' \
  -d '{"source": "source:V1 \"AC\" at (100,150) #blue [type=voltage-ac]\n..."}'`}
		/>
		<h3>{t('What it answers')}</h3>
		<Listing
			language="json"
			label={t('What it answers')}
			text={`{
  "ok": false,
  "counts": { "errors": 1, "warnings": 0, "notes": 0 },
  "diagnostics": [{ "code": "shorted-supply", "severity": "error", "line": 4 }]
}`}
		/>
		<p class="about">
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
	h2 {
		margin: 40px 0 12px;
	}
	.about {
		max-inline-size: 66ch;
		color: var(--ink-mute);
	}
	.flagged {
		display: grid;
		gap: 22px;
		margin: 0;
		padding: 0;
		list-style: none;

		& > li {
			max-inline-size: 90ch;
			overflow-wrap: anywhere;
		}
		& ul {
			display: grid;
			gap: 4px;
			margin: 0 0 6px;
			padding: 0;
			list-style: none;
		}
		& ul li {
			display: flex;
			flex-wrap: wrap;
			gap: 0 10px;
			align-items: baseline;
		}
		& h3 {
			display: flex;
			flex-wrap: wrap;
			gap: 0 12px;
			align-items: baseline;
			margin: 0 0 4px;
			font-size: 1.0625rem;
		}
		& h3 a {
			font-weight: 400;
			font-size: var(--text-sm);
		}
	}
	.severity {
		font-weight: 600;
	}
	.error .severity {
		color: var(--danger);
	}
	.line {
		color: var(--ink-mute);
	}
</style>
