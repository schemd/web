<script lang="ts">
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	const { t, href } = useLanguage();

	/**
	 * The laboratory builder.
	 *
	 * An author edits a manifest and sees the laboratory it describes, running,
	 * beside it. Nothing here can introduce code: `model` is a name resolved
	 * against the whitelist the server reports, and the server validates and
	 * compiles before this page renders anything.
	 *
	 * The preview is deliberately the *same* `DeclarativeLab` the real route
	 * uses. A builder with its own renderer would let a lab look right here and
	 * behave differently once published, which is the failure mode that makes
	 * authoring tools untrustworthy.
	 */
	import type { PageProps } from './$types';
	import Seo from '#lib/components/Seo.svelte';
	import DeclarativeLab from '#lib/components/sims/DeclarativeLab.svelte';
	import { provideSimulationTimelineModel } from '#lib/components/sims/simulation-timeline.svelte.ts';
	import SimulationTimeline from '#lib/components/sims/SimulationTimeline.svelte';
	import { encodeWorkspaceState, MAX_WORKSPACE_URL_CHARACTERS } from '#lib/state-uri.ts';
	import { goto } from '$app/navigation';
	import { timelineFor } from '#lib/simulation-timelines.ts';

	let { data }: PageProps = $props();
	const timelineModel = provideSimulationTimelineModel();

	let host = $state<HTMLElement | undefined>();
	let copied = $state(false);

	/*
	 * `edited` is an override, not a copy.
	 *
	 * Seeding a `$state` from `data.draft` would capture only the first value,
	 * so a navigation — applying a change, or the back button — would leave the
	 * editor showing text the preview beside it no longer describes. Holding the
	 * *local edit* instead and falling back to the server's copy means new server
	 * data wins automatically, and clearing the override is all "applied" means.
	 */
	let edited = $state<string | undefined>(undefined);
	const draft = $derived(edited ?? data.draft);

	/* The server holds the authoritative parse. Until the author applies an
	   edit, the preview keeps showing the last thing that actually compiled —
	   a preview that blanks on every keystroke is worse than a stale one. */
	const dirty = $derived(edited !== undefined && edited !== data.draft);

	const shareUrl = $derived.by(() => {
		const token = encodeWorkspaceState(draft);
		const url = new URL(
			href(`/simulations/${data.version}/new`),
			'https://schemd.johnowolabiidogun.dev'
		);
		url.searchParams.set('lab', token);
		const share = url.toString();
		return share.length > MAX_WORKSPACE_URL_CHARACTERS ? undefined : share;
	});

	async function apply(): Promise<void> {
		const url = new URL(window.location.href);
		url.searchParams.set('lab', encodeWorkspaceState(draft));
		await goto(`${url.pathname}${url.search}`, { reset: false });
		/* The server's copy is now the draft; drop the override so it shows. */
		edited = undefined;
	}

	async function copyLink(): Promise<void> {
		if (!shareUrl) return;
		try {
			await navigator.clipboard.writeText(shareUrl);
			copied = true;
			setTimeout(() => (copied = false), 1500);
		} catch {
			/* Clipboard unavailable — the field beside it is selectable. */
		}
	}

	/* The interpreter reads the shared timeline, so the preview needs one even
	   though a draft lab has no authored teaching route of its own. */
	const previewStages = $derived(data.manifest ? timelineFor(data.manifest.id) : []);
</script>

<Seo
	title={t('Build a simulation lab · schemd')}
	description={t(
		'Compose a schemd simulation laboratory as a manifest: a compiled diagram, a whitelisted model, and declarative bindings from signals onto nodes and wires.'
	)}
	canonicalPath={`/simulations/${data.latest}/new`}
	stateKeys={['lab']}
/>

<article>
	<header class="phead">
		<h1>{t('Build your own lab')}</h1>
		<p class="lead">
			{t(
				'Describe it as JSON: a circuit, one of {0} models, and which signals show on which parts. It runs here as you apply each change.',
				[data.models.length]
			)}
		</p>
	</header>

	<div class="builder-grid">
		<section class="editor pane" aria-label={t('Manifest editor')}>
			<header class="pane-bar">
				<h2>{t('Description')}</h2>
				<span>{t('Models: {0}', [data.models.join(', ')])}</span>
			</header>

			<CodeEditor
				language="json"
				compact
				bind:value={() => draft, (next) => (edited = next)}
				ariaLabel="Laboratory manifest, as JSON"
			/>
			<div class="editor-actions">
				<button type="button" class="btn primary" onclick={apply} disabled={!dirty}>
					{dirty ? t('Apply changes') : t('Applied')}
				</button>
				<button type="button" class="btn" onclick={copyLink} disabled={!shareUrl}>
					{copied ? t('Copied') : t('Copy shareable link')}
				</button>
				{#if !shareUrl}
					<span class="too-long">{t('Too long to share as a link.')}</span>
				{/if}
			</div>

			{#if data.problems.length > 0}
				<ul class="problems" aria-label={t('Manifest problems')}>
					{#each data.problems as problem (problem)}
						<li>{t(problem)}</li>
					{/each}
				</ul>
			{:else}
				<p class="pane-foot ok">{t('It is valid and its circuit compiles.')}</p>
			{/if}
		</section>

		<section class="preview" aria-label={t('Live preview')}>
			{#if data.manifest && data.svg}
				{#if previewStages.length > 0}
					<SimulationTimeline
						simulationId={data.manifest.id}
						stages={previewStages.map((stage) => ({
							...stage,
							labelHtml: stage.label,
							explanationHtml: stage.explanation
						}))}
						{host}
						model={timelineModel}
					/>
				{/if}
				<div class="simulation-host" bind:this={host}>
					{#key data.draft}
						<DeclarativeLab manifest={data.manifest} svg={data.svg} />
					{/key}
				</div>
			{:else}
				<p class="empty">
					{t('The lab appears once its description is valid and its circuit compiles.')}
				</p>
			{/if}
		</section>
	</div>
</article>

<style>
	.builder-grid {
		display: grid;
		grid-template-columns: minmax(0, 26rem) minmax(0, 1fr);
		gap: var(--space-4);
		align-items: start;
	}

	.editor {
		position: sticky;
		inset-block-start: calc(var(--header-h) + var(--space-3));
	}

	.editor {
		--editor-min: 26rem;
	}
	.editor-actions {
		padding: 10px 14px;
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
		align-items: center;
	}

	.problems {
		display: grid;
		gap: var(--space-2);
		margin: 0;
		padding-inline-start: var(--space-5);
		color: var(--danger);
		font-size: var(--text-sm);
	}

	.ok {
		color: var(--ok);
	}

	.too-long {
		color: var(--warn);
	}

	.preview {
		display: grid;
		gap: var(--space-3);
		min-inline-size: 0;
	}

	.empty {
		padding: 14px;
		border-radius: var(--radius-md);
		background: var(--bg-panel);
		color: var(--ink-mute);
	}

	@media (max-width: 1100px) {
		.builder-grid {
			grid-template-columns: minmax(0, 1fr);
		}

		.editor {
			position: static;
		}
	}
</style>
