<script lang="ts">
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	let { data }: PageProps = $props();

	let query = $state('');
	const needle = $derived(query.trim().toLowerCase());
	const families = $derived(
		data.families
			.map((group) => ({
				...group,
				kinds: group.kinds.filter((entry) =>
					[entry.kind, entry.words, ...entry.pinNames].join(' ').toLowerCase().includes(needle)
				)
			}))
			.filter((group) => group.kinds.length)
	);
	const found = $derived(families.reduce((sum, group) => sum + group.kinds.length, 0));
</script>

<Seo
	title={t('Circuit symbols and component reference · schemd')}
	description={t(
		'Datasheets for all {0} schemd component kinds: their options, the values and ranges each accepts, their defaults and their pins, generated from the compiler.',
		[data.total]
	)}
	canonicalPath="/components"
/>

<header class="phead">
	<h1>{t('Parts')}</h1>
	<p class="lead">
		{t('{0} parts in four families. Open one to see its pins and try its options.', [data.total])}
	</p>
</header>
<label class="finder">
	{t('Find a part')}
	<input class="field" type="search" placeholder={t('capacitor, npn, qubit')} bind:value={query} />
</label>
<p class="visually-hidden" role="status">{needle ? t('{0} parts match.', [found]) : ''}</p>

{#each families as group (group.family)}
	<section aria-labelledby={'family-' + group.family}>
		<h2 id={'family-' + group.family}>{t(group.label)}</h2>
		<ul class="ink-only">
			{#each group.kinds as entry (entry.kind)}
				<li>
					<a href={href('/components/' + entry.kind)}>
						<span class="glyph" aria-hidden="true">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiler output -->
							{@html entry.svg}
						</span>
						{entry.kind}
					</a>
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<p>{t('No part matches.')}</p>
	<button type="button" class="btn" onclick={() => (query = '')}>{t('Show all parts')}</button>
{/each}

<style>
	section {
		margin-block-start: 40px;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
		gap: 4px;
		margin: 14px 0 0;
		padding: 0;
		list-style: none;
	}
	li {
		content-visibility: auto;
		contain-intrinsic-size: auto 104px;
	}
	a {
		display: grid;
		justify-items: center;
		align-content: space-between;
		gap: 6px;
		block-size: 100%;
		padding: 12px 4px 10px;
		border-radius: var(--radius-md);
		font-size: var(--text-sm);
		text-align: center;
		color: var(--ink);
		overflow-wrap: anywhere;

		&:hover {
			background: var(--bg);
			text-decoration: none;
		}
	}
	.glyph {
		display: grid;
		place-items: center;
		inline-size: 100%;
		block-size: 58px;
		overflow: hidden;
	}
	.glyph :global(figure) {
		display: grid;
		place-items: center;
		inline-size: 100%;
		margin: 0;
		padding: 0;
	}
	.glyph :global(svg) {
		display: block;
		inline-size: auto;
		max-inline-size: 100%;
		max-block-size: 58px;
	}
	@media (max-width: 480px) {
		ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
