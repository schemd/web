<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow } from '#lib/continuity/follow.svelte.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import type { PageData } from './$types';
	const { t } = useLanguage();
	let { agent }: { agent: PageData['agent'] } = $props();

	const steps = $derived([
		{
			title: 'The client answers',
			what: 'It used a part name that does not exist and guessed a pin.',
			text: agent.bad,
			language: 'json' as const
		},
		{
			title: 'schemd_from_json refuses',
			what: 'Nothing is drawn. The first problem comes back with its place in the document.',
			text: agent.refusal,
			language: 'json' as const
		},
		{
			title: 'It looks the part up',
			what: 'schemd_schema lists the pins of cnot.',
			text: agent.schema,
			language: 'json' as const
		},
		{
			title: 'It fixes two fields',
			what: 'The rest of the document is untouched.',
			text: agent.good,
			language: 'json' as const
		},
		{
			title: 'schemd_describe confirms it',
			what: 'The client reads back what it actually built.',
			text: agent.words,
			language: 'text' as const
		}
	]);
	let at = $state(0);
	const step = $derived(steps[at]!);
	const wrong = $derived(
		at ? -1 : agent.bad.split('\n').findIndex((line) => line.includes('"cx"'))
	);
	const follow = new Follow(() => agent.drawing.nets);
</script>

<div class="talk">
	<ol>
		{#each steps as item, i (item.title)}
			<li>
				<button type="button" aria-current={i === at ? 'step' : undefined} onclick={() => (at = i)}>
					<b>{t(item.title)}</b>
					<span>{t(item.what)}</span>
				</button>
			</li>
		{/each}
	</ol>
	<section class="pane">
		{#if at > 2}<div class="figure-pane"><Drawing {...agent.drawing} {follow} /></div>{/if}
		{#key at}
			<CodeEditor
				readonly
				compact
				value={step.text}
				language={step.language}
				ariaLabel={step.title}
				errorLine={wrong < 0 ? undefined : wrong}
				reveal={wrong < 0 ? undefined : agent.bad.split('\n').slice(0, wrong).join('\n').length}
			/>
		{/key}
	</section>
</div>

<style>
	.talk {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
		gap: 18px;
	}
	ol {
		display: grid;
		align-content: start;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	button {
		display: grid;
		gap: 3px;
		inline-size: 100%;
		padding: 12px 16px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		text-align: start;
		line-height: 1.35;

		&:hover {
			background: var(--control-hover);
		}
		&[aria-current] {
			background: var(--accent);
			color: var(--accent-ink);
		}
	}
	b {
		font-size: 1.0625rem;
		font-weight: 600;
	}
	.pane {
		block-size: 500px;
	}
	.figure-pane {
		flex: 0 0 210px;
	}
	@media (max-width: 819px) {
		.talk {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
