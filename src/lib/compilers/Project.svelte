<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import type { Project } from './rust';
	let {
		files,
		initial = 'src/main.rs',
		trace,
		mappedLine
	}: {
		files: Project;
		initial?: string;
		mappedLine?: number | undefined;
		trace?: (line: number | undefined) => void;
	} = $props();
	let active = $state<string>();
	const path = $derived(active && files[active] !== undefined ? active : initial);
	const value = $derived(files[path] ?? '');
	async function download() {
		(await import('./archive')).downloadProject(files);
	}
</script>

<section class="files pane" aria-label={t('Cargo project')}>
	<div class="names pane-bar">
		{#each Object.keys(files) as file (file)}
			<button aria-pressed={path === file} onclick={() => (active = file)}>
				{file.split('/').pop()}
			</button>
		{/each}
	</div>
	<div class="body">
		{#key path}
			<CodeEditor
				{value}
				readonly
				compact
				language={path.endsWith('.rs') ? 'rust' : path.endsWith('.toml') ? 'toml' : 'schemd'}
				mappedLine={path === 'diagram.schemd' ? mappedLine : undefined}
				ontrace={path === 'diagram.schemd' ? trace : undefined}
				ariaLabel={path}
			/>
		{/key}
	</div>
	<footer>
		<Copy text={value} /><button class="btn" onclick={download}>{t('Download project')}</button>
	</footer>
</section>

<style>
	.names {
		flex-wrap: wrap;
		gap: 4px;
	}
	.names button {
		min-block-size: 32px;
		padding: 0 10px;
		border-radius: var(--radius-sm);
		font: var(--text-sm) var(--font-mono);
	}
	.names button:hover {
		background: var(--control);
	}
	.names button[aria-pressed='true'] {
		background: var(--accent);
		color: var(--accent-ink);
	}
	.body {
		position: relative;
		flex: 1;
		min-block-size: 20rem;
	}
	.body :global(.editor) {
		position: absolute;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
	}
	footer {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 8px 10px;
	}
	:global(.bench) .files {
		min-block-size: clamp(24rem, 50vh, 34rem);
	}
</style>
