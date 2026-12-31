<script lang="ts">
	/** Say what this is, and let one net be followed before anything else. */
	import type { PageProps } from './$types';
	import { page } from '$app/state';
	import { packageHref } from '#lib/package-href.ts';
	import { untrack } from 'svelte';
	import Seo from '#lib/components/Seo.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow, linesOf } from '#lib/continuity/follow.svelte.ts';
	import Harness from '#lib/continuity/Harness.svelte';
	import NetText from '#lib/continuity/NetText.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { PACKAGES } from '#lib/packages/catalog.ts';
	import { CircuitError, drawCircuit, type Drawn } from '#lib/packages/client.ts';
	import type { ViewId } from '#lib/packages/run.ts';
	import { playgroundHref } from '#lib/state-uri.ts';
	const { t, href } = useLanguage();

	let { data }: PageProps = $props();

	const VIEWS: readonly { readonly id: ViewId; readonly label: string }[] = [
		{ id: 'spice', label: 'SPICE' },
		{ id: 'kicad', label: 'KiCad' },
		{ id: 'json', label: 'JSON' },
		{ id: 'words', label: 'Description' }
	];
	const ALL = VIEWS.map((view) => view.id);

	let source = $state(untrack(() => data.shown.prepared.source));
	let shown = $state.raw<Pick<Drawn, 'drawing' | 'views'>>(
		untrack(() => ({ drawing: data.shown.drawing, views: data.views }))
	);
	/** The text that `shown` was made from. A mistake keeps the last good drawing. */
	let drawnFrom = $state(untrack(() => data.shown.prepared.source));
	let mistake = $state<{ message: string; line?: number }>();
	let kind = $state<ViewId>('spice');
	const output = $derived(shown.views[kind]!);
	const nets = $derived(shown.drawing.nets);
	const follow = new Follow(() => nets);
	const lines = $derived({
		left: linesOf(source, nets),
		right: linesOf(output.text, nets, output.nodes)
	});

	let turn = 0;
	$effect(() => {
		const text = source;
		if (text === untrack(() => drawnFrom)) {
			mistake = undefined;
			return;
		}
		const mine = ++turn;
		const timer = setTimeout(async () => {
			try {
				const next = await drawCircuit({
					circuit: { id: 'mine', from: 'schemd', title: data.shown.prepared.title, text },
					idPrefix: 'home',
					previous: untrack(() => nets),
					views: ALL
				});
				if (mine !== turn) return;
				shown = next;
				drawnFrom = text;
				mistake = undefined;
			} catch (error) {
				if (mine !== turn) return;
				mistake = {
					message: error instanceof Error ? error.message : String(error),
					line: error instanceof CircuitError ? error.line : undefined
				};
			}
		}, 120);
		return () => clearTimeout(timer);
	});

	const jsonLd = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			name: t('Packages'),
			itemListElement: PACKAGES.map(({ name, slug }, index) => ({
				'@type': 'ListItem',
				position: index + 1,
				name,
				url: page.url.origin + href(packageHref(slug))
			}))
		})
	);
</script>

<Seo
	title={t('schemd · Circuit diagrams and schematics as code')}
	description={t(
		'Draw circuits from text with @schemd/core for TypeScript or schemd-core for Rust. Try the online editor and export SVG, JSON, SPICE or KiCad netlists.'
	)}
	canonicalPath="/"
	{jsonLd}
/>

