<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();
	import { spiceModule } from '../spice/local';
	import { encodeWorkspaceState } from '../state-uri';
	function spiceLink() {
		if (!spiceModule || !workspace) return;
		// Keep the drawing entirely in the fragment. Never submit source to a server.
		window.location.assign(
			href('/packages/spice') + '#code=' + encodeWorkspaceState(workspace.source)
		);
	}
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
			<button disabled={!workspace.source.trim()} onclick={() => openCompilerPanel('compare')}>
				{t('Compare')}
			</button>
			{#if engine === 'rust'}<button disabled={!ready} onclick={() => openCompilerPanel('project')}>
					{t('Cargo project')}
				</button>{/if}
			{#if spiceModule}
				<button disabled={!ready} onclick={spiceLink}>SPICE ↗</button>
			{:else}<a href={href('/packages/spice')}>{t('SPICE guide')} ↗</a>{/if}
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
		gap: 0.3rem 0.75rem;
		flex-wrap: wrap;
		font-size: var(--text-xs);
		padding: 0.35rem 0.85rem;
		border-bottom: 1px solid var(--line);
	}
	.compiler-row a,
	.compiler-row button {
		color: var(--ink-mute);
		font-weight: 550;
		padding: 0.35rem 0;
	}
	.compiler-row a:hover,
	.compiler-row button:hover {
		color: var(--accent);
	}
	.compiler-row button:disabled {
		opacity: 0.55;
	}
	select {
		border: 0;
		background: var(--bg-inset);
		font: 500 var(--text-xs) var(--font-mono);
		padding: 0.42rem 0.25rem;
		color: var(--ink);
		border-radius: var(--radius-sm);
		max-width: 100%;
	}
</style>
