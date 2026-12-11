<script lang="ts">
	import SheetFrame from '#lib/components/SheetFrame.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PageData } from './$types';

	const { t, href } = useLanguage();
	let { data }: { data: PageData } = $props();

	type Tab = 'ebnf' | 'gbnf' | 'json-schema' | 'math' | 'schemas';
	let tab = $state<Tab>('ebnf');
	let copied = $state('');

	async function copyActive(key: 'ebnf' | 'gbnf' | 'json-schema') {
		await navigator.clipboard?.writeText(data.artifacts[key].text);
		copied = key;
	}
</script>

<Seo
	title={t('Machine grammar · schemd')}
	description={t(
		'Live EBNF, GBNF constrained-decoding grammar, Draft 2020-12 JSON IR schema, diagnostic sub-codes, and all 96 math commands generated directly from @schemd/core/grammar.'
	)}
/>

<article class="gpage">
	<SheetFrame label={t('Machine grammar')}>
		<header class="sheet-head">
			<p class="microlabel">
				<code>@schemd/core/grammar</code> · v{data.engineVersion} · rev {data.grammarVersion}
			</p>
			<h1>{t('Machine grammar')}</h1>
			<p class="lede">
				{t(
					'Generated directly from the installed compiler tables so constrained decoders, editors, and agents stay in sync with the parser.'
				)}
				<a href={href(`/docs/${data.docLine}/machine-interfaces`)}>{t('Read documentation')}</a>.
			</p>
			<div class="links">
				<a href="/api/grammar?format=descriptor">{t('Descriptor JSON')}</a>
				<a href="/llms.txt">llms.txt</a>
				<a href="/llms-full.txt">llms-full.txt</a>
				<a href="/SKILL.md">SKILL.md</a>
			</div>
		</header>
	</SheetFrame>

	<dl class="stats plate">
		<div>
			<dt>{t('Primitives')}</dt>
			<dd>{data.componentCount}</dd>
		</div>
		<div>
			<dt>{t('Math commands')}</dt>
			<dd>{data.mathCommands.length}</dd>
		</div>
		<div>
			<dt>{t('Diagnostic sub-codes')}</dt>
			<dd>{data.subcodes.length}</dd>
		</div>
		<div>
			<dt>{t('Semantic colors')}</dt>
			<dd>{data.colors.length}</dd>
		</div>
	</dl>

	<section class="panel plate" aria-label={t('Grammar artifacts')}>
		<nav class="tabs" aria-label={t('Artifact format')}>
			<button type="button" class:on={tab === 'ebnf'} onclick={() => (tab = 'ebnf')}>EBNF</button>
			<button type="button" class:on={tab === 'gbnf'} onclick={() => (tab = 'gbnf')}>GBNF</button>
			<button type="button" class:on={tab === 'json-schema'} onclick={() => (tab = 'json-schema')}>
				{t('JSON Schema')}
			</button>
			<button type="button" class:on={tab === 'math'} onclick={() => (tab = 'math')}>
				{t('Math symbols')} ({data.mathCommands.length})
			</button>
			<button type="button" class:on={tab === 'schemas'} onclick={() => (tab = 'schemas')}>
				{t('Descriptor')}
			</button>
		</nav>

		{#if tab === 'ebnf' || tab === 'gbnf' || tab === 'json-schema'}
			{@const active = data.artifacts[tab]}
			<div class="bar">
				<span class="microlabel">{active.bytes.toLocaleString('en-US')} B</span>
				<div class="acts">
					<button
						type="button"
						class="btn"
						onclick={() => copyActive(tab as 'ebnf' | 'gbnf' | 'json-schema')}
					>
						{copied === tab ? t('Copied') : t('Copy')}
					</button>
					<a class="btn" href={`/api/grammar?format=${tab}&download=1`}>{t('Download')}</a>
				</div>
			</div>
			<pre class="code"><code>{active.text}</code></pre>
		{:else if tab === 'math'}
			<p class="note">
				{t('Wrappers')}: <code>{data.mathWrappers.map((w) => `\\${w}{...}`).join(', ')}</code> ·
				{t('Escapes')}: <code>{data.mathEscapes.join('  ')}</code>
			</p>
			<div class="mgrid">
				{#each data.mathCommands as item (item.command)}
					<div class="mcell">
						<span class="sym">{item.symbol}</span>
						<code>{item.command}</code>
					</div>
				{/each}
			</div>
		{:else}
			<dl class="desc">
				<div>
					<dt>{t('Fence attributes')}</dt>
					<dd>
						<code>bounds</code> ({data.fence.attributes.bounds.default}, {data.fence.attributes
							.bounds.minBound}–{data.fence.attributes.bounds.maxBound}),
						<code>title</code> (1–{data.fence.attributes.title.maxLength}),
						<code>labels</code> ({data.fence.attributes.labels.values.join(' | ')})
					</dd>
				</div>
				<div>
					<dt>{t('Placement relations')}</dt>
					<dd><code>{data.placement.relations.join(', ')}</code></dd>
				</div>
				<div>
					<dt>{t('Curves & signals')}</dt>
					<dd>
						<code>{data.connection.curves.join(', ')}</code> ·
						<code>{data.connection.signalKinds.join(', ')}</code> ·
						<code>{data.connection.flags.join(', ')}</code>
					</dd>
				</div>
				<div>
					<dt>{t('Markers')}</dt>
					<dd><code>{data.connection.markers.join(', ')}</code></dd>
				</div>
				<div>
					<dt>{t('Semantic colors')}</dt>
					<dd><code>{data.colors.join(', ')}</code></dd>
				</div>
				<div>
					<dt>{t('Diagnostic sub-codes')}</dt>
					<dd><code>{data.subcodes.join(', ')}</code></dd>
				</div>
			</dl>
		{/if}
	</section>
</article>

<style>
	.gpage {
		inline-size: min(100% - 2 * var(--space-4), var(--page-max));
		margin-inline: auto;
		padding-block: var(--space-8) var(--space-16);
		display: grid;
		gap: var(--space-5);
	}
	h1 {
		font-size: var(--text-xl);
		margin: 0 0 var(--space-2);
	}
	.lede,
	.note {
		color: var(--ink-mute);
		max-width: 70ch;
		margin: 0 0 var(--space-3);
	}
	.links,
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		font-family: var(--font-mono);
		font-size: var(--text-xs);
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
		gap: var(--space-4);
		padding: var(--space-4);
		margin: 0;
	}
	.stats dt,
	.desc dt {
		font-size: var(--text-2xs);
		color: var(--ink-faint);
	}
	.stats dd {
		margin: 0;
		font-size: var(--text-lg);
		font-variant-numeric: tabular-nums;
	}
	.panel {
		overflow: hidden;
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		border-bottom: 1px solid var(--line-strong);
		background: var(--bg-panel);
	}
	.tabs button {
		padding: var(--space-3) var(--space-4);
		background: none;
		border: 0;
		border-bottom: 2px solid transparent;
		color: var(--ink-mute);
		font-family: var(--font-label);
		font-size: var(--text-xs);
		cursor: pointer;
	}
	.tabs button.on {
		color: var(--ink);
		border-bottom-color: var(--accent);
	}
	.bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--line);
	}
	.btn {
		padding: 0.2rem 0.6rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);
		text-decoration: none;
		cursor: pointer;
	}
	.code {
		margin: 0;
		padding: var(--space-4);
		max-height: 65vh;
		overflow: auto;
		font-family: var(--font-mono);
		font-size: var(--text-2xs);
		background: var(--bg-inset);
	}
	.note,
	.mgrid,
	.desc {
		padding: var(--space-4);
	}
	.note {
		padding-bottom: 0;
	}
	.mgrid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: var(--space-2);
	}
	.mcell {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: var(--space-2);
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		font-size: var(--text-xs);
	}
	.sym {
		font-size: var(--text-md);
		min-width: 1.8ch;
		text-align: center;
	}
	.desc {
		display: grid;
		gap: var(--space-3);
		margin: 0;
	}
	.desc dd {
		margin: var(--space-1) 0 0;
		font-size: var(--text-xs);
		color: var(--ink-mute);
	}
</style>
