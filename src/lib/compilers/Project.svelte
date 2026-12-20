<script lang="ts">
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t } = useLanguage();
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import type { Project } from './rust';
	let {
		files,
		initial = 'src/main.rs',
		mappedLine
	}: { files: Project; initial?: string; mappedLine?: number | undefined } = $props();
	let active = $state<string>();
	const path = $derived(active && files[active] !== undefined ? active : initial);
	const value = $derived(files[path] ?? '');
	async function download() {
		(await import('./archive')).downloadProject(files);
	}
</script>

<section class="files" aria-label={t('Cargo project')}>
	<div class="names">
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
				ariaLabel={path}
			/>
		{/key}
	</div>
	<footer>
		<Copy text={value} /><button class="btn" onclick={download}>{t('Download project')} ↓</button>
	</footer>
</section>

<style>
	.files {
		min-width: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: var(--bg-panel);
	}
	.names,
	footer {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0 0.65rem;
		padding: 0 0.85rem;
		background: var(--bg-inset);
	}
	.names {
		border-bottom: 1px solid var(--line);
	}
	.names button {
		font: var(--text-xs) var(--font-mono);
		color: var(--ink-mute);
		padding: 0.85rem 0;
		border-bottom: 2px solid transparent;
	}
	.names button[aria-pressed='true'],
	.names button:hover {
		color: var(--accent);
		border-color: currentColor;
	}
	.body {
		height: clamp(18rem, 44vh, 32rem);
		min-height: 0;
	}
	footer {
		justify-content: space-between;
		padding-block: 0.65rem;
		border-top: 1px solid var(--line);
	}
</style>
