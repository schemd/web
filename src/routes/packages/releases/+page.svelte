<script lang="ts">
	import type { PageProps } from './$types';
	import { INTL_LOCALE, useLanguage } from '#lib/i18n/index.ts';
	import Seo from '#lib/components/Seo.svelte';
	import TimeSeries from '#lib/components/charts/TimeSeries.svelte';
	import { goto } from '$app/navigation';
	const { t, href, locale } = useLanguage();
	let { data }: PageProps = $props();
	const crate = $derived(data.registry === 'crates.io');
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
						: data.slug === 'core-rs'
							? t(
									'Compile your drawings with both versions and compare the SVG and the snapshot text.'
								)
							: data.slug === 'spice'
								? t(
										'Export your circuits with both versions and compare the netlists. Import in strict mode to see what a drawing cannot keep.'
									)
								: data.slug === 'kicad'
									? t(
											'Import a saved sheet again and compare its parts and nets with the earlier result.'
										)
									: t(
											'Run a representative example with the pinned dependencies before deployment.'
										)
	);
</script>

<Seo
	title={data.name + ' · ' + t('Releases')}
	description={t('Compare releases, review changes and plan an upgrade.')}
/>
<header class="phead">
	<h1>{t('Releases')}</h1>
	<p class="lead">
		{t('Pick two versions of a package to see what changed and what to check before upgrading.')}
	</p>
</header>
<nav class="seg" aria-label={t('Package release histories')}>
	{#each data.packages as pkg (pkg.slug)}
		<a
			href={href('/packages/releases?pkg=' + pkg.slug)}
			aria-current={data.slug === pkg.slug ? 'page' : undefined}
		>
			{pkg.name}
		</a>
	{/each}
</nav>

{#if data.target}
	<div class="range">
		{#if older.length}
			<label>
				{t('From')}
				<select
					class="field"
					value={data.previous}
					onchange={(event) =>
						goto(href(base + '&to=' + data.target + '&from=' + event.currentTarget.value), {
							reset: false
						})}
				>
					{#each older as version (version)}<option>{version}</option>{/each}
				</select>
			</label>
		{:else}<b>{t('First release')}</b>{/if}
		<label>
			{t('To')}
			<select
				class="field"
				value={data.target}
				onchange={(event) =>
					goto(href(base + '&to=' + event.currentTarget.value), { reset: false })}
			>
				{#each data.versions as version (version)}<option>{version}</option>{/each}
			</select>
		</label>
		{#if prevMinor && prevMinor !== data.previous}
			<a href={href(base + '&to=' + data.target + '&from=' + prevMinor)}>
				{t('Compare with {0}', [prevMinor])}
			</a>
		{/if}
	</div>

	<div class="columns">
		<div>
			{#each data.notes as note, i (note.version)}
				<section class="release">
					<h2>{note.version}</h2>
					<p class="note">
						{note.date}{#if data.installed === note.version}, {t('used on this site')}{/if}
						{#if data.slug === 'core'}
							<a
								href={href('/docs/' + note.version.split('.').slice(0, 2).join('.') + '/overview')}
							>
								{t('Docs')}
							</a>
							<a href={href('/playground/' + note.version)}>{t('Playground')}</a>
						{/if}
					</p>
					{#if note.summary}
						<p class="summary" lang="en">{note.summary}</p>
						{#if note.html}
							<details open={i === 0}>
								<summary>{t('Release notes')}</summary>
								<div class="prose" lang="en">
									<!-- eslint-disable-next-line svelte/no-at-html-tags -- Same restricted release renderer as /changelog. -->
									{@html note.html}
								</div>
							</details>
						{/if}
					{:else}<a href={data.source + note.version}>{t('Source on GitHub')}</a>{/if}
				</section>
			{/each}
			{#if data.slug === 'core'}
				<a
					href={href(
						'/changelog' + (data.previous ? '?from=' + data.previous + '&to=' + data.target : '')
					)}
				>
					{t('Full compiler changelog')}
				</a>
			{/if}
		</div>
		<aside>
			<h2>{data.previous ? t('Before you upgrade') : t('First install')}</h2>
			<dl class="facts">
				{#if data.previous && data.slug === 'core'}
					<dt>{t('Drawings')}</dt>
					<dd>
						{#if data.drawingChanges.length}
							{t('SVG output changed in {0}', [data.drawingChanges.join(', ')])}
							<a href={href('/diff/' + data.target)}>{t('See what moved')}</a>
						{:else}{t('Every compared SVG has the same bytes')}{/if}
					</dd>
				{/if}
				<dt>{crate ? t('Dependencies') : t('Peers')}</dt>
				<dd>
					{#if data.previous}{peersChanged ? t('Changed') : t('Not changed')}{/if}
					{#each data.peers as peer (peer.name)}
						<div>
							{peer.name}
							{#if data.previous && peersChanged && peer.from?.range !== peer.to?.range}
								<s>{peer.from?.range ?? t('none')}</s>
							{/if}
							{peer.to?.range ?? t('none')}{peer.to?.automatic
								? ', ' + t('added by Cargo')
								: peer.to?.optional
									? ', ' + t('optional')
									: ''}
						</div>
					{:else}<div>{t('It has none.')}</div>{/each}
				</dd>
				{#if data.rust.to}
					<dt>{t('Oldest Rust version')}</dt>
					<dd>
						{#if data.previous && data.rust.from !== data.rust.to}
							<s>{data.rust.from ?? t('none')}</s>
						{/if}
						{data.rust.to}
					</dd>
				{/if}
				{#if data.sizeDelta !== undefined}
					<dt>{crate ? t('Download size') : t('Unpacked size')}</dt>
					<dd>
						{data.sizeDelta > 0 ? '+' : ''}{(data.sizeDelta / 1024).toFixed(1)} KiB
					</dd>
				{/if}
				<dt>{t('Check')}</dt>
				<dd>{advice}</dd>
			</dl>
			<a
				class="btn primary"
				href={href(
					'/packages/compatibility?pkg=' + data.slug + '&' + data.slug + '=' + data.target
				)}
			>
				{t('Check versions')}
			</a>
			<h2>{crate ? t('crates.io downloads') : t('npm downloads')}</h2>
			{#if data.points.length}
				<p>
					{t('{0} from {1} to {2}.', [
						data.total.toLocaleString(INTL_LOCALE[locale()]),
						data.points[0]?.label,
						data.points.at(-1)?.label
					])}
				</p>
				<TimeSeries
					points={data.points}
					height={150}
					summary={t('Daily downloads for {0}', [data.name])}
					unit={t('Downloads')}
					axisLabel={t('Day')}
				/>
			{:else}<p>{t('Download history is unavailable.')}</p>{/if}
			{#if data.slug === 'core'}<a href={href('/downloads')}>{t('All downloads')}</a>{/if}
		</aside>
	</div>
{:else}
	<h2>{data.name}</h2>
	<p>{t('No stable release yet.')}</p>
	<a href={data.repo}>GitHub</a>
{/if}

<style>
	.range {
		display: flex;
		flex-wrap: wrap;
		gap: 10px 20px;
		align-items: center;
		margin-block: 18px;
	}
	label {
		display: flex;
		gap: 8px;
		align-items: center;
	}
	.columns {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		gap: 40px;
	}
	.columns > * > :global(h2:first-child),
	.release:first-child h2 {
		margin-block-start: 0 !important;
	}
	.note a {
		margin-inline-start: 12px;
	}
	.summary {
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	summary {
		padding-block: 6px;
		font-weight: 600;
		cursor: pointer;
	}
	@media (max-width: 819px) {
		.columns {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
