<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import type { PageProps } from './$types';
	import type { CorpusStatus, FilterMode, ReleaseIndexItem } from './+page.server';

	let { data }: PageProps = $props();

	const intlLocale = $derived(locale() === 'es' ? 'es-ES' : 'en-US');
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
	let copiedCmd = $state(false);

	const chronological = $derived([...data.index].reverse());

	const chartPoints = $derived.by(() => {
		if (metric === 'size') {
			return chronological
				.filter((release) => release.unpackedSize !== undefined)
				.map((release) => {
					const delta = formatSignedBytes(release.sizeDelta);
					const files =
						release.fileCount !== undefined ? `${release.fileCount} ${t('files')}` : undefined;
					return {
						version: release.version,
						label: `v${release.version}`,
						value: release.unpackedSize ?? 0,
						note: [delta, files].filter(Boolean).join(' · ') || undefined
					};
				});
		}
		return chronological
			.filter((release) => release.fileCount !== undefined)
			.map((release) => ({
				version: release.version,
				label: `v${release.version}`,
				value: release.fileCount ?? 0,
				note: formatSignedCount(release.fileDelta)
			}));
	});

	const cliffAnnotations = $derived.by(() => {
		const v14 = data.index.find((release) => release.version === '1.4.0');
		let v14Text = 'v1.4';
		if (
			metric === 'size' &&
			v14?.unpackedSize !== undefined &&
			v14.sizeDelta &&
			v14.sizeDelta < 0
		) {
			const prev = v14.unpackedSize - v14.sizeDelta;
			if (prev > 0) v14Text = `1.4 −${Math.round((Math.abs(v14.sizeDelta) / prev) * 100)}%`;
		}
		return [
			{ label: 'v1.0.0', text: t('1.0 router') },
			{ label: 'v1.4.0', text: v14Text }
		];
	});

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

	async function copyInstall(version: string): Promise<void> {
		if (!browser) return;
		try {
			await navigator.clipboard.writeText(`npm i @schemd/core@${version}`);
			copiedCmd = true;
			setTimeout(() => (copiedCmd = false), 1500);
		} catch {
			/* Clipboard unavailable. */
		}
	}

	function corpusLabel(status: CorpusStatus): string {
		if (status === 'identical') return t('Byte-identical');
		if (status === 'changed') return t('Drawings changed');
		if (status === 'noop') return t('No-op tag');
		if (status === 'initial') return t('Initial release');
		return t('Pre-corpus');
	}

	function formatDate(release: ReleaseIndexItem): string {
		if (release.publishedAt.startsWith('1970')) {
			return release.released ? t('Publish date not in the seed') : t('Publication not confirmed');
		}
		return dateFormat.format(new Date(release.publishedAt));
	}

	const taggedRelease = $derived(
		data.index.find((release) => release.version === data.latest && release.released)
	);

	const stats = $derived([
		{ label: data.live ? t('npm latest') : t('seed default'), value: `v${data.latest}` },
		{ label: t('installed engine'), value: `v${data.benchmark.version}` },
		{ label: t('releases tracked'), value: formatCount(data.index.length) },
		{ label: t('median compile'), value: `${data.benchmark.medianMs} ms` },
		{ label: t('workload output'), value: `${formatCount(data.benchmark.svgBytes)} B` },
		{
			label: t('latest install'),
			value:
				taggedRelease?.unpackedSize === undefined
					? t('pending')
					: formatBytes(taggedRelease.unpackedSize)
		}
	]);

	/* ---------- 9-pass timing whisker positions ---------- */
	const benchSpan = $derived(Math.max(0.001, data.benchmark.maxMs - data.benchmark.minMs));
	function whiskerPct(value: number): number {
		if (data.benchmark.maxMs <= data.benchmark.minMs) return 50;
		return 6 + ((value - data.benchmark.minMs) / benchSpan) * 88;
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

<article class="changelog">
	<SheetFrame label={t('Changelog')}>
		<header class="changelog-head sheet-head">
			<p class="microlabel sync" class:live={data.live}>
				<span class="sync-dot" aria-hidden="true"></span>
				{data.live
					? t('registry synced {0}', [dateFormat.format(new Date(data.syncedAt))])
					: t('serving seed — registry refresh runs in the background')}
			</p>
			<h1>{t('Revision ledger')}</h1>
			<p class="lede">
				{t(
					'Every published release of @schemd/core with signed footprint deltas, byte-identity compatibility seals, and live compiled specimens. The server returns a deterministic snapshot immediately, then refreshes npm and GitHub in the background.'
				)}
			</p>
			{#if data.ecosystemPackages?.length}
				<nav class="pkg-scope-bar" aria-label={t('Package release histories')}>
					{#each data.ecosystemPackages as pkg (pkg.name)}
						{#if pkg.slug === 'core'}
							<span class="pkg-scope-pill current" aria-current="page">
								{pkg.name}
								<em>v{data.latest}</em>
							</span>
						{:else}
							<a class="pkg-scope-pill" href={href('/packages/releases?pkg=' + pkg.slug)}>
								{pkg.name}
								<em>{pkg.latest ? 'v' + pkg.latest : t('Preview')}</em>
							</a>
						{/if}
					{/each}
				</nav>
			{/if}
			<a href={href('/packages/releases')}>{t('All package releases')} →</a>
		</header>
	</SheetFrame>

	<dl class="stat-band" aria-label={t('Compiler at a glance')}>
		{#each stats as stat (stat.label)}
			<div class="stat">
				<dt class="microlabel">{stat.label}</dt>
				<dd class="readout">{stat.value}</dd>
			</div>
		{/each}
	</dl>

	<section class="metrics plate" aria-label={t('Compiler metrics')}>
		<div class="metrics-grid">
			<figure class="metric">
				<figcaption class="metric-bar">
					<span class="microlabel">
						{metric === 'size'
							? t('Unpacked install footprint by release')
							: t('Published file count by release')}
					</span>
					<div class="segmented" role="group" aria-label={t('Chart metric')}>
						<button
							type="button"
							aria-pressed={metric === 'size'}
							onclick={() => (metric = 'size')}
						>
							{t('Install size')}
						</button>
						<button
							type="button"
							aria-pressed={metric === 'files'}
							onclick={() => (metric = 'files')}
						>
							{t('Files')}
						</button>
					</div>
				</figcaption>
				{#if chartPoints.length > 1}
					<TimeSeries
						points={chartPoints}
						summary={metric === 'size'
							? t('Unpacked install footprint per @schemd/core release.')
							: t('Shipped file count per @schemd/core release.')}
						format={metric === 'size' ? formatBytes : formatCount}
						unit={metric === 'size' ? t('unpacked') : t('files')}
						axisLabel={t('Release')}
						hint={t('Hover, focus, or click a release; use ← → and Enter to jump to its row.')}
						annotations={cliffAnnotations}
						{highlightRange}
						onselect={jumpToRelease}
						height={216}
					/>
				{:else}
					<p class="microlabel empty">{t('Npm dist metadata unavailable in this snapshot.')}</p>
				{/if}
			</figure>

			<aside class="bench-panel" aria-label={t('Live benchmark workload')}>
				<dl class="bench-readouts">
					<div>
						<dt class="microlabel">{t('Engine processing speed')}</dt>
						<dd class="readout big">{data.benchmark.medianMs} ms</dd>
					</div>
					<div>
						<dt class="microlabel">{t('Workload output weight')}</dt>
						<dd class="readout big">{formatCount(data.benchmark.svgBytes)} B</dd>
					</div>
				</dl>

				<div
					class="whisker"
					role="img"
					aria-label={t('Nine passes from {0} ms to {1} ms, median {2} ms', [
						String(data.benchmark.minMs),
						String(data.benchmark.maxMs),
						String(data.benchmark.medianMs)
					])}
				>
					<div class="whisker-track">
						<span class="whisker-rule"></span>
						{#each data.benchmark.timings as sample, index (index)}
							<span
								class="whisker-tick"
								class:is-median={index === 4}
								style={`inset-inline-start: ${whiskerPct(sample)}%`}
							></span>
						{/each}
					</div>
					<div class="whisker-labels microlabel">
						<span>{t('min')} {data.benchmark.minMs} ms</span>
						<span>{t('median')} {data.benchmark.medianMs} ms</span>
						<span>{t('max')} {data.benchmark.maxMs} ms</span>
					</div>
				</div>

				<figure class="bench-drawing">
					<div
						class="bench-svg schemd-frame"
						style={`aspect-ratio: ${data.benchmark.width} / ${data.benchmark.height}`}
					>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -- trusted server-compiled SVG -->
						{@html data.benchmark.svg}
					</div>
					<figcaption class="bench-note">
						{t('The exact 11-declaration circuit timed across 9 passes on this server (v{0}).', [
							data.benchmark.version
						])}
					</figcaption>
				</figure>
			</aside>
		</div>
	</section>

	<section class="controls plate" aria-label={t('Filter and upgrade inspector')}>
		<div class="controls-row">
			<nav class="segmented" aria-label={t('Filter releases')} data-sveltekit-reset="false">
				<a
					href={ledgerHref({ filter: 'all', page: 1 })}
					aria-current={data.filter === 'all' ? 'true' : undefined}
				>
					{t('All')} ({data.counts.all})
				</a>
				<a
					href={ledgerHref({ filter: 'minor', page: 1 })}
					aria-current={data.filter === 'minor' ? 'true' : undefined}
				>
					{t('Minor & major')} ({data.counts.minor})
				</a>
				<a
					href={ledgerHref({ filter: 'changed', page: 1 })}
					aria-current={data.filter === 'changed' ? 'true' : undefined}
				>
					{t('Drawing changes')} ({data.counts.changed})
				</a>
			</nav>

			<div class="range-pickers">
				<label class="picker">
					<span class="microlabel">{t('Upgrade from')}</span>
					<select
						aria-label={t('Upgrade from version')}
						value={data.selectedFrom}
						onchange={(event) => {
							const nextFrom = event.currentTarget.value;
							const nextTo = !data.selectedTo && nextFrom ? data.latest : data.selectedTo;
							void updateRange(nextFrom, nextTo);
						}}
					>
						<option value="">{t('Any')}</option>
						{#each data.index as release (release.version)}
							<option value={release.version}>v{release.version}</option>
						{/each}
					</select>
				</label>
				<span class="range-arrow" aria-hidden="true">→</span>
				<label class="picker">
					<span class="microlabel">{t('To')}</span>
					<select
						aria-label={t('Upgrade to version')}
						value={data.selectedTo}
						onchange={(event) => {
							void updateRange(data.selectedFrom, event.currentTarget.value);
						}}
					>
						<option value="">{t('Latest')}</option>
						{#each data.index as release (release.version)}
							<option value={release.version}>v{release.version}</option>
						{/each}
					</select>
				</label>
				{#if data.selectedFrom || data.selectedTo}
					<a
						class="clear-btn"
						href={ledgerHref({ from: '', to: '', page: 1 })}
						data-sveltekit-reset="false"
					>
						{t('Clear')}
					</a>
				{/if}
			</div>
		</div>

		{#if data.upgradeRange}
			<div class="range-summary" role="status" aria-live="polite">
				<div class="range-facts">
					<strong>v{data.upgradeRange.from} → v{data.upgradeRange.to}</strong>
					<span class="tabular">
						{t('{0} releases', [String(data.upgradeRange.count)])}
					</span>
					{#if formatSignedBytes(data.upgradeRange.sizeDelta)}
						<span
							class="delta-chip"
							class:shrink={(data.upgradeRange.sizeDelta ?? 0) < 0}
							class:grow={(data.upgradeRange.sizeDelta ?? 0) > 0}
						>
							{formatSignedBytes(data.upgradeRange.sizeDelta)}
						</span>
					{/if}
					{#if formatSignedCount(data.upgradeRange.fileDelta)}
						<span class="delta-chip">
							{formatSignedCount(data.upgradeRange.fileDelta)}
							{t('files')}
						</span>
					{/if}
					{#if data.upgradeRange.drawingChanges.length === 0}
						<span class="seal seal-identical">{t('Stored SVGs stay byte-identical')}</span>
					{:else}
						<span class="seal seal-changed">
							{t('Drawing updates in')}
							{data.upgradeRange.drawingChanges.map((version) => `v${version}`).join(', ')}
						</span>
					{/if}
				</div>
				<div class="range-actions">
					<button type="button" class="cmd-btn" onclick={() => copyInstall(data.upgradeRange!.to)}>
						<code>npm i @schemd/core@{data.upgradeRange.to}</code>
						<span>{copiedCmd ? t('Copied') : t('Copy')}</span>
					</button>
					<a class="diff-link" href={href(`/diff/${data.upgradeRange.to}`)}>
						{t('Compare in diff')}
					</a>
				</div>
			</div>
		{/if}
	</section>

	<section id="revision-ledger" class="ledger plate" aria-label={t('Release history')}>
		<div class="ledger-head microlabel" aria-hidden="true">
			<span>{t('Bus')}</span>
			<span>{t('Revision')}</span>
			<span>{t('Corpus')}</span>
			<span class="num">{t('Install')}</span>
			<span class="num">{t('Files')}</span>
		</div>

		{#if data.pageReleases.length > 0}
			<ol
				class="timeline"
				class:has-prev-page={!data.pagination.showAll && data.pagination.page > 1}
				class:has-next-page={!data.pagination.showAll &&
					data.pagination.page < data.pagination.totalPages}
			>
				{#each data.pageReleases as release (release.version)}
					{@const sizeDeltaText = formatSignedBytes(release.sizeDelta)}
					{@const fileDeltaText = formatSignedCount(release.fileDelta)}
					<li
						id={`rev-${release.version}`}
						class="milestone"
						class:is-latest={release.version === data.latest}
						class:is-patch={release.kind === 'patch' || release.kind === 'noop'}
						class:is-major={release.kind === 'major'}
						class:is-highlighted={highlighted === release.version}
					>
						<div class="bus-cell" aria-hidden="true">
							<span class="bus-node"></span>
						</div>

						<div class="rev-content">
							<div class="rev-grid">
								<div class="rev-id">
									<h2>
										<a
											class="rev-anchor"
											href={`#rev-${release.version}`}
											onclick={() => (highlighted = release.version)}
										>
											v{release.version}
										</a>
										{#if release.version === data.latest}
											<span class="latest-tag">
												{data.live ? t('npm latest') : t('seed default')}
											</span>
										{/if}
										{#if !release.released}
											<span class="latest-tag unconfirmed">{t('Publication unconfirmed')}</span>
										{/if}
									</h2>
									<p class="rev-meta microlabel">
										{formatDate(release)}
										{#if release.gitHead}
											· <code>{release.gitHead}</code>
										{/if}
									</p>
								</div>

								<div class="rev-seal">
									<span class={`seal seal-${release.corpus}`}>{corpusLabel(release.corpus)}</span>
								</div>

								<div class="rev-metric num">
									<span class="readout">{formatBytes(release.unpackedSize)}</span>
									{#if sizeDeltaText}
										<span
											class="delta"
											class:shrink={(release.sizeDelta ?? 0) < 0}
											class:grow={(release.sizeDelta ?? 0) > 0}
										>
											{sizeDeltaText}
										</span>
									{/if}
								</div>

								<div class="rev-metric num">
									<span class="readout">{release.fileCount ?? '—'}</span>
									{#if fileDeltaText}
										<span class="delta">{fileDeltaText}</span>
									{/if}
								</div>
							</div>

							{#if release.lead}
								<p class="rev-lead">{release.lead}</p>
							{/if}

							{#if (release.hasMoreNotes && release.notesHtml) || release.specimen}
								<details class="rev-details" open={release.version === data.latest}>
									<summary class="microlabel">
										{release.specimen
											? t('Full notes & compiled specimen')
											: t('Read full release notes')}
									</summary>
									<div class="rev-expanded" class:has-specimen={Boolean(release.specimen)}>
										{#if release.notesHtml}
											<div class="notes prose">
												<!-- eslint-disable-next-line svelte/no-at-html-tags -- server-sanitized Markdown HTML -->
												{@html release.notesHtml}
											</div>
										{/if}
										{#if release.specimen}
											<figure class="specimen">
												<div
													class="specimen-svg schemd-frame"
													style={`aspect-ratio: ${release.specimen.width} / ${release.specimen.height}`}
												>
													<!-- eslint-disable-next-line svelte/no-at-html-tags -- trusted server-compiled SVG -->
													{@html release.specimen.svg}
												</div>
												<figcaption class="microlabel">
													{release.specimen.title} ·
													<a href={href(`/docs/${release.line}/${release.specimen.doc}`)}>
														docs/{release.line}/{release.specimen.doc}
													</a>
												</figcaption>
											</figure>
										{/if}
									</div>
								</details>
							{/if}

							<nav
								class="milestone-links"
								aria-label={t('Version {0} destinations', [release.version])}
							>
								<a href={href(`/docs/${release.version}/overview`)}>{t('Docs')}</a>
								<a href={href(`/diff/${release.version}`)}>{t('Diff')}</a>
								<a href={href(`/inspector/${release.version}`)}>{t('Inspector')}</a>
								<a href={href(`/playground/${release.version}`)}>{t('Playground')}</a>
								<a href={href(`/simulations/${release.version}`)}>{t('Labs')}</a>
							</nav>
						</div>
					</li>
				{/each}
			</ol>
		{:else}
			<div class="ledger-empty">
				<p>{t('No releases match the active filter and upgrade range.')}</p>
				<a href={href('/changelog')} data-sveltekit-reset="false">{t('Reset filters')}</a>
			</div>
		{/if}

		{#if data.pagination.totalFiltered > 0}
			<footer class="ledger-foot">
				<p class="microlabel tabular page-status">
					{t('Showing {0}–{1} of {2}', [
						formatCount(data.pagination.start),
						formatCount(data.pagination.end),
						formatCount(data.pagination.totalFiltered)
					])}
					{#if !data.pagination.showAll && data.pagination.totalPages > 1}
						·
						{t('Sheet {0} of {1}', [
							formatCount(data.pagination.page),
							formatCount(data.pagination.totalPages)
						])}
					{/if}
				</p>

				{#if data.pagination.totalPages > 1 || data.pagination.showAll}
					<nav class="pagination" aria-label={t('Revision pages')} data-sveltekit-reset="false">
						{#if !data.pagination.showAll}
							{#if data.pagination.page > 1}
								<a
									class="page-btn"
									rel="prev"
									href={ledgerHref({ page: data.pagination.page - 1 })}
								>
									{t('Previous')}
								</a>
							{:else}
								<span class="page-btn is-disabled" aria-disabled="true">{t('Previous')}</span>
							{/if}

							{#each data.pagination.tokens as token, index (token === 'gap' ? `gap-${index}` : token)}
								{#if token === 'gap'}
									<span class="page-gap" aria-hidden="true">…</span>
								{:else}
									<a
										class="page-btn num-btn"
										href={ledgerHref({ page: token })}
										aria-current={token === data.pagination.page ? 'page' : undefined}
									>
										{token}
									</a>
								{/if}
							{/each}

							{#if data.pagination.page < data.pagination.totalPages}
								<a
									class="page-btn"
									rel="next"
									href={ledgerHref({ page: data.pagination.page + 1 })}
								>
									{t('Next')}
								</a>
							{:else}
								<span class="page-btn is-disabled" aria-disabled="true">{t('Next')}</span>
							{/if}

							<a class="page-btn page-all" href={ledgerHref({ page: 'all' })}>
								{t('Show all ({0})', [formatCount(data.pagination.totalFiltered)])}
							</a>
						{:else}
							<a class="page-btn page-all" href={ledgerHref({ page: 1 })}>
								{t('Paginate ({0} per sheet)', [formatCount(data.pagination.pageSize)])}
							</a>
						{/if}
					</nav>
				{/if}
			</footer>
		{/if}
	</section>
</article>

<style>
	.changelog {
		inline-size: min(100% - 2 * var(--space-4), var(--page-max));
		margin-inline: auto;
		padding-block: var(--space-8) var(--space-16);
		display: grid;
		gap: var(--space-6);
	}

	.changelog-head h1 {
		font-size: var(--text-xl);
		margin-block: var(--space-2);
	}

	.sync {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--ink-faint);

		& .sync-dot {
			inline-size: 7px;
			block-size: 7px;
			border-radius: 50%;
			border: 1px solid var(--ink-faint);
		}

		&.live .sync-dot {
			background: var(--ok);
			border-color: var(--ok);
			animation: sync-pulse 2.4s ease-in-out infinite;
		}
	}

	@keyframes sync-pulse {
		50% {
			opacity: 0.4;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.sync.live .sync-dot {
			animation: none;
		}
	}

	.lede {
		color: var(--ink-mute);
		max-inline-size: 70ch;
		margin: 0;
	}

	/* ---------- Stat band ---------- */
	.stat-band {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1px;
		margin: 0;
		background: var(--line);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
		box-shadow: var(--shadow-plate);
	}

	.stat {
		background: var(--bg-panel);
		padding: var(--space-4);
		display: grid;
		gap: 2px;
		align-content: start;

		& .readout {
			order: -1;
			margin: 0;
			font-size: var(--text-lg);
			white-space: nowrap;
		}

		& dt {
			color: var(--ink-faint);
		}
	}

	/* ---------- Metrics & live benchmark ---------- */
	.metrics {
		padding: var(--space-5);
	}

	.metrics-grid {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(250px, 2fr);
		gap: var(--space-6);
		align-items: start;
	}

	.metric {
		margin: 0;
		display: grid;
		gap: var(--space-3);
	}

	.metric-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		flex-wrap: wrap;
	}

	.segmented {
		display: inline-flex;
		flex-wrap: wrap;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		overflow: hidden;
		background: var(--bg-inset);

		& :is(button, a) {
			appearance: none;
			border: 0;
			border-inline-end: 1px solid var(--line);
			background: transparent;
			color: var(--ink-mute);
			text-decoration: none;
			font: 500 var(--text-xs) / 1.2 var(--font-sans);
			font-variant-numeric: tabular-nums;
			padding: 0.42rem 0.72rem;
			cursor: pointer;

			&:last-child {
				border-inline-end: 0;
			}

			&[aria-pressed='true'],
			&[aria-current='true'] {
				background: var(--ink);
				color: var(--bg);
			}

			&:focus-visible {
				outline: 2px solid var(--accent);
				outline-offset: -2px;
			}
		}
	}

	.bench-panel {
		display: grid;
		gap: var(--space-4);
		border-inline-start: 1px solid var(--line);
		padding-inline-start: var(--space-5);
	}

	.bench-readouts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--space-4);
		margin: 0;

		& dd {
			margin: 2px 0 0;
		}

		& .big {
			font-size: var(--text-lg);
		}
	}

	.whisker {
		display: grid;
		gap: var(--space-1);
	}

	.whisker-track {
		position: relative;
		block-size: 20px;
		background: var(--bg-inset);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
	}

	.whisker-rule {
		position: absolute;
		inset-block-start: 50%;
		inset-inline: 6%;
		block-size: 1px;
		background: var(--line-strong);
	}

	.whisker-tick {
		position: absolute;
		inset-block: 5px;
		inline-size: 1.5px;
		background: var(--ink-faint);
		transform: translateX(-50%);

		&.is-median {
			inset-block: 2px;
			inline-size: 3px;
			background: var(--accent);
		}
	}

	.whisker-labels {
		display: flex;
		justify-content: space-between;
		gap: var(--space-2);
		color: var(--ink-faint);
		font-variant-numeric: tabular-nums;
	}

	.bench-drawing {
		margin: 0;
		display: grid;
		gap: var(--space-2);
	}

	.bench-svg,
	.specimen-svg {
		background: var(--bg-panel);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		padding: var(--space-2);
		overflow: hidden;

		& :global(svg) {
			display: block;
			inline-size: 100%;
			block-size: auto;
		}
	}

	.bench-svg {
		background: var(--bg-inset);
	}

	.bench-note {
		font-size: var(--text-xs);
		color: var(--ink-faint);
	}

	.empty {
		padding: var(--space-4);
	}

	/* ---------- Filter & upgrade inspector ---------- */
	.controls {
		padding: var(--space-4) var(--space-5);
		display: grid;
		gap: var(--space-3);
	}

	.controls-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		flex-wrap: wrap;
	}

	.range-pickers {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.picker {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);

		& select {
			background: var(--bg-inset);
			color: var(--ink);
			border: 1px solid var(--line-strong);
			border-radius: var(--radius-sm);
			font: 500 var(--text-xs) / 1.2 var(--font-sans);
			font-variant-numeric: tabular-nums;
			padding: 0.38rem 0.55rem;
		}
	}

	.range-arrow {
		color: var(--ink-faint);
		font-size: var(--text-xs);
	}

	.clear-btn {
		display: inline-flex;
		align-items: center;
		border: 1px solid var(--line-strong);
		background: transparent;
		color: var(--ink-mute);
		text-decoration: none;
		border-radius: var(--radius-sm);
		font: 500 var(--text-xs) / 1.2 var(--font-sans);
		padding: 0.38rem 0.6rem;

		&:hover {
			color: var(--ink);
		}
	}

	.range-summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		flex-wrap: wrap;
		padding: var(--space-3) var(--space-4);
		background: color-mix(in srgb, var(--mark) 12%, var(--bg-inset));
		border: 1px solid var(--line-strong);
		border-inline-start: 3px solid var(--mark);
		border-radius: var(--radius-sm);
		font-size: var(--text-xs);
	}

	.range-facts,
	.range-actions {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		flex-wrap: wrap;
	}

	.delta-chip {
		font-variant-numeric: tabular-nums;
		padding: 0.1rem 0.42rem;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line-strong);
		background: var(--bg-panel);
		color: var(--ink);
	}

	.cmd-btn {
		appearance: none;
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		border: 1px solid var(--line-strong);
		background: var(--bg-panel);
		color: var(--ink);
		border-radius: var(--radius-sm);
		padding: 0.3rem 0.6rem;
		font-size: var(--text-xs);
		cursor: pointer;

		& code {
			font-family: var(--font-mono);
			font-size: var(--text-xs);
		}
	}

	.diff-link {
		font-size: var(--text-xs);
		font-weight: 500;
	}

	/* ---------- Engineering revision ledger & schematic bus ---------- */
	.ledger {
		overflow: clip;
	}

	.ledger-head {
		display: grid;
		grid-template-columns: 32px minmax(0, 1.8fr) minmax(130px, 0.9fr) 128px 82px;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-5);
		background: var(--bg-inset);
		border-block-end: 1px solid var(--line-strong);
		color: var(--ink-faint);
	}

	.timeline {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.milestone {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		gap: var(--space-3);
		padding-inline: var(--space-5);
		border-block-end: 1px solid var(--line);
		scroll-margin-top: calc(var(--header-h) + var(--space-4));
		transition: background-color 160ms ease;

		&:last-child {
			border-block-end: 0;
		}

		&.is-highlighted {
			background: color-mix(in srgb, var(--mark) 11%, var(--bg-panel));
			box-shadow: inset 3px 0 0 var(--mark);
		}
	}

	/* Orthogonal schematic-bus spine: minor/major on trunk, patches on tap stubs. */
	.bus-cell {
		position: relative;

		&::before {
			content: '';
			position: absolute;
			inset-block: 0;
			inset-inline-start: 10px;
			inline-size: 1.5px;
			background: var(--line-strong);
		}
	}

	.timeline:not(.has-prev-page) .milestone:first-child .bus-cell::before {
		inset-block-start: 24px;
	}

	.timeline:not(.has-next-page) .milestone:last-child .bus-cell::before {
		inset-block-end: calc(100% - 24px);
	}

	.bus-node {
		position: absolute;
		inset-block-start: 19px;
		inset-inline-start: 6px;
		inline-size: 9px;
		block-size: 9px;
		border-radius: 50%;
		background: var(--ink);
		border: 2px solid var(--bg-panel);
		box-shadow: 0 0 0 1px var(--ink);
	}

	.milestone.is-latest .bus-node {
		background: var(--mark);
		box-shadow: 0 0 0 1.5px var(--ink);
	}

	.milestone.is-major .bus-node {
		border-radius: 1px;
		inline-size: 11px;
		block-size: 11px;
		inset-inline-start: 5px;
		inset-block-start: 18px;
		background: var(--accent);
		box-shadow: 0 0 0 1px var(--accent);
	}

	.milestone.is-patch .bus-cell::after {
		content: '';
		position: absolute;
		inset-block-start: 23px;
		inset-inline-start: 11px;
		inline-size: 12px;
		block-size: 1.5px;
		background: var(--line-strong);
	}

	.milestone.is-patch .bus-node {
		inset-inline-start: 19px;
		inset-block-start: 20px;
		inline-size: 7px;
		block-size: 7px;
		background: var(--bg-panel);
		border: 1.5px solid var(--ink-mute);
		box-shadow: none;
	}

	.rev-content {
		padding-block: var(--space-4);
		display: grid;
		gap: var(--space-2);
		min-inline-size: 0;
	}

	.rev-grid {
		display: grid;
		grid-template-columns: minmax(0, 1.8fr) minmax(130px, 0.9fr) 128px 82px;
		gap: var(--space-3);
		align-items: start;
	}

	.rev-id {
		min-inline-size: 0;

		& h2 {
			margin: 0;
			font-family: var(--font-sans);
			font-variant-numeric: tabular-nums;
			font-size: var(--text-md);
			display: flex;
			align-items: center;
			gap: var(--space-2);
			flex-wrap: wrap;
		}
	}

	.rev-anchor {
		color: inherit;
		text-decoration: none;

		&:hover {
			text-decoration: underline;
			text-underline-offset: 3px;
		}
	}

	.rev-meta {
		margin: 2px 0 0;
		color: var(--ink-faint);
	}

	.latest-tag {
		font-size: var(--text-2xs);
		font-weight: 600;
		font-family: var(--font-sans);
		color: var(--mark-ink, var(--bg));
		background: var(--mark);
		padding: 0.08rem 0.45rem;
		border-radius: 3px;

		&.unconfirmed {
			background: var(--ink);
			color: var(--bg);
		}
	}

	.seal {
		display: inline-block;
		font: 500 var(--text-2xs) / 1.3 var(--font-sans);
		padding: 0.14rem 0.48rem;
		border-radius: 3px;
		border: 1px solid var(--line-strong);
		color: var(--ink-mute);
		background: var(--bg-inset);
		white-space: nowrap;
	}

	.seal-identical {
		border-color: var(--ok);
		color: var(--ink);
	}

	.seal-changed {
		border-color: var(--warn);
		background: color-mix(in srgb, var(--warn) 14%, var(--bg-inset));
		color: var(--ink);
	}

	.num {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}

	.rev-metric {
		display: grid;
		gap: 1px;
		justify-items: end;
	}

	.delta {
		font-size: var(--text-2xs);
		color: var(--ink-faint);
	}

	.shrink {
		color: var(--ok);
		font-weight: 600;
	}

	.grow {
		color: var(--ink-mute);
	}

	.rev-lead {
		margin: var(--space-1) 0 0;
		color: var(--ink-mute);
		font-size: var(--text-sm);
		max-inline-size: 76ch;
	}

	.rev-details {
		margin-block-start: var(--space-1);

		& summary {
			cursor: pointer;
			color: var(--accent);
			display: inline-flex;
			align-items: center;
			gap: var(--space-1);
			padding-block: 2px;
			list-style: none;

			&::-webkit-details-marker {
				display: none;
			}

			&::before {
				content: '+';
				display: inline-grid;
				place-items: center;
				inline-size: 1em;
				font-family: var(--font-mono);
				font-weight: 600;
			}

			&:hover {
				text-decoration: underline;
				text-underline-offset: 3px;
			}
		}

		&[open] > summary::before {
			content: '−';
		}
	}

	.rev-expanded {
		margin-block-start: var(--space-3);
		padding: var(--space-4) var(--space-5);
		background: var(--bg-inset);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		display: grid;
		gap: var(--space-5);
		min-inline-size: 0;

		&.has-specimen {
			grid-template-columns: minmax(0, 1.55fr) minmax(240px, 0.95fr);
			align-items: start;
		}
	}

	/* Compact Markdown prose inside expanded release disclosures. */
	.notes {
		max-inline-size: 100%;
		min-inline-size: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
		overflow-wrap: anywhere;
	}

	.notes :global {
		& :first-child {
			margin-block-start: 0;
		}
		& :last-child {
			margin-block-end: 0;
		}
		& :is(h3, h4, h5, h6) {
			color: var(--ink);
			font: 650 var(--text-xs) / 1.3 var(--font-sans);
			margin-block: var(--space-5) var(--space-2);
		}
		& h3 {
			letter-spacing: 0.04em;
			text-transform: uppercase;
			padding-block-end: var(--space-1);
			border-block-end: 1px solid var(--line);
		}
		& p,
		& ul,
		& ol {
			margin-block: var(--space-2) var(--space-3);
		}
		& ul,
		& ol {
			padding-inline-start: 1.25rem;
		}
		& li {
			margin-block: var(--space-2);
		}
		& strong {
			color: var(--ink);
			font-weight: 600;
		}
		& code:not(pre code) {
			background: var(--bg-panel);
			border: 1px solid var(--line);
			border-radius: 3px;
		}
		& pre.codeblock {
			background: var(--bg-panel);
			font-size: var(--text-xs);
			padding: var(--space-3);
		}
		& blockquote {
			margin: var(--space-3) 0;
			padding-inline-start: var(--space-3);
			border-inline-start: 2px solid var(--line-strong);
		}
		& .notes-table-scroll {
			overflow-x: auto;
			margin-block: var(--space-3);
		}
		& table {
			margin-block: 0;
			font-size: var(--text-xs);
		}
	}

	.specimen {
		margin: 0;
		display: grid;
		gap: var(--space-2);
		position: sticky;
		top: calc(var(--header-h) + var(--space-4));

		& figcaption {
			color: var(--ink-faint);

			& a {
				text-decoration: underline;
				text-decoration-thickness: 1px;
				text-underline-offset: 0.2em;
			}
		}
	}

	.milestone-links {
		display: flex;
		gap: var(--space-4);
		flex-wrap: wrap;
		font-family: var(--font-sans);
		font-size: var(--text-xs);
		padding-block-start: var(--space-1);
	}

	.ledger-empty {
		padding: var(--space-8) var(--space-5);
		text-align: center;
		color: var(--ink-mute);
		display: grid;
		gap: var(--space-2);
		justify-items: center;

		& p {
			margin: 0;
		}
	}

	/* ---------- Sheet pagination footer ---------- */
	.ledger-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		flex-wrap: wrap;
		padding: var(--space-3) var(--space-5);
		background: var(--bg-inset);
		border-block-start: 1px solid var(--line-strong);
	}

	.page-status {
		margin: 0;
		color: var(--ink-faint);
	}

	.pagination {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		flex-wrap: wrap;
	}

	.page-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-block-size: 30px;
		padding: 0.28rem 0.62rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);
		text-decoration: none;
		font: 500 var(--text-xs) / 1.2 var(--font-sans);
		font-variant-numeric: tabular-nums;

		&.num-btn {
			min-inline-size: 30px;
			padding-inline: 0.45rem;
		}

		&:hover:not(.is-disabled):not([aria-current='page']) {
			border-color: var(--ink);
		}

		&[aria-current='page'] {
			background: var(--ink);
			border-color: var(--ink);
			color: var(--bg);
		}

		&.is-disabled {
			color: var(--ink-faint);
			border-color: var(--line);
			background: transparent;
			cursor: default;
		}

		&.page-all {
			margin-inline-start: var(--space-2);
		}

		&:focus-visible {
			outline: 2px solid var(--accent);
			outline-offset: 2px;
		}
	}

	.page-gap {
		padding-inline: 0.25rem;
		color: var(--ink-faint);
		font-size: var(--text-xs);
	}

	@media (max-width: 960px) {
		.rev-expanded.has-specimen {
			grid-template-columns: 1fr;
		}

		.specimen {
			position: static;
		}
	}

	@media (max-width: 860px) {
		.metrics-grid {
			grid-template-columns: 1fr;
		}

		.bench-panel {
			border-inline-start: 0;
			border-block-start: 1px solid var(--line);
			padding-inline-start: 0;
			padding-block-start: var(--space-5);
		}

		.ledger-head {
			display: none;
		}

		.rev-grid {
			grid-template-columns: minmax(0, 1fr) auto;
		}

		.rev-seal {
			grid-column: 1 / -1;
			order: 2;
		}

		.rev-metric {
			justify-items: start;
			text-align: start;
		}
	}

	@media (max-width: 640px) {
		.stat-band {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.milestone {
			padding-inline: var(--space-3);
		}

		.rev-expanded {
			padding: var(--space-3);
		}

		.ledger-foot {
			padding-inline: var(--space-3);
		}

		.page-btn.page-all {
			margin-inline-start: 0;
		}
	}

	.pkg-scope-bar {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-block-start: var(--space-4);
	}
	.pkg-scope-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.28rem 0.65rem;
		border: 1px solid var(--line-strong);
		border-radius: 6px;
		background: var(--bg);
		color: var(--ink);
		font-family: var(--font-mono);
		font-size: 0.8rem;
		font-weight: 600;

		& em {
			font-style: normal;
			font-size: 0.72rem;
			color: var(--ink-mute);
		}

		&:hover {
			border-color: var(--accent);
			color: var(--accent);
			text-decoration: none;
		}

		&.current {
			background: var(--mark);
			color: var(--mark-ink);
			border-color: var(--accent);

			& em {
				color: var(--mark-ink);
			}
		}
	}
</style>
