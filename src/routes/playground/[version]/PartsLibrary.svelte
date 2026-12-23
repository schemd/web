<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PageData } from './$types';
	import { tick } from 'svelte';
	const { t, href } = useLanguage();
	let {
		data,
		insert,
		query = $bindable(''),
		family = $bindable('')
	}: {
		data: PageData;
		insert: (part: PageData['reference'][number]) => void;
		/** Held by the page, so closing the panel does not lose a search. */
		query?: string;
		family?: string;
	} = $props();
	let expanded = $state('');
	let list: HTMLDivElement;

	const groups = $derived.by(() => {
		const needle = query.trim().toLowerCase();
		return data.families
			.filter((group) => !family || group.family === family)
			.map((group) => ({
				...group,
				kinds: data.reference.filter(
					(entry) =>
						entry.family === group.family &&
						(entry.kind.includes(needle) ||
							entry.pins.some((pin) => pin.toLowerCase().includes(needle)))
				)
			}))
			.filter((group) => group.kinds.length);
	});
	function reset() {
		expanded = '';
		list.scrollTop = 0;
	}
	async function inspect(kind: string, row: HTMLButtonElement) {
		expanded = expanded === kind ? '' : kind;
		if (!expanded) return;
		await tick();
		// Scroll only enough to reveal the details. For a very tall part, keep its name visible.
		const item = row.closest('.item')!;
		(item.clientHeight > list.clientHeight ? row : item).scrollIntoView({ block: 'nearest' });
	}
</script>

