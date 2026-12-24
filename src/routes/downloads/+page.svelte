<script lang="ts">
	import { INTL_LOCALE, useLanguage } from '#lib/i18n/index.ts';
	const { t, href, locale } = useLanguage();

	/**
	 * Live install telemetry.
	 *
	 * The page holds one streaming connection open and re-renders whenever the
	 * server pushes a new reading. Nothing here polls, and nothing here fakes
	 * movement: npm settles a day's counts hours after the day closes, so the
	 * numbers step rather than tick, and the header says when it last looked.
	 */
	import { liveDownloads } from './downloads.remote';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import BarSeries from '#lib/components/charts/BarSeries.svelte';

	const stream = liveDownloads();
	const snapshot = $derived(stream.ready ? stream.current : undefined);

	const intlLocale = $derived(INTL_LOCALE[locale()]);
	const clock = $derived(
		new Intl.DateTimeFormat(intlLocale, {
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit',
			hour12: false
		})
	);
	const dayFormat = $derived(
		new Intl.DateTimeFormat(intlLocale, { month: 'short', day: 'numeric' })
	);

	function count(value: number): string {
		return value.toLocaleString(intlLocale);
	}

	function dayLabel(day: string): string {
		return dayFormat.format(new Date(`${day}T00:00:00Z`));
	}

	const peak = $derived(Math.max(1, ...(snapshot?.history ?? []).map((day) => day.downloads)));

	/* The chart components own their own geometry now, so this page only has to
	   say what the data means. The hand-rolled path maths, the label-pitch
	   thinning, and the per-dot `<title>` tooltips all lived here and are gone. */
	const seriesPoints = $derived(
		(snapshot?.history ?? []).map((day) => ({ label: dayLabel(day.day), value: day.downloads }))
	);

	/** Per-release share of the last week, heaviest first. */
	const versionBars = $derived.by(() => {
		const rows = snapshot?.byVersion ?? [];
		const total = rows.reduce((sum, row) => sum + row.downloads, 0) || 1;
		return rows.map((row) => ({
			label: `v${row.version}`,
			value: row.downloads,
			note: t('{0}% of the week', [((row.downloads / total) * 100).toFixed(1)])
		}));
	});
</script>

<Seo
	title={t('Install telemetry · schemd')}
	description={t(
		'Live npm download counts for @schemd/core: daily, weekly, and monthly installs, a 30-day trend, and the share carried by each published release.'
	)}
/>

<header class="phead">
	<h1>{t('Downloads')}</h1>
	<p class="lead">
		{#if snapshot}
			{t(
				'{0} installs of @schemd/core in the last 30 days, {1} in the last week and {2} on the last full day.',
				[count(snapshot.lastMonth), count(snapshot.lastWeek), count(snapshot.lastDay)]
			)}
		{:else}
			{t('How often @schemd/core is installed from npm.')}
		{/if}
	</p>
	<p class="note stream" aria-live="polite">
		{#if !stream.ready}
			{t('Asking npm for the latest count.')}
		{:else if snapshot?.live}
			{t('Checked with npm at {0}. The count updates while this page is open.', [
				clock.format(new Date(snapshot.checkedAt))
			])}
		{:else}
			{t('npm did not answer, so this is the last count it gave.')}
		{/if}
	</p>
</header>

{#if stream.error}
	<p class="bad" role="alert">
		{t('The count could not be read: {0}', [stream.error.message])}
	</p>
{:else if snapshot}
	<section class="trend" aria-labelledby="daily-title">
		<h2 id="daily-title">{t('Installs by day')}</h2>
		<TimeSeries
			points={seriesPoints}
			summary={t('Daily installs of @schemd/core over the last {0} days, peaking at {1} per day.', [
				snapshot.history.length,
				count(peak)
			])}
			format={count}
			unit={t('installs')}
			axisLabel={t('Day')}
		/>
	</section>
	<section class="versions" aria-labelledby="version-title">
		<h2 id="version-title">{t('By version, last week')}</h2>
		{#if versionBars.length > 0}
			<BarSeries
				items={versionBars}
				summary={t('Installs attributed to each published release over the last week.')}
				format={count}
				unit={t('installs')}
			/>
		{:else}
			<p>{t('npm gave no count per version.')}</p>
		{/if}
	</section>
	<p>
		<a href={href('/packages/releases')}>{t('Downloads of the companion packages')}</a>
	</p>
{/if}

<style>
	h2 {
		margin: 40px 0 12px;
	}
	.trend,
	.versions {
		max-inline-size: 1000px;
	}
	.bad {
		color: var(--danger);
	}
</style>
