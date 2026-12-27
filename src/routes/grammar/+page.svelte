<script lang="ts">
	import Copy from '#lib/components/Copy.svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';

	import Seo from '#lib/components/Seo.svelte';
	import { INTL_LOCALE, useLanguage } from '#lib/i18n/index.ts';
	import type { PageData } from './$types';

	const { t, href, locale } = useLanguage();
	let { data }: { data: PageData } = $props();

	type Tab = 'ebnf' | 'gbnf' | 'json-schema' | 'math' | 'schemas';
	let tab = $state<Tab>('ebnf');
	let query = $state('');
</script>

<Seo
	title={t('Circuit diagram syntax and grammar · schemd')}
	description={t(
		'Live EBNF, GBNF constrained-decoding grammar, Draft 2020-12 JSON IR schema, diagnostic sub-codes, and all 96 math commands generated directly from @schemd/core/grammar.'
	)}
/>

<article>
	<header class="phead">
		<h1>{t('Machine grammar')}</h1>
		<p class="lead">
			{t(
				'The whole language for a parser, a constrained decoder or a schema check, generated from @schemd/core {0}: {1} parts, {2} maths commands and {3} problem codes.',
				[data.engineVersion, data.componentCount, data.mathCommands.length, data.subcodes.length]
			)}
		</p>
	</header>
	<div class="row">
		<nav class="seg" aria-label={t('Artifact format')}>
			{#each ['ebnf', 'gbnf', 'json-schema', 'math', 'schemas'] as id, i (id)}
				<button type="button" aria-pressed={tab === id} onclick={() => (tab = id as Tab)}>
					{['EBNF', 'GBNF', t('JSON Schema'), t('Maths symbols'), t('Descriptor')][i]}
				</button>
			{/each}
		</nav>
	</div>

	<section class="pane" aria-label={t('Grammar artifacts')}>
		{#if tab === 'ebnf' || tab === 'gbnf' || tab === 'json-schema'}
			{@const active = data.artifacts[tab]}
			<div class="pane-bar">
				<span>{t('{0} bytes', [active.bytes.toLocaleString(INTL_LOCALE[locale()])])}</span>
				<div class="acts">
					<Copy text={active.text} />
					<a class="btn" href={`/api/grammar?format=${tab}&download=1`}>{t('Download')}</a>
				</div>
			</div>
			<div class="code">
				<CodeEditor
					compact
					readonly
					language={tab === 'json-schema' ? 'json' : 'grammar'}
					value={active.text}
					ariaLabel={tab}
				/>
			</div>
		{:else if tab === 'math'}
			<label class="finder">
				{t('Find a symbol')}
				<input class="field" type="search" bind:value={query} />
			</label>
			<p class="note">
				{t('Wrappers')}: <code>{data.mathWrappers.map((w) => `\\${w}{...}`).join(', ')}</code>.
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
				{:else}<button class="btn" onclick={() => (query = '')}>{t('Show all')}</button>{/each}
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
						<code>{data.connection.curves.join(', ')}</code>.
						<code>{data.connection.signalKinds.join(', ')}</code>.
						<code>{data.connection.flags.join(', ')}</code>
					</dd>
				</div>
				<div>
					<dt>{t('Markers')}</dt>
					<dd><code>{data.connection.markers.join(', ')}</code></dd>
				</div>
				<div>
					<dt>{t('Voltages and currents')}</dt>
					<dd>
						{#each data.reference.quantities as quantity (quantity)}
							<code>{quantity} … {data.reference.prepositions[quantity]} A.port -&gt; B.port</code>.
						{/each}
						<code>side</code> ({data.reference.sides.join(' | ')}),
						<code>style</code> ({data.reference.styles.join(' | ')}),
						<code>pos</code> ({data.reference.positions.join(' | ')})
					</dd>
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
	<h2>{t('For language models')}</h2>
	<p class="row">
		<a href="/llms.txt">llms.txt</a>
		<a href="/llms-full.txt">llms-full.txt</a>
		<a href="/SKILL.md">SKILL.md</a>
		<a href="/api/grammar?format=descriptor">{t('Descriptor as JSON')}</a>
		<a href={href(`/docs/${data.docLine}/machine-interfaces`)}>{t('How to use them')}</a>
		<a href={href('/packages/mcp')}>{t('The MCP server')}</a>
	</p>
</article>

<style>
	h2 {
		margin: 40px 0 12px;
	}
	.row,
	.acts {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 8px 18px;
	}
	.acts {
		gap: 6px;
	}
	.row {
		margin-block-end: 10px;
	}
	.code {
		display: flex;
		flex-direction: column;
		block-size: clamp(18rem, 58vh, 42rem);
		min-inline-size: 0;
	}
	.finder {
		padding: 12px 14px;
	}
	.note,
	.mgrid,
	.desc {
		padding: 14px;
		margin: 0;
	}
	.mgrid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
		gap: 2px 14px;
		background: var(--bg);
	}
	.mcell {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 4px 0;
	}
	.sym {
		min-inline-size: 1.8ch;
		font-size: var(--text-lg);
		text-align: center;
	}
	.desc {
		display: grid;
		gap: 14px;
		background: var(--bg);
		overflow-wrap: anywhere;

		& dt {
			font-weight: 600;
		}
		& dd {
			margin: 2px 0 0;
		}
	}
</style>