<div class="library">
	<div class="filters">
		<label class="search">
			<svg
				viewBox="0 0 20 20"
				width="16"
				height="16"
				fill="none"
				stroke="currentColor"
				stroke-width="1.7"
				aria-hidden="true"
			>
				<circle cx="8.5" cy="8.5" r="5.7" /><path d="M13 13l4.8 4.8" />
			</svg>
			<input
				id="part-search"
				type="search"
				aria-label={t('Filter component kinds')}
				placeholder={t('Filter kind or pin…')}
				bind:value={query}
				oninput={reset}
			/>
		</label>
		<select aria-label={t('Component family')} bind:value={family} onchange={reset}>
			<option value="">{t('All parts')} ({data.reference.length})</option>
			{#each data.families as item}
				<option value={item.family}>{t(item.label)}</option>
			{/each}
		</select>
	</div>
	<div class="catalogue" bind:this={list}>
		{#each groups as group (group.family)}
			<section class="part-group" aria-label={t(group.label)}>
				<h2>{t(group.label)} <span>{group.kinds.length}</span></h2>
				{#each group.kinds as part (part.kind)}
					{@const open = expanded === part.kind}
					<div class="item" class:open>
						<div class="row">
							<button
								class="inspect"
								type="button"
								aria-expanded={open}
								onclick={(e) => inspect(part.kind, e.currentTarget)}
							>
								<svg width="42" height="24" aria-hidden="true">
									<use href={'/parts.svg?v=' + data.engineVersion + '#' + part.kind} />
								</svg>
								<span>{part.kind}</span>
							</button>
							<button
								type="button"
								class="add"
								aria-label={t('Insert {0}', [part.kind])}
								title={t('Insert {0}', [part.kind])}
								onclick={() => insert(part)}
							>
								<svg
									viewBox="0 0 16 16"
									width="16"
									height="16"
									stroke="currentColor"
									stroke-width="1.6"
									stroke-linecap="round"
									aria-hidden="true"
								>
									<path d="M2.5 8h11M8 2.5v11" />
								</svg>
							</button>
						</div>
						{#if open}
							<div class="detail">
								<a href={href('/components/' + part.kind)}>{t('Datasheet')} ↗</a>
								<h3>{t('Pins')}</h3>
								{#if part.pins.length}
									<div class="pins">
										{#each part.pins as pin}<code>{pin}</code>{/each}
									</div>
								{:else}
									<p>{t('No pins; this part is drawn but not wired.')}</p>
								{/if}
								{#if part.options.length}
									<h3>{t('Options')}</h3>
									{#each part.options as option}
										<details>
											<summary><code>{option.name}</code></summary>
											<p>{option.values.length ? option.values.join(', ') : t(option.accepts)}</p>
											{#if option.defaultValue !== undefined}
												<p>{t('Default')} <code>{option.defaultValue}</code></p>
											{/if}
											{#each option.defaultsByType as extra}<p>{t(extra)}</p>{/each}
										</details>
									{/each}
								{/if}
							</div>
						{/if}
					</div>
				{/each}
			</section>
		{:else}
			<div class="empty">
				<p>{t('No kind matches “')}{query}”.</p>
				<button
					type="button"
					class="btn"
					onclick={() => {
						query = '';
						family = '';
					}}
				>
					{t('Reset filters')}
				</button>
			</div>
		{/each}
	</div>
	<a class="templates" href={href('/templates')}>
		{t('Browse templates')} <span aria-hidden="true">↗</span>
	</a>
</div>

<style>
	.library {
		display: grid;
		grid-template-rows: auto minmax(0, 1fr) auto;
		height: 100%;
		min-width: 0;
	}
	.filters {
		padding: 12px 12px 6px;
		display: grid;
		gap: 5px;
		grid-template-columns: minmax(0, 1fr);
	}
	.search {
		display: flex;
		gap: 8px;
		align-items: center;
		background: var(--wash);
		border: 1px solid var(--line);
		border-radius: 7px;
		padding-inline: 9px;
		color: var(--ink-mute);
	}
	.search:focus-within {
		border-color: var(--accent);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 20%, transparent);
	}
	.search svg {
		flex: none;
	}
	.search input {
		height: 36px;
		min-width: 0;
		width: 100%;
		border: 0;
		outline: 0;
		padding: 0;
		background: none;
		color: var(--ink);
		font: inherit;
	}
	.search input::placeholder {
		color: var(--ink-mute);
	}
	select {
		width: 100%;
		min-width: 0;
		background: var(--bg);
		color: var(--ink);
		border: 0;
		padding: 4px 0;
		font-size: 0.84rem;
		font-weight: 600;
		cursor: pointer;
		min-height: 30px;
	}
	.catalogue {
		overflow: auto;
		min-height: 0;
		scrollbar-width: thin;
		overscroll-behavior: contain;
		border-block: 1px solid var(--line);
	}
	h2 {
		margin: 0;
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 6px 14px;
		font-size: 0.78rem;
		letter-spacing: 0.015em;
		font-weight: 600;
		background: var(--wash);
		color: var(--ink-mute);
	}
	h2 span {
		font: 0.75rem var(--font-mono);
	}
	.part-group + .part-group {
		border-top: 1px solid var(--line);
	}
	.item {
		margin: 1px 6px;
		border-radius: 6px;
	}
	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		min-height: 38px;
		gap: 3px;
		padding: 0 4px;
	}
	.item:hover,
	.item:focus-within,
	.open {
		background: var(--wash);
	}
	.open .row {
		background: var(--mark);
		border-radius: var(--radius-sm);
		color: var(--mark-ink);
	}
	.inspect {
		display: flex;
		gap: 9px;
		align-items: center;
		text-align: left;
		align-self: stretch;
		min-width: 0;
		font-size: 0.86rem;
		color: inherit;
		overflow-wrap: anywhere;
	}
	.inspect svg {
		flex: none;
		color: var(--ink-mute);
	}
	.item:is(:hover, :focus-within) .inspect svg {
		color: var(--accent);
	}
	.open .inspect svg,
	.open:is(:hover, :focus-within) .inspect svg {
		color: inherit;
	}
	.add {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		color: var(--ink-mute);
		border-radius: 5px;
	}
	.open .add {
		color: inherit;
	}
	.add:hover,
	.add:focus-visible {
		background: var(--mark);
		color: var(--mark-ink);
	}
	.detail,
	.empty {
		padding: 12px;
		overflow-wrap: anywhere;
		font-size: 0.82rem;
	}
	.detail a {
		float: right;
	}
	h3 {
		margin: 0 0 5px;
		font-size: 0.82rem;
	}
	.detail p {
		margin: 0 0 6px;
		color: var(--ink-mute);
	}
	.pins {
		clear: both;
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		margin: 8px 0 12px;
	}
	.pins code {
		padding: 2px 5px;
		border-radius: 4px;
		background: var(--bg);
		border: 1px solid var(--line);
	}
	details {
		border-top: 1px solid var(--line);
	}
	summary {
		cursor: pointer;
		padding-block: 5px;
		color: var(--ink);
	}
	summary::marker {
		color: var(--ink-mute);
	}
	code {
		font-size: 0.78rem;
	}
	.templates {
		padding: 11px 14px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		font-size: 0.83rem;
		font-weight: 600;
	}
	@media (pointer: coarse) {
		.row {
			min-height: 45px;
		}
		.add {
			width: 40px;
			height: 40px;
		}
	}
</style>
