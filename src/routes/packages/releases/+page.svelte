<script lang="ts">
	import type { PageProps } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import { goto } from '$app/navigation';
	const { t, href, locale } = useLanguage();
	let { data }: PageProps = $props();
	const base = $derived('/packages/releases?pkg=' + data.slug);
	const older = $derived(data.versions.slice(data.versions.indexOf(data.target) + 1));
	const peersChanged = $derived(
		!!data.previous &&
			data.peers.some((p) => p.from?.range !== p.to?.range || p.from?.optional !== p.to?.optional)
	);
	const prevMinor = $derived.by(() => {
		if (!data.target) return undefined;
		const curMinor = data.target.split('.').slice(0, 2).join('.');
		return older.find((v) => v.split('.').slice(0, 2).join('.') !== curMinor);
	});
	const advice = $derived(
		data.slug === 'core'
			? t(
					'Recompile saved drawings and compare SVG and netlist snapshots before replacing the compiler.'
				)
			: data.slug === 'json'
				? t(
						'Validate stored documents against the schema, then round-trip one through schemd and compare connections.'
					)
				: data.slug === 'layout'
					? t('Reflow a saved drawing and check connected pins, label spacing and sheet size.')
					: data.slug === 'mcp'
						? t(
								'Restart the MCP client, refresh its tool list and run schemd_compile on a known example.'
							)
						: t('Run a representative example with the pinned dependencies before deployment.')
	);
</script>

<Seo
	title={data.name + ' · ' + t('Releases')}
	description={t('Compare releases, review changes and plan an upgrade.')}
