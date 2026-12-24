<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	import { engines, remember } from './engines';

	import type { Report } from './compare';
	import type { CompileRequest } from '../compile-contract';
	let {
		engine = $bindable(),
		version,
		ready,
		workspace,
		report,
		compare = $bindable(''),
		colors = []
	}: {
		engine: string;
		version: string;
		ready?: boolean;
		workspace?: CompileRequest;
		report?: Report | undefined;
		compare?: string;
		colors?: string[];
	} = $props();
	let panel = $state<'compare' | 'project'>();
	let target = $state('');
	let Inspector = $state<typeof import('./Inspector.svelte').default>();
	let loadError = $state(false);
	$effect(() => {
		if (panel && !Inspector) {
			loadError = false;
			void import('./Inspector.svelte')
				.then((m) => (Inspector = m.default))
				.catch(() => {
					panel = undefined;
					compare = '';
					loadError = true;
				});
		}
	});

	let restored = false;
	$effect(() => {
		if (!restored && compare) {
			restored = true;
			panel = 'compare';
		}
	});
	function openCompilerPanel(next: 'compare' | 'project') {
		if (next === 'compare')
			compare = engine !== 'typescript' ? 'typescript' : target || engines[0]?.id || '';
		restored = true;
		panel = next;
	}
</script>

{#snippet picker()}
	<select
		aria-label={t('Compiler')}
		value={engine}
		onchange={(e) => {
			engine = e.currentTarget.value;
			remember(engine);
		}}
	>
		<option value="typescript">TypeScript {version}</option>
		{#each engines as item (item.id)}<option value={item.id}>
				{item.language}
				{item.version}
			</option>{/each}
	</select>
{/snippet}
{#if workspace}
	<div class="compiler-row">
		{@render picker()}
		{#if engines.length}
			{#if engine === 'typescript' && engines.length > 1}
				<select
					aria-label={t('Compare with')}
					value={target || engines[0]?.id}
					onchange={(e) => (target = e.currentTarget.value)}
				>
					{#each engines as item (item.id)}<option value={item.id}>
							{item.language}
						</option>{/each}
				</select>
			{/if}
			<button
				type="button"
				class="btn"
				disabled={!workspace.source.trim()}
				onclick={() => openCompilerPanel('compare')}
			>
				{t('Compare')}
			</button>
			{#if engine === 'rust'}<button
					type="button"
					class="btn"
					disabled={!ready}
					onclick={() => openCompilerPanel('project')}
				>
					{t('Cargo project')}
				</button>{/if}
		{/if}
	</div>
	{#if panel}
		{#if Inspector}
			<Inspector
				{report}
				request={workspace}
				{colors}
				{version}
				project={panel === 'project'}
				close={() => {
					panel = undefined;
					compare = '';
				}}
			/>
		{:else}<span role="status">{t('Loading…')}</span>{/if}
	{/if}
	{#if loadError}<span role="alert">
			{t('Could not load compiler tools.')}
		</span>{/if}{:else}{@render picker()}{/if}

<style>
	.compiler-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 4px;
	}
	.compiler-row .btn,
	select {
		min-block-size: 30px;
		padding: 2px 8px;
		font-size: 0.8125rem;
		font-weight: 600;
	}
	select {
		max-inline-size: 100%;
		border: 0;
		border-radius: 4px;
		background: var(--control);
		color: var(--ink);
	}
	@media (max-width: 860px) {
		.compiler-row .btn,
		select {
			min-block-size: 40px;
		}
	}
</style>
