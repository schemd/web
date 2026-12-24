<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { INTL_LOCALE, useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	import Command from '../packages/Command.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import type { PageProps } from './$types';
	import type { CorpusStatus, FilterMode, ReleaseIndexItem } from './+page.server';

	let { data }: PageProps = $props();

	const intlLocale = $derived(INTL_LOCALE[locale()]);
	const dateFormat = $derived(
		new Intl.DateTimeFormat(intlLocale, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		})
	);

	function formatBytes(bytes: number | undefined): string {
		if (bytes === undefined) return '—';
		if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
		return `${(bytes / 1024).toFixed(1)} KiB`;
	}

	function formatSignedBytes(delta: number | undefined): string | undefined {
		if (delta === undefined || delta === 0) return undefined;
		const sign = delta > 0 ? '+' : '−';
		return `${sign}${formatBytes(Math.abs(delta))}`;
	}

	function formatSignedCount(delta: number | undefined): string | undefined {
		if (delta === undefined || delta === 0) return undefined;
		return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`;
	}

	function formatCount(value: number): string {
		return value.toLocaleString(intlLocale);
	}

	/* ---------- Interactive chart & clipboard state ---------- */
	type ChartMetric = 'size' | 'files';

	let metric = $state<ChartMetric>('size');
	let highlighted = $state<string | null>(null);

	const chronological = $derived([...data.index].reverse());

	const chartPoints = $derived(
		chronological.flatMap((release) => {
			const size = metric === 'size';
			const value = size ? release.unpackedSize : release.fileCount;
			if (value === undefined) return [];
			return [
				{
					version: release.version,
					label: 'v' + release.version,
					value,
					note: size
						? [
								formatSignedBytes(release.sizeDelta),
								release.fileCount === undefined ? '' : release.fileCount + ' ' + t('files')
							]
								.filter(Boolean)
								.join(', ')
						: formatSignedCount(release.fileDelta)
				}
			];
		})
	);
	const cliffAnnotations = $derived([
		{ label: 'v1.0.0', text: t('1.0 router') },
		{ label: 'v1.4.0', text: metric === 'size' ? data.sizeMilestone : 'v1.4' }
	]);
	const highlightRange = $derived.by<readonly [number, number] | null>(() => {
		if (!data.upgradeRange) return null;
		const start = chartPoints.findIndex((point) => point.version === data.upgradeRange!.from);
		const end = chartPoints.findIndex((point) => point.version === data.upgradeRange!.to);
		if (start < 0 || end < 0) return null;
		return [start, end];
	});

	/* ---------- URL builder for filter, upgrade range & pagination ---------- */
	interface LedgerParams {
		readonly filter?: FilterMode;
		readonly from?: string;
		readonly to?: string;
		readonly page?: number | 'all';
	}

	function ledgerHref(overrides: LedgerParams): string {
		const nextFilter = overrides.filter ?? data.filter;
		const nextFrom = overrides.from ?? data.selectedFrom;
		const nextTo = overrides.to ?? data.selectedTo;
		const nextPage = overrides.page ?? (data.pagination.showAll ? 'all' : data.pagination.page);
		const pairs: string[] = [];
		if (nextFilter !== 'all') pairs.push(`filter=${encodeURIComponent(nextFilter)}`);
		if (nextFrom) pairs.push(`from=${encodeURIComponent(nextFrom)}`);
		if (nextTo) pairs.push(`to=${encodeURIComponent(nextTo)}`);
		if (nextPage === 'all') pairs.push('page=all');
		else if (nextPage > 1) pairs.push(`page=${nextPage}`);
		const query = pairs.join('&');
		return href(query ? `/changelog?${query}` : '/changelog');
	}

	function revealRow(version: string): void {
		if (!browser) return;
		const row = document.getElementById(`rev-${version}`);
		if (!row) return;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		row.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
		const details = row.querySelector<HTMLDetailsElement>('details.rev-details');
		if (details) details.open = true;
	}

	async function jumpToRelease(label: string): Promise<void> {
		const version = label.replace(/^v/, '');
		highlighted = version;
		if (!browser) return;
		if (data.pageReleases.some((release) => release.version === version)) {
			queueMicrotask(() => revealRow(version));
			return;
		}
		const targetIndex = data.index.findIndex((release) => release.version === version);
		if (targetIndex < 0) return;
		const targetPage = data.pagination.showAll
			? 'all'
			: Math.floor(targetIndex / data.pagination.pageSize) + 1;
		await goto(
			ledgerHref({
				filter: 'all',
				from: '',
				to: '',
				page: targetPage
			}),
			{ reset: false }
		);
		queueMicrotask(() => revealRow(version));
	}

	async function updateRange(nextFrom: string, nextTo: string): Promise<void> {
		if (!browser) return;
		await goto(
			ledgerHref({
				from: nextFrom,
				to: nextTo,
				page: data.pagination.showAll ? 'all' : 1
			}),
			{ reset: false }
		);
	}

	function corpusLabel(status: CorpusStatus): string {
		if (status === 'identical') return t('Every compared drawing has the same bytes.');
		if (status === 'changed') return t('Changed the drawings.');
		if (status === 'noop') return t('A new tag with nothing changed.');
		if (status === 'initial') return t('The first release.');
		return t('Published before drawings were compared.');
	}

	function formatDate(release: ReleaseIndexItem): string {
		if (release.publishedAt.startsWith('1970')) {
			return release.released ? t('Publish date not in the seed') : t('Publication not confirmed');
		}
		return dateFormat.format(new Date(release.publishedAt));
	}
</script>

<Seo
	title={t('Changelog · schemd')}
	description={t(
		'Registry-synced release ledger for @schemd/core: compatibility seals, install footprint deltas, compiled specimens, and live compiler benchmarks.'
	)}
	canonicalPath="/changelog"
	type="article"
/>

<header class="phead">
	<h1>{t('Changelog')}</h1>
	<p class="lead">
		{t('Every release of @schemd/core, and whether it changed a single drawing.')}
		{data.live
			? t('Read from npm on {0}.', [dateFormat.format(new Date(data.syncedAt))])
			: t('npm did not answer, so this is the recorded copy.')}
	</p>
</header>

<section aria-labelledby="size-title">
	<div class="row">
		<h2 id="size-title">
			{metric === 'size' ? t('Installed size by release') : t('Files by release')}
		</h2>
		<div class="seg" role="group" aria-label={t('Chart metric')}>
			<button type="button" aria-pressed={metric === 'size'} onclick={() => (metric = 'size')}>
				{t('Install size')}
			</button>
			<button type="button" aria-pressed={metric === 'files'} onclick={() => (metric = 'files')}>
				{t('Files')}
			</button>
		</div>
	</div>
	{#if chartPoints.length > 1}
		<TimeSeries
			points={chartPoints}
			summary={metric === 'size'
				? t('Unpacked install footprint per @schemd/core release.')
				: t('Shipped file count per @schemd/core release.')}
			format={metric === 'size' ? formatBytes : formatCount}
			unit={metric === 'size' ? t('unpacked') : t('files')}
			axisLabel={t('Release')}
			hint={t('Choose a release to go to its notes.')}
			annotations={cliffAnnotations}
			{highlightRange}
			onselect={jumpToRelease}
			height={216}
		/>
	{:else}
		<p>{t('npm gave no sizes for these releases.')}</p>
	{/if}
</section>

<section class="controls" aria-label={t('Choose releases')}>
	<nav class="seg" aria-label={t('Filter releases')} data-sveltekit-reset="false">
		<a
			href={ledgerHref({ filter: 'all', page: 1 })}
			aria-current={data.filter === 'all' ? 'true' : undefined}
		>
			{t('All {0}', [data.counts.all])}
		</a>
		<a
			href={ledgerHref({ filter: 'minor', page: 1 })}
			aria-current={data.filter === 'minor' ? 'true' : undefined}
		>
			{t('New features, {0}', [data.counts.minor])}
		</a>
		<a
			href={ledgerHref({ filter: 'changed', page: 1 })}
			aria-current={data.filter === 'changed' ? 'true' : undefined}
		>
			{t('Changed the drawings, {0}', [data.counts.changed])}
		</a>
	</nav>
	<label>
		{t('From')}
		<select
			class="field"
			aria-label={t('Upgrade from version')}
			value={data.selectedFrom}
			onchange={(event) => {
				const nextFrom = event.currentTarget.value;
				const nextTo = !data.selectedTo && nextFrom ? data.latest : data.selectedTo;
				void updateRange(nextFrom, nextTo);
			}}
		>
			<option value="">{t('the first')}</option>
			{#each data.index as release (release.version)}<option>{release.version}</option>{/each}
		</select>
	</label>
	<label>
		{t('To')}
		<select
			class="field"
			aria-label={t('Upgrade to version')}
			value={data.selectedTo}
			onchange={(event) => {
				void updateRange(data.selectedFrom, event.currentTarget.value);
			}}
		>
			<option value="">{t('the latest')}</option>
			{#each data.index as release (release.version)}<option>{release.version}</option>{/each}
		</select>
	</label>
	{#if data.selectedFrom || data.selectedTo}
		<a class="btn" href={ledgerHref({ from: '', to: '', page: 1 })} data-sveltekit-reset="false">
			{t('Clear')}
		</a>
	{/if}
</section>

{#if data.upgradeRange}
	<div class="pane range-summary" role="status" aria-live="polite">
		<h2>
			{t('From {0} to {1}', [data.upgradeRange.from, data.upgradeRange.to])}
		</h2>
		<p>
			{t('{0} releases', [
				String(data.upgradeRange.count)
			])}{#if formatSignedBytes(data.upgradeRange.sizeDelta)},
				{formatSignedBytes(
					data.upgradeRange.sizeDelta
				)}{/if}{#if formatSignedCount(data.upgradeRange.fileDelta)},
				{formatSignedCount(data.upgradeRange.fileDelta)}
				{t('files')}{/if}.
			{#if data.upgradeRange.drawingChanges.length === 0}
				{t('Every compared drawing has the same bytes.')}
			{:else}
				{t('Drawings changed in {0}.', [data.upgradeRange.drawingChanges.join(', ')])}
			{/if}
		</p>
		<div class="row">
			<Command text={'npm i @schemd/core@' + data.upgradeRange.to} />
			<a class="btn" href={href(`/diff/${data.upgradeRange.to}`)}>{t('Compare two drawings')}</a>
		</div>
	</div>
{/if}

<section id="revision-ledger" aria-label={t('Release history')}>
	{#if data.pageReleases.length > 0}
		<ol class="releases">
			{#each data.pageReleases as release (release.version)}
				{@const sizeDeltaText = formatSignedBytes(release.sizeDelta)}
				<li
					id={`rev-${release.version}`}
					class="milestone"
					class:is-highlighted={highlighted === release.version}
				>
					<div class="about">
						<h2>
							<a href={`#rev-${release.version}`} onclick={() => (highlighted = release.version)}>
								{release.version}
							</a>
						</h2>
						<p>
							{formatDate(release)}{#if release.version === data.latest},
								{t('the latest')}{/if}
							{#if !release.released}<br />{t('Publication not confirmed')}{/if}
						</p>
						{#if release.unpackedSize !== undefined}
							<p>
								{formatBytes(
									release.unpackedSize
								)}{#if sizeDeltaText}&#32;({sizeDeltaText}){/if}{#if release.fileCount !== undefined},
									{t('{0} files', [release.fileCount])}{/if}
							</p>
						{/if}
						<p class:changed={release.corpus === 'changed'}>{corpusLabel(release.corpus)}</p>
						<nav aria-label={t('Version {0} destinations', [release.version])}>
							<a href={href(`/docs/${release.version}/overview`)}>{t('Docs')}</a>
							<a href={href(`/playground/${release.version}`)}>{t('Playground')}</a>
							<a href={href(`/simulations/${release.version}`)}>{t('Labs')}</a>
							<a href={href(`/inspector/${release.version}`)}>{t('Inspector')}</a>
							<a href={href(`/diff/${release.version}`)}>{t('Compare')}</a>
						</nav>
					</div>
					<div class="told">
						{#if release.lead}<p lang="en">{release.lead}</p>{/if}
						{#if (release.hasMoreNotes && release.notesHtml) || release.specimen}
							<details class="rev-details" open={release.version === data.latest}>
								<summary>{t('Release notes')}</summary>
								{#if release.notesHtml}
									<div class="notes prose" lang="en">
										<!-- eslint-disable-next-line svelte/no-at-html-tags -- server-sanitized Markdown HTML -->
										{@html release.notesHtml}
									</div>
								{/if}
								{#if release.specimen}
									<figure class="specimen">
										<div class="paper schemd-frame">
											<!-- eslint-disable-next-line svelte/no-at-html-tags -- trusted server-compiled SVG -->
											{@html release.specimen.svg}
										</div>
										<figcaption>
											{release.specimen.title},
											<a href={href(`/docs/${release.line}/${release.specimen.doc}`)}>
												{t('from the {0} docs', [release.line])}
											</a>
										</figcaption>
									</figure>
								{/if}
							</details>
						{/if}
					</div>
				</li>
			{/each}
		</ol>
	{:else}
		<p>{t('No release fits this choice.')}</p>
		<a class="btn" href={href('/changelog')} data-sveltekit-reset="false">{t('Show all')}</a>
	{/if}

	{#if data.pagination.totalPages > 1 || data.pagination.showAll}
		<nav class="pages" aria-label={t('Revision pages')} data-sveltekit-reset="false">
			<span class="page-status">
				{t('{0} to {1} of {2}', [
					formatCount(data.pagination.start),
					formatCount(data.pagination.end),
					formatCount(data.pagination.totalFiltered)
				])}
			</span>
			{#if data.pagination.showAll}
				<a class="btn" href={ledgerHref({ page: 1 })}>
					{t('Show {0} at a time', [formatCount(data.pagination.pageSize)])}
				</a>
			{:else}
				{#if data.pagination.page > 1}
					<a class="btn" rel="prev" href={ledgerHref({ page: data.pagination.page - 1 })}>
						{t('Newer')}
					</a>
				{/if}
				<div class="seg">
					{#each data.pagination.tokens as token, index (token === 'gap' ? `gap-${index}` : token)}
						{#if token === 'gap'}<span aria-hidden="true">…</span>{:else}
							<a
								href={ledgerHref({ page: token })}
								aria-current={token === data.pagination.page ? 'page' : undefined}
							>
								{token}
							</a>
						{/if}
					{/each}
				</div>
				{#if data.pagination.page < data.pagination.totalPages}
					<a class="btn" rel="next" href={ledgerHref({ page: data.pagination.page + 1 })}>
						{t('Older')}
					</a>
				{/if}
				<a class="btn" href={ledgerHref({ page: 'all' })}>{t('Show all')}</a>
			{/if}
		</nav>
	{/if}
</section>

<section class="speed" aria-labelledby="speed-title">
	<div>
		<h2 id="speed-title">{t('Speed')}</h2>
		<p>
			{t(
				'This server compiled this circuit nine times with {0}. The middle time was {1} ms, the fastest {2} ms and the slowest {3} ms, for {4} bytes of SVG.',
				[
					data.benchmark.version,
					data.benchmark.medianMs,
					data.benchmark.minMs,
					data.benchmark.maxMs,
					formatCount(data.benchmark.svgBytes)
				]
			)}
		</p>
	</div>
	<div class="paper schemd-frame">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- trusted server-compiled SVG -->
		{@html data.benchmark.svg}
	</div>
</section>

<style>
	.row,
	.controls,
	.pages {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 16px;
	}
	.row {
		justify-content: space-between;

		& h2 {
			margin: 0;
		}
	}
	.controls {
		margin-block: 28px 20px;
	}
	label {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.range-summary {
		gap: 8px;
		padding: 14px;

		& :is(h2, p) {
			margin: 0;
		}
		& .row {
			justify-content: flex-start;
		}
	}
	.releases {
		display: grid;
		gap: 44px;
		margin: 32px 0;
		padding: 0;
		list-style: none;
	}
	.milestone {
		display: grid;
		grid-template-columns: 230px minmax(0, 72ch);
		gap: 12px 40px;
		scroll-margin-block-start: calc(var(--header-h) + 16px);

		&.is-highlighted h2 a {
			text-decoration: underline;
			text-decoration-color: var(--accent);
			text-decoration-thickness: 3px;
			text-underline-offset: 5px;
		}
	}
	.about {
		& h2 {
			margin: 0;

			& a {
				color: inherit;
				text-decoration: none;
			}
		}
		& p {
			margin: 2px 0 0;
			color: var(--ink-mute);
			font-variant-numeric: tabular-nums;
		}
		& .changed {
			color: var(--ink);
			font-weight: 600;
		}
		& nav {
			display: flex;
			flex-wrap: wrap;
			gap: 4px 14px;
			margin-block-start: 8px;
		}
	}
	.told {
		min-inline-size: 0;
		overflow-wrap: anywhere;

		& > p {
			margin: 4px 0 8px;
		}
	}
	summary {
		padding-block: 6px;
		font-weight: 600;
		cursor: pointer;
	}
	.specimen {
		margin: 20px 0 0;

		& figcaption {
			margin-block-start: 6px;
			font-size: var(--text-sm);
			color: var(--ink-mute);
		}
	}
	.paper {
		padding: 14px;
		border-radius: var(--radius-md);
		background: var(--bg);
		overflow: hidden;

		& :global(figure) {
			margin: 0;
			padding: 0;
		}
		& :global(svg) {
			display: block;
			inline-size: 100%;
			block-size: auto;
			max-block-size: 340px;
		}
	}
	.speed {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
		gap: 40px;
		align-items: center;
		margin-block-start: 56px;

		& h2 {
			margin-block-start: 0;
		}
	}
	@media (max-width: 819px) {
		.milestone,
		.speed {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
