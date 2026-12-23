<script lang="ts">
	/** What a draft would change, before it changes anything. */
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { ReviewRow } from '#lib/continuity/review.ts';
	const { t } = useLanguage();
	let {
		rows,
		stale,
		ready,
		onapply,
		oncancel,
		oncopy,
		onreview
	}: {
		/** Undefined while there is nothing to compare. */
		rows: readonly ReviewRow[] | undefined;
		stale: boolean;
		ready: boolean;
		onapply: () => void;
		oncancel: () => void;
		oncopy: () => void;
		onreview: () => void;
	} = $props();
	const changed = $derived(rows?.filter((row) => row.changed) ?? []);
	const textOnly = $derived(changed.length === 1 && changed[0]!.name === 'Exact text');
</script>

<section class="draft" class:stale aria-label={t('Draft')}>
	<div role="status">
		{#if stale}
			<p>
				<strong>{t('Your source changed after this draft began.')}</strong>
				{t('Review it against the current source before applying it.')}
			</p>
		{:else}
			<p>
				<strong>{t('Draft.')}</strong>
				{#if !ready}
					{t('Your source is unchanged. Finish the draft to see what applying it would change.')}
				{:else if !rows}
					{t('Your source is unchanged. It does not compile, so the changes cannot be listed.')}
				{:else if !changed.length}
					{t('It describes the same document as your source.')}
				{:else if textOnly}
					{t('Applying it rewrites the source text. The circuit and its layout stay the same.')}
				{:else}
					{t('Applying it changes:')}
					{changed.map((row) => t(row.name)).join(', ')}.
				{/if}
			</p>
		{/if}
	</div>
	{#if ready && changed.some((row) => row.details.length)}
		<details>
			<summary>{t('Show each change')}</summary>
			<dl>
				{#each changed.filter((row) => row.details.length) as row (row.name)}
					<dt>{t(row.name)}</dt>
					<dd>
						<ul>
							{#each row.details.slice(0, 12) as detail, index (index)}<li>{detail}</li>{/each}
							{#if row.details.length > 12}<li>
									{t('{0} more', [row.details.length - 12])}
								</li>{/if}
						</ul>
					</dd>
				{/each}
			</dl>
		</details>
	{/if}
	<div class="actions">
		{#if stale}
			<button type="button" class="btn btn-solid" onclick={onreview}>
				{t('Review against current source')}
			</button>
		{:else}
			<button type="button" class="btn btn-solid" disabled={!ready} onclick={onapply}>
				{t('Apply to source')}
			</button>
		{/if}
		<button type="button" class="btn" onclick={oncancel}>{t('Cancel draft')}</button>
		<button type="button" class="btn" disabled={!ready} onclick={oncopy}>
			{t('Open as copy')}
		</button>
	</div>
</section>

<style>
	.draft {
		flex: none;
		display: grid;
		gap: 0.5rem;
		max-block-size: 45%;
		overflow: auto;
		padding: 0.65rem 0.85rem;
		font-size: var(--text-sm);
		line-height: 1.45;
	}
	.stale {
		background: var(--warn-bg);
	}
	p {
		margin: 0;
		color: var(--ink-mute);
	}
	.stale p,
	strong {
		color: var(--ink);
	}
	summary {
		cursor: pointer;
		font-weight: 600;
	}
	dl {
		margin: 0.5rem 0 0;
	}
	dt {
		font-weight: 600;
	}
	ul {
		margin: 0 0 0.4rem;
		padding-inline-start: 1.1rem;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.actions .btn {
		min-block-size: 2rem;
		padding: 0.3rem 0.65rem;
		font-size: 0.8125rem;
	}
</style>