/>
<article class="page suite">
	<header class="head">
		<div>
			<h1>{t('Releases')}</h1>
			<p>{t('Compare releases, review changes and plan an upgrade.')}</p>
		</div>
		<a href={href(packageHref(data.slug))}>{data.name} ↗</a>
	</header>
	<nav aria-label={t('Packages')}>
		{#each data.packages as pkg}<a
				href={href('/packages/releases?pkg=' + pkg.slug)}
				aria-current={data.slug === pkg.slug ? 'page' : undefined}
			>
				{pkg.slug} <small>{pkg.latest ? 'v' + pkg.latest : t('Preview')}</small>
			</a>{/each}
	</nav>
	{#if data.target}
		<div class="split">
			<section class="panel">
				<div class="line highlight">
					{#if older.length}
						<label>
							{t('From')}
							<select
								value={data.previous}
								onchange={(e) =>
									goto(href(base + '&to=' + data.target + '&from=' + e.currentTarget.value), {
										reset: false
									})}
							>
								{#each older as version}<option value={version}>v{version}</option>{/each}
							</select>
						</label>
						<span aria-hidden="true">→</span>
						{#if prevMinor && prevMinor !== data.previous}
							<a class="mono" href={href(base + '&to=' + data.target + '&from=' + prevMinor)}>
								{t('Prev minor')} (v{prevMinor})
							</a>
						{/if}
					{:else}<b>{t('First release')}</b>{/if}
					<label>
						{t('Release')}
						<select
							value={data.target}
							onchange={(e) =>
								goto(href(base + '&to=' + e.currentTarget.value), {
									reset: false
								})}
						>
							{#each data.versions as version}<option value={version}>v{version}</option>{/each}
						</select>
					</label>
				</div>
				<div class="pad">
					{#each data.notes as note, i (note.version)}
						<div class="note">
							<div class="row">
								<h2>v{note.version}</h2>
								<time class="muted mono">
									{note.date}
								</time>{#if data.installed === note.version}<span class="badge">
										{t('On this site')}
									</span>{/if}
								{#if data.slug === 'core'}
									<a
										class="muted"
										href={href(
											'/docs/' + note.version.split('.').slice(0, 2).join('.') + '/overview'
										)}
									>
										{t('Docs')}
									</a>
									<a class="muted" href={href('/playground/' + note.version)}>
										{t('Playground')}
									</a>
								{/if}
							</div>
							{#if note.summary}
								<p>{note.summary}</p>
								{#if note.html}<details open={i === 0}>
										<summary>{t('Release notes')}</summary>
										<!-- svelte-ignore a11y_no_noninteractive_tabindex (Keyboard scrolling for long release notes.) -->
										<div class="prose" tabindex="0">
											<!-- eslint-disable-next-line svelte/no-at-html-tags -- Same restricted release renderer as /changelog. -->
											{@html note.html}
										</div>
									</details>{/if}
							{:else}<a href={data.repo + '/tree/v' + note.version}>
									{t('Source on GitHub')} ↗
								</a>{/if}
						</div>
					{/each}
					{#if data.slug === 'core'}<a
							href={href(
								'/changelog' +
									(data.previous ? '?from=' + data.previous + '&to=' + data.target : '')
							)}
						>
							{t('Full compiler changelog')} →
						</a>{/if}
				</div>
			</section>
			<div class="stack">
				<section class="panel stack pad">
					<h2>{data.previous ? t('Upgrade guide') : t('First install')}</h2>
					{#if data.previous}
						<div class="row risk-strip">
							{#if data.slug === 'core'}
								<span class="pill" class:warn={data.drawingChanges.length > 0}>
									{data.drawingChanges.length > 0 ? t('SVG changed') : t('Byte-identical SVG')}
								</span>
							{/if}
							<span class="pill" class:warn={peersChanged}>
								{peersChanged ? t('Peers changed') : t('Peers unchanged')}
							</span>
							{#if data.sizeDelta !== undefined}
								<span class="pill mono">
									{data.sizeDelta > 0 ? '+' : ''}{(data.sizeDelta / 1024).toFixed(1)} KiB
								</span>
							{/if}
						</div>
					{/if}
					{#if data.sizeDelta !== undefined}<span class="mono">
							{data.sizeDelta > 0 ? '+' : ''}{(data.sizeDelta / 1024).toFixed(1)} KiB · {t(
								'Unpacked size change'
							)}
						</span>{/if}
					{#if data.drawingChanges.length && data.previous}<div class="row">
							<strong>
								{t('SVG output changed in {0}', [data.drawingChanges.join(', ')])}
							</strong>
							<a href={href('/diff/' + data.target)}>{t('Visual diff')} ↗</a>
						</div>{/if}
					{#each data.peers as p}
						<div class="row">
							<code>{p.name}</code>
							{#if data.previous && (p.from?.range !== p.to?.range || p.from?.optional !== p.to?.optional)}<s>
									{p.from?.range ?? '—'}
									{p.from?.optional ? t('Optional') : ''}
								</s> →{/if}
							<b>{p.to?.range ?? '—'} {p.to?.optional ? t('Optional') : ''}</b>
						</div>
					{/each}
					<p>{advice}</p>
					<a
						class="btn btn-solid"
						href={href(
							'/packages/compatibility?pkg=' + data.slug + '&' + data.slug + '=' + data.target
						)}
					>
						{t('Check versions')} →
					</a>
				</section>
				<section class="panel pad stack">
					<h2>{t('npm downloads')}</h2>
					{#if data.points.length}
						<div class="row">
							<strong class="total">
								{data.total.toLocaleString(locale() === 'es' ? 'es-ES' : 'en-US')}
							</strong><span class="muted mono">
								{data.points[0]?.label} — {data.points.at(-1)?.label}
							</span>
						</div>
						<TimeSeries
							points={data.points}
							height={150}
							summary={t('Daily downloads for {0}', [data.name])}
							unit={t('Downloads')}
							axisLabel={t('Day')}
						/>
					{:else}<p class="muted">{t('Download history is unavailable.')}</p>{/if}
					{#if data.slug === 'core'}<a href={href('/downloads')}>{t('Install telemetry')} →</a>{/if}
				</section>
			</div>
		</div>
	{:else}
		<section class="panel stack pad">
			<h2>{data.name}</h2>
			<p>{t('No stable npm release yet.')}</p>
			<a href={data.repo}>GitHub ↗</a>
		</section>
	{/if}
</article>

<style>
	nav {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
		margin-bottom: 1.4rem;
	}
	.suite nav a {
		display: flex;
		flex: 1;
		align-items: center;
		justify-content: space-between;
		gap: 0.65rem;
		padding: 0.9rem 1rem;
		white-space: nowrap;
		border: var(--rule);
		border-radius: 8px;
		font: 600 1rem var(--font-mono);
		color: var(--ink);
	}
	nav small {
		font-weight: 400;
		font-size: 0.77rem;
	}
	.suite nav a[aria-current] {
		background: var(--accent);
		color: var(--accent-ink);
		border-color: var(--accent);
	}
	label {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.note {
		padding-left: 1.4rem;
		border-left: 2px solid var(--line);
		position: relative;
		padding-bottom: 1.5rem;
	}
	.note:before {
		content: '';
		position: absolute;
		top: 0.45rem;
		left: -7px;
		width: 12px;
		height: 12px;
		background: var(--accent);
		border: 2px solid var(--bg);
		border-radius: 50%;
	}
	.note p {
		margin-top: 0.8rem;
		line-height: 1.65;
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.badge {
		background: var(--mark);
		color: var(--mark-ink);
		border-radius: 4px;
		padding: 0.1rem 0.4rem;
		font-size: 0.8rem;
	}
	summary {
		cursor: pointer;
		margin-top: 0.65rem;
		color: var(--accent);
	}
	.total {
		font-size: 1.85rem;
		letter-spacing: -0.05em;
	}
	@media (max-width: 500px) {
		.line label {
			flex-direction: column;
			align-items: start;
		}
		.suite nav a {
			font-size: 0.85rem;
			padding: 0.55rem;
		}
	}
	.note .prose {
		font-size: 0.95rem;
		overflow: auto;
		max-height: 28rem;
		padding-right: 0.75rem;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		font-size: 0.78rem;
		font-weight: 600;
		background: var(--tint);
		color: var(--accent);
		border: 1px solid color-mix(in srgb, var(--accent) 28%, transparent);
	}
	.pill.warn {
		background: color-mix(in srgb, var(--danger) 10%, var(--bg));
		color: var(--danger);
		border-color: color-mix(in srgb, var(--danger) 30%, transparent);
	}
</style>
