<script lang="ts">
	/** Versions of the circuit kept in this tab, to compare with the current one or go back to. */
	import type { CompileRequest, DrawingAnalysis } from '#lib/compile-contract.ts';
	import { diffNetlists } from '#lib/diagram-diff.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { projectLayerSvg } from '#lib/plotter-layers.ts';
	import type { Version } from './versions.ts';
	const { t, locale } = useLanguage();
	let {
		versions,
		analysis,
		workspace,
		disabled,
		onkeep,
		onrestore
	}: {
		versions: readonly Version[];
		/** Undefined while the current source does not compile. */
		analysis: DrawingAnalysis | undefined;
		workspace: CompileRequest;
		disabled: boolean;
		onkeep: () => void;
		onrestore: (version: Version) => void;
	} = $props();
	let open = $state<number>();
	const time = (at: number) =>
		new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
	const same = (version: Version) => JSON.stringify(version.settings) === JSON.stringify(workspace);
</script>

<div class="versions">
	<button type="button" class="btn primary" {disabled} onclick={onkeep}>
		{t('Keep this version')}
	</button>
	{#if !versions.length}
		<p>
			{t('Keep a version before a big change, then compare or restore it. Up to eight.')}
		</p>
	{:else}
		<ol>
			{#each [...versions].reverse() as version (version.id)}
				{@const delta =
					analysis &&
					diffNetlists(version.analysis.netlist, analysis.netlist, [
						version.analysis.references,
						analysis.references
					])}
				<li>
					<strong>{version.settings.title}</strong>
					<p>
						{version.opened
							? t('As you opened it, {0}.', [time(version.at)])
							: time(version.at) + '.'}
						{#if same(version)}{t('The same as now.')}
						{:else if !delta}{t('Your source has an error, so this cannot be compared.')}
						{:else if delta.identical}{t('Same connections as now.')}
						{:else}{t('{0} changes since.', [delta.changes.length])}{/if}
					</p>
					<div class="actions">
						<button
							type="button"
							class="btn"
							aria-expanded={open === version.id}
							onclick={() => (open = open === version.id ? undefined : version.id)}
						>
							{t('Compare')}
						</button>
						<button
							type="button"
							class="btn"
							disabled={same(version)}
							onclick={() => onrestore(version)}
						>
							{t('Restore')}
						</button>
					</div>
					{#if open === version.id}
						<div class="drawing">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- compiled @schemd/core SVG output -->
							{@html projectLayerSvg(version.svg, 'version')}
						</div>
						{#if delta?.changes.length}
							<ul>
								{#each delta.changes as change, index (index)}<li>{change.summary}</li>{/each}
							</ul>
						{/if}
					{/if}
				</li>
			{/each}
		</ol>
	{/if}
</div>

<style>
	.versions {
		display: grid;
		align-content: start;
		justify-items: start;
		gap: 12px;
		padding: 4px 14px 14px;
		overflow: auto;
		scrollbar-width: thin;
	}
	p {
		margin: 0;
		color: var(--ink-mute);
	}
	ol {
		display: grid;
		gap: 16px;
		inline-size: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.actions {
		display: flex;
		gap: 6px;
		margin-block-start: 6px;
	}
	.drawing {
		margin-block-start: 8px;
		padding: 8px;
		background: var(--bg);
	}
	.drawing :global(:is(figure, svg)) {
		display: block;
		inline-size: 100%;
		block-size: auto;
		margin: 0;
		padding: 0;
	}
	.drawing :global(figcaption) {
		display: none;
	}
	ul {
		margin: 8px 0 0;
		padding-inline-start: 18px;
		overflow-wrap: anywhere;
	}
</style>
