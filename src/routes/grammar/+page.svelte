<script lang="ts">
	import Copy from '#lib/components/Copy.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';

	import Seo from '#lib/components/Seo.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PageData } from './$types';

	const { t, href } = useLanguage();
	let { data }: { data: PageData } = $props();

	type Tab = 'ebnf' | 'gbnf' | 'json-schema' | 'math' | 'schemas';
	let tab = $state<Tab>('ebnf');
	let query = $state('');
</script>

<Seo
	title={t('Machine grammar · schemd')}
	description={t(
		'Live EBNF, GBNF constrained-decoding grammar, Draft 2020-12 JSON IR schema, diagnostic sub-codes, and all 96 math commands generated directly from @schemd/core/grammar.'
	)}
/>

<article class="desk">
	<header class="desk-title">
		<h1>{t('Machine grammar')}</h1>
		<span class="desk-count">@schemd/core {data.engineVersion} · {data.grammarVersion}</span>
	</header>
	<div class="links">
		<a href={href(`/docs/${data.docLine}/machine-interfaces`)}>{t('Read documentation')}</a>
		<a href="/api/grammar?format=descriptor">{t('Descriptor JSON')}</a>
		<a href="/llms.txt">llms.txt</a>
		<a href="/llms-full.txt">llms-full.txt</a>
		<a href="/SKILL.md">SKILL.md</a>
	</div>
	<dl class="stat-band">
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
		<nav class="selector-tabs" aria-label={t('Artifact format')}>
			{#each ['ebnf', 'gbnf', 'json-schema', 'math', 'schemas'] as id, i}
				<button type="button" aria-pressed={tab === id} onclick={() => (tab = id as Tab)}>
					{['EBNF', 'GBNF', t('JSON Schema'), t('Math symbols'), t('Descriptor')][i]}
				</button>
			{/each}
		</nav>
		{#if tab === 'ebnf' || tab === 'gbnf' || tab === 'json-schema'}
			{@const active = data.artifacts[tab]}
			<div class="bar">
				<span class="microlabel">{active.bytes.toLocaleString('en-US')} B</span>
				<div class="acts">
					<Copy text={active.text} /><a class="btn" href={`/api/grammar?format=${tab}&download=1`}>
						{t('Download')}
					</a>
				</div>
			</div>
			<div class="code">
				<CodeEditor
					compact
					readonly
					language={tab === 'json-schema' ? 'json' : 'plain'}
					value={active.text}
					ariaLabel={tab}
				/>
			</div>
		{:else if tab === 'math'}
			<input
				class="desk-search"
				type="search"
				bind:value={query}
				aria-label={t('Search symbols')}
				placeholder={t('Search symbols')}
			/>
			<p class="note">
				{t('Wrappers')}: <code>{data.mathWrappers.map((w) => `\\${w}{...}`).join(', ')}</code> ·
				{t('Escapes')}: <code>{data.mathEscapes.join('  ')}</code>
			</p>
			<div class="mgrid">
				{#each data.mathCommands.filter((item) => (item.command + item.symbol)
						.toLowerCase()
						.includes(query.trim().toLowerCase())) as item (item.command)}
					<div class="mcell">
						<span class="sym">{item.symbol}</span>
						<code>{item.command}</code>
					</div>
				{:else}<button class="btn" onclick={() => (query = '')}>{t('Reset filters')}</button>{/each}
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
	.links,
	.bar,
	.acts {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
		font-size: 0.87rem;
	}
	.bar {
		justify-content: space-between;
		padding: 8px 12px;
	}
	.selector-tabs {
		padding: 8px;
		border-bottom: 1px solid var(--line);
	}
	.desk-search {
		margin: 14px;
		max-width: calc(100% - 28px);
	}
	.note,
	.desc dt {
		font-size: 0.85rem;
	}
	.panel {
		overflow: hidden;
	}
	.code {
		height: clamp(18rem, 58vh, 42rem);
		min-width: 0;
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