<div class="home">
	<header>
		<h1>{t('Write a circuit once. Follow it into every file.')}</h1>
		<p class="lead">
			{t(
				'schemd turns a few lines of text into a schematic, and carries the same circuit into SPICE, KiCad, JSON and SVG. Pick a net below to see where it goes.'
			)}
		</p>
	</header>

	<div class="intro">
		<Harness {nets} {follow} {lines} rightSide="right">
			{#snippet left()}
				<div class="pane-bar"><h2>{t('What you write')}</h2></div>
				<NetText
					bind:value={source}
					editable
					language="schemd"
					label="What you write"
					lines={lines.left}
					{follow}
					errorLine={mistake?.line}
				/>
				<p class="pane-foot" class:mistake role="status">
					{#if mistake}
						{mistake.line ? t('Line {0}', [mistake.line]) + ': ' : ''}{mistake.message}
					{:else}
						{t('Edit it. Everything beside it is made again from your text.')}
					{/if}
				</p>
			{/snippet}
			{#snippet right()}
				<div class="shown"><Drawing {...shown.drawing} {follow} /></div>
				<div class="pane-bar">
					<div class="seg" role="group" aria-label={t('Show')}>
						{#each VIEWS as view (view.id)}
							<button
								type="button"
								aria-pressed={kind === view.id}
								onclick={() => (kind = view.id)}
							>
								{t(view.label)}
							</button>
						{/each}
					</div>
					<CheckNote check={output.check} />
				</div>
				{#if output.refused}
					<p class="refused">{output.refused}</p>
				{:else}
					{#key kind}
						<NetText
							value={output.text}
							language={output.language}
							label={VIEWS.find((view) => view.id === kind)!.label}
							lines={lines.right}
							{follow}
							reveal
						/>
					{/key}
				{/if}
			{/snippet}
		</Harness>
	</div>
	<p class="marks">
		{t(
			'The example that this page opens with measures temperature. Its output is the voltage between the two middle nodes of the bridge, and no part joins them. An annotation names that voltage and points to its positive end. Two more give the direction of each current. None of them changes a wire or a net.'
		)}
		<a href={href(`/docs/${data.docLines[0]}/references`)}>{t('Mark voltages and currents')}</a>
	</p>
	<div class="next">
		<a
			class="btn primary"
			href={href(
				playgroundHref(data.latest, { source, title: data.shown.prepared.title, bounds: 'auto' })
			)}
		>
			{t('Open this in the playground')}
		</a>
		<a class="btn" href={href(`/docs/${data.docLines[0]}/overview`)}>{t('Start with the docs')}</a>
		<a class="btn" href={href('/guides')}>{t('Circuit guides')}</a>
	</div>

	<section aria-labelledby="promises">
		<h2 id="promises">{t('Three promises this site keeps')}</h2>
		<dl>
			<dt>{t('Looking never edits')}</dt>
			<dd>
				{t(
					'Open your circuit as SPICE or JSON and your source keeps every character, position and undo step. An edit to generated text waits as a draft until you apply it.'
				)}
			</dd>
			<dt>{t('A net stays the same net')}</dt>
			<dd>
				{t(
					'Its name and colour follow its pins, whatever row it is on. If it splits or disappears, you are told and asked which part to follow.'
				)}
			</dd>
			<dt>{t('A check says what it checked')}</dt>
			<dd>
				{t(
					'Every comparison counts the pins it saw and names the ones it did not. Estimates are marked as estimates.'
				)}
			</dd>
		</dl>
	</section>

	<section aria-labelledby="tasks">
		<h2 id="tasks">{t('What do you want to do?')}</h2>
		<ul>
			{#each PACKAGES as entry (entry.slug)}
				<li>
					<a href={href(packageHref(entry.slug))}>
						<b>{t(entry.task)}</b>
						<span>{entry.name}</span>
					</a>
				</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	.home {
		max-inline-size: 1240px;
		margin-inline: auto;
	}
	h1 {
		max-inline-size: 18ch;
		font-size: clamp(2.25rem, 5vw, 4rem);
		letter-spacing: -0.015em;
	}
	.lead {
		max-inline-size: 58ch;
	}
	.intro {
		--harness-height: 560px;
		margin-block-start: 30px;
	}
	.shown {
		flex: 0 0 312px;
		min-block-size: 0;
	}
	.mistake,
	.refused {
		color: var(--danger);
	}
	.refused {
		flex: 1;
		margin: 0;
		padding: 12px 16px;
		background: var(--bg);
	}
	.marks {
		max-inline-size: 78ch;
		margin-block: 16px 0;
		color: var(--ink-mute);
	}
	.next {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-block-start: 16px;
	}
	section {
		margin-block-start: 64px;
	}
	section > h2 {
		margin-block-end: 14px;
	}
	dl {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 2.4fr);
		gap: 14px 32px;
		max-inline-size: 980px;
		margin: 0;
	}
	dt {
		font: 800 1.1875rem/1.25 var(--font-cond);
	}
	dd {
		max-inline-size: 64ch;
		color: var(--ink-mute);
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
		gap: 0 28px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	ul a {
		display: grid;
		padding: 12px 0;
		border-block-start: 1px solid var(--line);
		line-height: 1.35;
		color: var(--ink);

		&:hover {
			text-decoration: none;
		}
		&:hover b {
			text-decoration: underline;
		}
	}
	ul b {
		font-size: 1.125rem;
		font-weight: 600;
	}
	ul span {
		font: 0.875rem var(--font-mono);
		color: var(--ink-mute);
	}
	@media (max-width: 819px) {
		.shown {
			flex-basis: 240px;
		}
		dl {
			grid-template-columns: minmax(0, 1fr);
			gap: 4px;
		}
		dd {
			margin-block-end: 14px;
		}
	}
</style>
