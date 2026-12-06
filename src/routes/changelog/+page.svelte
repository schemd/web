<script lang="ts">
	import { browser } from '$app/env';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import type { PageProps } from './$types';
	import type { CorpusStatus, EnrichedRelease } from './+page.server';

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

	/* ---------- Interactive filters, range inspector & chart state ---------- */
	type ChartMetric = 'size' | 'files';
	type FilterMode = 'all' | 'minor' | 'changed';

	let metric = $state<ChartMetric>('size');
	let filter = $state<FilterMode>('all');
	let fromVersion = $state<string | undefined>(undefined);
	let toVersion = $state<string | undefined>(undefined);
	let highlighted = $state<string | null>(null);
	let copiedCmd = $state(false);

	const selectedFrom = $derived(fromVersion ?? data.initialFrom);
	const selectedTo = $derived(toVersion ?? data.initialTo);

	const chronological = $derived([...data.releases].reverse());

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
		const v14 = data.releases.find((release) => release.version === '1.4.0');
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

	/* ---------- Upgrade Range Inspector (From vX -> To vY) ---------- */
	const upgradeRange = $derived.by(() => {
		if (!selectedFrom || !selectedTo || selectedFrom === selectedTo) return null;
		const a = chronological.findIndex((release) => release.version === selectedFrom);
		const b = chronological.findIndex((release) => release.version === selectedTo);
		if (a < 0 || b < 0) return null;
		const lo = Math.min(a, b);
		const hi = Math.max(a, b);
		const older = chronological[lo]!;
		const newer = chronological[hi]!;
		const span = chronological.slice(lo + 1, hi + 1);
		const drawingChanges = span.filter((release) => release.corpus === 'changed');
		const sizeDelta =
			older.unpackedSize !== undefined && newer.unpackedSize !== undefined
				? newer.unpackedSize - older.unpackedSize
				: undefined;
		const fileDelta =
			older.fileCount !== undefined && newer.fileCount !== undefined
				? newer.fileCount - older.fileCount
				: undefined;
		return {
			from: older.version,
			to: newer.version,
			count: span.length,
			versions: new Set(chronological.slice(lo, hi + 1).map((release) => release.version)),
			drawingChanges,
			sizeDelta,
			fileDelta
		};
	});

	const highlightRange = $derived.by<readonly [number, number] | null>(() => {
		if (!upgradeRange) return null;
		const start = chartPoints.findIndex((point) => point.version === upgradeRange.from);
		const end = chartPoints.findIndex((point) => point.version === upgradeRange.to);
		if (start < 0 || end < 0) return null;
		return [start, end];
	});

	const counts = $derived({
		all: data.releases.length,
		minor: data.releases.filter((release) => release.kind === 'major' || release.kind === 'minor')
			.length,
		changed: data.releases.filter((release) => release.corpus === 'changed').length
	});

	const visibleReleases = $derived(
		data.releases.filter((release) => {
			if (upgradeRange && !upgradeRange.versions.has(release.version)) return false;
			if (filter === 'minor') return release.kind === 'major' || release.kind === 'minor';
			if (filter === 'changed') return release.corpus === 'changed';
			return true;
		})
	);

	function jumpToRelease(label: string): void {
		const version = label.replace(/^v/, '');
		if (filter !== 'all' && !visibleReleases.some((release) => release.version === version)) {
			filter = 'all';
		}
		if (upgradeRange && !upgradeRange.versions.has(version)) {
			fromVersion = '';
			toVersion = '';
		}
		highlighted = version;
		if (!browser) return;
		queueMicrotask(() => {
			const row = document.getElementById(`rev-${version}`);
			if (!row) return;
			const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			row.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
			const details = row.querySelector<HTMLDetailsElement>('details.rev-details');
			if (details) details.open = true;
		});
	}

	function clearRange(): void {
		fromVersion = '';
		toVersion = '';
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

	function formatDate(release: EnrichedRelease): string {
		if (release.publishedAt.startsWith('1970')) {
			return release.released ? t('Publish date not in the seed') : t('Publication not confirmed');
		}
		return dateFormat.format(new Date(release.publishedAt));
	}

	const taggedRelease = $derived(
		data.releases.find((release) => release.version === data.latest && release.released)
	);

	const stats = $derived([
		{ label: data.live ? t('npm latest') : t('seed default'), value: `v${data.latest}` },
		{ label: t('installed engine'), value: `v${data.benchmark.version}` },
		{ label: t('releases tracked'), value: formatCount(data.releases.length) },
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
			<div class="segmented" role="group" aria-label={t('Filter releases')}>
				<button type="button" aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>
					{t('All')} ({counts.all})
				</button>
				<button type="button" aria-pressed={filter === 'minor'} onclick={() => (filter = 'minor')}>
					{t('Minor & major')} ({counts.minor})
				</button>
				<button
					type="button"
					aria-pressed={filter === 'changed'}
					onclick={() => (filter = 'changed')}
				>
					{t('Drawing changes')} ({counts.changed})
				</button>
			</div>

			<div class="range-pickers">
				<label class="picker">
					<span class="microlabel">{t('Upgrade from')}</span>
					<select
						aria-label={t('Upgrade from version')}
						value={selectedFrom}
						onchange={(event) => {
							fromVersion = event.currentTarget.value;
							if (!selectedTo && fromVersion) toVersion = data.latest;
						}}
					>
						<option value="">{t('Any')}</option>
						{#each data.releases as release (release.version)}
							<option value={release.version}>v{release.version}</option>
						{/each}
					</select>
				</label>
				<span class="range-arrow" aria-hidden="true">→</span>
				<label class="picker">
					<span class="microlabel">{t('To')}</span>
					<select
						aria-label={t('Upgrade to version')}
						value={selectedTo}
						onchange={(event) => {
							toVersion = event.currentTarget.value;
						}}
					>
						<option value="">{t('Latest')}</option>
						{#each data.releases as release (release.version)}
							<option value={release.version}>v{release.version}</option>
						{/each}
					</select>
				</label>
				{#if upgradeRange}
					<button type="button" class="clear-btn" onclick={clearRange}>{t('Clear')}</button>
				{/if}
			</div>
		</div>

		{#if upgradeRange}
			<div class="range-summary" role="status" aria-live="polite">
				<div class="range-facts">
					<strong>v{upgradeRange.from} → v{upgradeRange.to}</strong>
					<span class="tabular">
						{t('{0} releases', [String(upgradeRange.count)])}
					</span>
					{#if formatSignedBytes(upgradeRange.sizeDelta)}
						<span
							class="delta-chip"
							class:shrink={(upgradeRange.sizeDelta ?? 0) < 0}
							class:grow={(upgradeRange.sizeDelta ?? 0) > 0}
						>
							{formatSignedBytes(upgradeRange.sizeDelta)}
						</span>
					{/if}
					{#if formatSignedCount(upgradeRange.fileDelta)}
						<span class="delta-chip">
							{formatSignedCount(upgradeRange.fileDelta)}
							{t('files')}
						</span>
					{/if}
					{#if upgradeRange.drawingChanges.length === 0}
						<span class="seal seal-identical">{t('Stored SVGs stay byte-identical')}</span>
					{:else}
						<span class="seal seal-changed">
							{t('Drawing updates in')}
							{upgradeRange.drawingChanges.map((item) => `v${item.version}`).join(', ')}
						</span>
					{/if}
				</div>
				<div class="range-actions">
					<button type="button" class="cmd-btn" onclick={() => copyInstall(upgradeRange.to)}>
						<code>npm i @schemd/core@{upgradeRange.to}</code>
						<span>{copiedCmd ? t('Copied') : t('Copy')}</span>
					</button>
					<a class="diff-link" href={href(`/diff/${upgradeRange.to}`)}>{t('Compare in diff')}</a>
				</div>
			</div>
		{/if}
	</section>

	<section class="ledger plate" aria-label={t('Release history')}>
		<div class="ledger-head microlabel" aria-hidden="true">
			<span>{t('Bus')}</span>
			<span>{t('Revision')}</span>
			<span>{t('Corpus')}</span>
			<span class="num">{t('Install')}</span>
			<span class="num">{t('Files')}</span>
		</div>

		<ol class="timeline">
			{#each visibleReleases as release (release.version)}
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

						{#if release.hasMoreNotes || release.specimen}
							<details class="rev-details" open={release.version === data.latest}>
								<summary class="microlabel">
									{release.specimen
										? t('Full notes & compiled specimen')
										: t('Read full release notes')}
								</summary>
								<div class="rev-expanded" class:has-specimen={Boolean(release.specimen)}>
									{#if release.notes}
										<p class="notes">{release.notes}</p>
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

		& button {
			appearance: none;
			border: 0;
			border-inline-end: 1px solid var(--line);
			background: transparent;
			color: var(--ink-mute);
			font: 500 var(--text-xs) / 1.2 var(--font-sans);
			font-variant-numeric: tabular-nums;
			padding: 0.42rem 0.72rem;
			cursor: pointer;

			&:last-child {
				border-inline-end: 0;
			}

			&[aria-pressed='true'] {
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
		background: var(--bg-inset);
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
		appearance: none;
		border: 1px solid var(--line-strong);
		background: transparent;
		color: var(--ink-mute);
		border-radius: var(--radius-sm);
		font: 500 var(--text-xs) / 1.2 var(--font-sans);
		padding: 0.38rem 0.6rem;
		cursor: pointer;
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
		overflow: hidden;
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
		scroll-margin-top: 5rem;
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

	.milestone:first-child .bus-cell::before {
		inset-block-start: 24px;
	}

	.milestone:last-child .bus-cell::before {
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
		padding: var(--space-3) var(--space-4);
		background: var(--bg-inset);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		display: grid;
		gap: var(--space-4);

		&.has-specimen {
			grid-template-columns: minmax(0, 1.2fr) minmax(220px, 1fr);
			align-items: start;
		}
	}

	.notes {
		margin: 0;
		color: var(--ink-mute);
		font-size: var(--text-sm);
		line-height: 1.55;
		white-space: pre-line;
	}

	.specimen {
		margin: 0;
		display: grid;
		gap: var(--space-2);

		& figcaption {
			color: var(--ink-faint);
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

		.rev-expanded.has-specimen {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 640px) {
		.stat-band {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.milestone {
			padding-inline: var(--space-3);
		}
	}
</style>
