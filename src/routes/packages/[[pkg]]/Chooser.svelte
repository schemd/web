<script lang="ts">
	/** Start from the task. Names and registries come after. */
	import type { PageData } from './$types';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import { FORMATS, PACKAGES, packageEntry } from '#lib/packages/catalog.ts';
	import Command from '../Command.svelte';
	import { installCommand } from '../install.ts';
	import { picked } from '../manager.svelte.ts';
	const { t, href } = useLanguage();
	let { data }: { data: PageData } = $props();

	const chosen = $derived(packageEntry(data.chosen)!);
	const version = (slug: string) =>
		data.ecosystemPackages.find((item) => item.slug === slug)?.latest;
	const size = (slug: string) => data.published.find((item) => item.slug === slug)?.unpackedSize;
	const slugOf = (name: string) => PACKAGES.find((entry) => entry.name === name)!.slug;
</script>

<header class="phead">
	<h1>{t('What do you want to do?')}</h1>
	<p class="lead">
		{t('Pick a task to see the package, how to install it and one call that does it.')}
	</p>
</header>

<div class="chooser">
	<nav class="tasks" aria-label={t('Tasks')} data-sveltekit-reset="false">
		{#each PACKAGES as entry (entry.slug)}
			<a
				href={href('/packages?tool=' + entry.slug)}
				aria-current={entry === chosen ? 'true' : undefined}
			>
				<b>{t(entry.task)}</b>
				<span>{entry.name}</span>
			</a>
		{/each}
	</nav>
	<section class="chosen" aria-live="polite" aria-label={chosen.name}>
		<h2>{chosen.name}</h2>
		<p>{t(chosen.lead)}</p>
		{#if chosen.registry === 'npm'}
			<Command
				bind:manager={picked.manager}
				text={installCommand(chosen.slug, chosen.name, version(chosen.slug), picked.manager)}
			/>
		{:else}
			<Command
				text={installCommand(chosen.slug, chosen.name, version(chosen.slug), picked.manager)}
			/>
		{/if}
		{#if data.call}
			<Command
				text={data.call.text}
				language={data.call.language}
				label={t('One call to {0}', [chosen.name])}
			/>
		{/if}
		<a class="btn primary" href={href(packageHref(chosen.slug))}>
			{t('Open {0}', [chosen.name])}
		</a>
	</section>
</div>

<h2>{t('What reads and writes what')}</h2>
<div class="scroll">
	<table>
		<thead>
			<tr>
				<th scope="col">{t('Format')}</th>
				<th scope="col">{t('To read it')}</th>
				<th scope="col">{t('To write it')}</th>
			</tr>
		</thead>
		<tbody>
			{#each FORMATS as row (row.name)}
				<tr>
					<th scope="row">{t(row.name)}</th>
					{#each [[row.reads, 'Not read'], [row.writes, 'Not written']] as const as [names, none] (none)}
						<td>
							{#each names as name (name)}
								<a href={href(packageHref(slugOf(name)))}>{name}</a>
							{:else}<span class="none">{t(none)}</span>{/each}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<h2>{t('All of them')}</h2>
<div class="scroll">
	<table>
		<thead>
			<tr>
				<th scope="col">{t('Package')}</th>
				<th scope="col">{t('For')}</th>
				<th scope="col">{t('Version')}</th>
				<th scope="col">{t('Unpacked size')}</th>
			</tr>
		</thead>
		<tbody>
			{#each PACKAGES as entry (entry.slug)}
				{@const bytes = size(entry.slug)}
				<tr>
					<th scope="row"><a href={href(packageHref(entry.slug))}>{entry.name}</a></th>
					<td>{t(entry.task)}</td>
					<td>{version(entry.slug) ?? ''}, {entry.registry}</td>
					<td class="tabular">{bytes ? (bytes / 1024).toFixed(0) + ' KiB' : t('Not listed')}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.chooser {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
		gap: 28px;
		align-items: start;
	}
	.tasks {
		display: grid;
		gap: 2px;
	}
	.tasks a {
		display: grid;
		gap: 1px;
		padding: 9px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);
		line-height: 1.35;

		&:hover {
			background: var(--control-hover);
			text-decoration: none;
		}
		&[aria-current] {
			background: var(--accent);
			color: var(--accent-ink);
		}
	}
	.tasks b {
		font-weight: 600;
	}
	.tasks span {
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.tasks a:is(:hover, [aria-current]) span {
		color: inherit;
	}
	.chosen {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		justify-items: start;

		& > :global(.command) {
			inline-size: 100%;
		}
		& :is(h2, p) {
			margin: 0;
		}
		& p {
			max-inline-size: 64ch;
			color: var(--ink-mute);
		}
	}
	h2 {
		margin: 48px 0 12px;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		inline-size: 100%;
		min-inline-size: 460px;
		border-collapse: separate;
		border-spacing: 0 2px;
	}
	:is(td, th) {
		padding: 9px 14px;
		background: var(--bg-panel);
		text-align: start;
		vertical-align: baseline;
	}
	thead th {
		padding-block: 0 4px;
		background: none;
		font-size: var(--text-sm);
		font-weight: 600;
		color: var(--ink-mute);
	}
	td a {
		margin-inline-end: 14px;
	}
	.none {
		color: var(--ink-mute);
	}
	@media (max-width: 819px) {
		.chooser {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
