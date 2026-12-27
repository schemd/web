<script lang="ts">
	/** One page shape for all packages: what it is, what it can do, and that done to a circuit. */
	import type { PageData } from './$types';
	import { tick, untrack } from 'svelte';
	import Listing from '#lib/components/Listing.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import Drawing from '#lib/continuity/Drawing.svelte';
	import { Follow, linesOf } from '#lib/continuity/follow.svelte.ts';
	import NetStrip from '#lib/continuity/NetStrip.svelte';
	import NetText from '#lib/continuity/NetText.svelte';
	import { circuit, NOTATION_FILES, NOTATIONS, type Circuit } from '#lib/circuits.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { packageHref } from '#lib/package-href.ts';
	import type { PackageEntry } from '#lib/packages/catalog.ts';
	import { exampleFile, runPackage, type Ran } from '#lib/packages/client.ts';
	import { LAYOUT, type Fence, type LayoutChoices } from '#lib/packages/run.ts';
	import { latestPlaygroundDraft } from '#lib/playground-draft.ts';
	import Command from '../Command.svelte';
	import CopyButton from '../CopyButton.svelte';
	import { installCommand } from '../install.ts';
	import { picked } from '../manager.svelte.ts';
	import Reference from './Reference.svelte';
	const { t, href } = useLanguage();

	let {
		data,
		entry,
		demo
	}: {
		data: Extract<PageData, { links: unknown }>;
		entry: PackageEntry;
		demo: NonNullable<PageData['demo']>;
	} = $props();

	const MAX_FILE = 256 * 1024;

	const fn = $derived(entry.functions.find((item) => item.id === demo.functionId)!);
	const released = $derived(data.ecosystemPackages.find((item) => item.slug === entry.slug));
	const link = (id: string, example = demo.exampleId) =>
		href(`${packageHref(entry.slug)}?fn=${id}&example=${example}`);

	/* ---------- Whose circuit ---------- */
	let mine = $state.raw<{ circuit: Circuit; fence?: Fence }>();
	let note = $state('');
	/** The format a file must have for this function, when it reads files. */
	const file = $derived(fn.needs ?? (fn.id === 'import' ? ('spice' as const) : undefined));
	const fits = $derived(!!mine && (!fn.needs || fn.needs === mine.circuit.from));
	const own = $derived(fits ? mine : undefined);

	function useMine(): void {
		note = '';
		const draft = latestPlaygroundDraft();
		if (!draft) {
			note = 'No circuit is saved in this browser yet. Draw one in the playground first.';
			return;
		}
		const title = draft.title || t('Untitled');
		mine = {
			circuit: { id: 'mine', from: 'schemd', title, text: draft.source },
			fence: {
				title,
				bounds: draft.autoBounds ? 'auto' : { width: draft.width, height: draft.height },
				labels: draft.labels,
				standard: draft.standard
			}
		};
	}
	async function openFile(event: Event & { currentTarget: HTMLInputElement }): Promise<void> {
		const [chosen] = event.currentTarget.files ?? [];
		event.currentTarget.value = '';
		if (!chosen || !file || file === 'schemd') return;
		if (chosen.size > MAX_FILE) {
			note = 'This file is too large to convert in a page.';
			return;
		}
		note = '';
		mine = {
			circuit: { id: 'mine', from: file, title: chosen.name, text: await chosen.text() }
		};
	}

	/* ---------- The answer ---------- */
	let knobs = $state<LayoutChoices>({ ...LAYOUT });
	const tuned = $derived(
		entry.slug === 'layout' &&
			(Object.keys(LAYOUT) as (keyof LayoutChoices)[]).some((key) => knobs[key] !== LAYOUT[key])
	);
	let live = $state.raw<Ran>();
	let failed = $state('');
	let busy = $state(false);
	const shown = $derived(live ?? demo);
	const answer = $derived(shown.answer);
	const nets = $derived(shown.drawing.nets);
	const follow = new Follow(() => nets);
	const lines = $derived(linesOf(answer.text, nets, answer.nodes));

	let turn = 0;
	$effect(() => {
		const given = own;
		const layout = tuned ? { ...knobs } : undefined;
		const [slug, functionId] = [entry.slug, fn.id];
		/* An example is answered by the server. When it could not run the Rust module, run it here. */
		const example =
			layout || (slug === 'core-rs' && demo.answer.refused) ? circuit(demo.exampleId) : undefined;
		const mineTurn = ++turn;
		failed = '';
		if (!given && !example) {
			live = undefined;
			busy = false;
			return;
		}
		busy = true;
		const timer = setTimeout(async () => {
			try {
				const next = await runPackage({
					...(given ?? { circuit: example! }),
					slug,
					functionId,
					layout,
					idPrefix: 'package',
					previous: untrack(() => nets)
				});
				if (mineTurn === turn) live = next;
			} catch (error) {
				if (mineTurn === turn) failed = error instanceof Error ? error.message : String(error);
			}
			if (mineTurn === turn) busy = false;
		}, 80);
		return () => clearTimeout(timer);
	});
	const whole = async () =>
		(
			await exampleFile({
				slug: entry.slug,
				functionId: fn.id,
				prepared: shown.prepared,
				layout: tuned ? knobs : {}
			})
		).text;

	let rig = $state<HTMLElement>();
	async function follows(): Promise<void> {
		if (innerWidth > 1100) return;
		await tick();
		rig?.scrollIntoView({
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
		});
	}
</script>

<div class="package">
	<article>
		<header class="phead">
			<h1>{entry.name}</h1>
			<p class="lead">{t(entry.lead)}</p>
		</header>
		<dl class="facts">
			<dt>{t('Reads')}</dt>
			<dd>{t(entry.reads)}</dd>
			<dt>{t('Writes')}</dt>
			<dd>{t(entry.writes)}</dd>
			<dt>{t('In this page')}</dt>
			<dd>{t(entry.live)}</dd>
			<dt>{t('Limits')}</dt>
			<dd>{t(entry.limits)}</dd>
			<dt>{t('Version')}</dt>
			<dd class="links">
				<span>{released?.latest ?? t('Not published')}</span>
				<a href={data.links.registry}>{entry.registry}</a>
				{#if entry.registry === 'crates.io'}
					<a href={'https://docs.rs/' + entry.name}>docs.rs</a>
				{/if}
				<a href={data.links.repo}>GitHub</a>
				<a href={href('/packages/releases?pkg=' + entry.slug)}>{t('Releases')}</a>
			</dd>
			{#if data.recipes.length}
				<dt>{t('Circuit guides')}</dt>
				<dd class="links">
					{#each data.recipes as recipe (recipe.slug)}
						<a href={href('/guides/' + recipe.slug)}>{t(recipe.title)}</a>
					{/each}
				</dd>
			{/if}
		</dl>

		<h2 id="functions">{entry.slug === 'mcp' ? t('Tools') : t('What it can do')}</h2>
		<nav class="functions" aria-labelledby="functions" data-sveltekit-reset="false">
			{#each entry.functions as item (item.id)}
				<a
					href={link(item.id)}
					aria-current={item === fn ? 'true' : undefined}
					onclick={() => void follows()}
				>
					<span>{t(item.what)}</span>
					<code>{item.signature}</code>
				</a>
			{/each}
		</nav>

		<h2 id="guides">{t('Guides')}</h2>
		<nav class="guides" aria-labelledby="guides">
			{#each data.docs as page (page.path)}<a href={href(page.path)}>{page.label}</a>{/each}
		</nav>

		{#if entry.slug === 'layout'}
			<h2>{t('Options')}</h2>
			<div class="knobs">
				{#each [['columnGap', 'Column gap', 40, 200, 10], ['rowGap', 'Row gap', 40, 200, 10], ['crossingSweeps', 'Crossing sweeps', 1, 12, 1]] as const as [key, label, min, max, step] (key)}
					<label>
						<span>{t(label)}</span>
						<input type="range" {min} {max} {step} bind:value={knobs[key]} />
						<output>{knobs[key]}</output>
					</label>
				{/each}
				<label class="tick">
					<input type="checkbox" bind:checked={knobs.autoOrient} />
					{t('Turn parts to face their wires')}
				</label>
			</div>
		{/if}
	</article>

	<aside class="rig" id="result" aria-label={t('Live result')} bind:this={rig}>
		<div class="whose">
			<div class="seg" role="group" aria-label={t('Circuit')}>
				<button type="button" aria-pressed={!!own} disabled={!!fn.needs} onclick={useMine}>
					{t('Use my circuit')}
				</button>
				<button type="button" aria-pressed={!own} onclick={() => (mine = undefined)}>
					{t('Try example')}
				</button>
			</div>
			{#if file && file !== 'schemd' && file !== 'json'}
				<label class="btn file">
					{t('Open a file')}
					<input
						class="visually-hidden"
						type="file"
						accept={NOTATION_FILES[file]}
						onchange={openFile}
					/>
				</label>
			{/if}
			{#if !own && entry.examples.length > 1}
				<div class="examples" data-sveltekit-reset="false">
					{#each entry.examples as id (id)}
						<a href={link(fn.id, id)} aria-current={id === demo.exampleId ? 'true' : undefined}>
							{t(circuit(id)!.title)}
						</a>
					{/each}
				</div>
			{/if}
			<p>
				{#if note}
					{t(note)}
				{:else if own}
					{own.fence
						? t('{0}, from your playground. Nothing here changes it.', [own.circuit.title])
						: t('{0}, read in this page. It is not uploaded.', [own.circuit.title])}
				{:else}
					{#if fn.needs}
						{t('This function reads {0}. Open a file of your own, or use this example.', [
							fn.needs === 'kicad' ? '.kicad_sch' : NOTATIONS[fn.needs]
						])}
					{/if}
					{t('This is an example, {0}. Your own circuit is untouched.', [t(demo.prepared.title)])}
				{/if}
			</p>
		</div>

		{#if entry.registry === 'npm'}
			<Command
				bind:manager={picked.manager}
				text={installCommand(entry.slug, entry.name, released?.latest, picked.manager)}
			/>
		{:else}
			<Command text={installCommand(entry.slug, entry.name, released?.latest, picked.manager)} />
		{/if}

		{#if answer.call}
			<section class="pane call">
				<div class="pane-bar">
					<h2>{t('Call')}</h2>
					<CopyButton text={whole} label="Copy a file that runs" />
				</div>
				<Listing text={answer.call} language={answer.callLanguage} label={t('Call')} />
			</section>
		{/if}

		<section class="pane drawn" aria-label={t('Drawing')}>
			<div class="figure-box"><Drawing {...shown.drawing} {follow} /></div>
			<div class="tags">
				<NetStrip
					{nets}
					followed={follow.followed}
					bind:hovered={follow.hovered}
					onfollow={follow.toggle}
				/>
			</div>
		</section>

		<section class="pane result" aria-busy={busy}>
			<div class="pane-bar">
				<h2>{t('Result')}</h2>
				<div class="said">
					{#if answer.bytes}
						<span class:bad={!answer.bytes.same}>
							{answer.bytes.same
								? t('{0} bytes, the same as @schemd/core wrote', [
										answer.bytes.count.toLocaleString('en')
									])
								: t('The bytes differ from what @schemd/core wrote')}
						</span>
					{:else if answer.verified !== undefined}
						<span class:bad={!answer.verified}>
							{answer.verified
								? t('Connections match the file it read')
								: t('Connections were not confirmed')}
						</span>
					{:else}<CheckNote check={answer.check} />{/if}
					{#if answer.text}<CopyButton text={answer.text} />{/if}
				</div>
			</div>
			{#if failed || answer.refused}
				<p class="refused" role="status">{failed || answer.refused}</p>
			{:else}
				{#if answer.warnings?.length}
					<ul class="warnings" aria-label={t('Warnings')}>
						{#each answer.warnings as warning, index (index)}<li>{warning}</li>{/each}
					</ul>
				{/if}
				<NetText
					value={answer.text}
					language={answer.language}
					label={t('Result')}
					{lines}
					{follow}
				/>
			{/if}
		</section>
	</aside>
	<div class="reference">
		<Reference {entry} reference={data.reference} docLine={data.docLines[0]!} />
	</div>
</div>

<style>
	.package {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1.22fr);
		grid-template-rows: auto 1fr;
		gap: 0 32px;
		align-items: start;
	}
	/* The result belongs beside the functions, and right after them on a narrow screen. */
	.rig {
		grid-area: 1 / 2 / span 2;
	}
	h2 {
		margin: 36px 0 10px;
	}
	.pane-bar h2 {
		margin: 0;
	}
	.phead h1 {
		overflow-wrap: anywhere;
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 14px;
	}
	.guides {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 18px;
		font-weight: 600;
	}
	.guides a {
		display: inline-flex;
		align-items: center;
		min-block-size: 28px;
	}
	.functions {
		display: grid;
		gap: 2px;
	}
	.functions a {
		display: grid;
		gap: 3px;
		padding: 9px 14px 10px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
		color: var(--ink);
		font-weight: 600;
		line-height: 1.35;

		&:hover {
			background: var(--control-hover);
			text-decoration: none;
		}
		&[aria-current] {
			background: var(--accent);
			color: var(--accent-ink);
		}
		& code {
			padding: 0;
			background: none;
			color: var(--ink-mute);
			font-size: 0.8125rem;
			font-weight: 400;
			overflow-wrap: anywhere;
		}
		&:is(:hover, [aria-current]) code {
			color: inherit;
		}
	}
	.knobs {
		display: grid;
		gap: 6px;
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-panel);
	}
	.knobs label {
		display: grid;
		grid-template-columns: 130px minmax(0, 1fr) 3ch;
		gap: 12px;
		align-items: center;
		min-block-size: 32px;
	}
	.knobs .tick {
		grid-template-columns: auto 1fr;
	}
	input[type='range'] {
		accent-color: var(--accent);
	}
	.rig {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
		scroll-margin-block-start: 64px;
	}
	.whose {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 10px;
		align-items: center;
	}
	.whose p {
		flex-basis: 100%;
		margin: 0;
		font-size: var(--text-sm);
		color: var(--ink-mute);
	}
	.file:focus-within {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.examples {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		font-size: var(--text-sm);
		font-weight: 600;
	}
	/* Tall enough to hit with a thumb when the names wrap onto two rows. */
	.examples a {
		display: inline-flex;
		align-items: center;
		min-block-size: 24px;
	}
	.examples a[aria-current] {
		color: var(--ink);
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 4px;
	}
	.figure-box {
		block-size: 250px;
	}
	.tags {
		padding: 6px;
	}
	.tags :global(.strip) {
		flex-flow: row wrap;
	}
	.tags :global(.terminal) {
		min-block-size: 30px;
		background: var(--control);
	}
	.tags :global(.terminal[aria-pressed='true']) {
		background: var(--accent);
	}
	.tags :global(.terminal span) {
		display: none;
	}
	.result {
		block-size: 360px;
	}
	.result[aria-busy='true'] > :global(:last-child) {
		opacity: 0.55;
	}
	.said {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: var(--text-2xs);
		color: var(--ink-mute);
	}
	.bad {
		font-weight: 600;
		color: var(--danger);
	}
	.warnings {
		flex: none;
		max-block-size: 9rem;
		overflow: auto;
		display: grid;
		gap: 6px;
		margin: 0;
		padding: 10px 14px;
		border-block-end: 1px solid var(--line);
		box-shadow: inset 3px 0 var(--warn);
		list-style: none;
		font-size: var(--text-sm);
		overflow-wrap: anywhere;
	}
	.refused {
		flex: 1;
		margin: 0;
		padding: 14px;
		background: var(--bg);
	}
	@media (max-width: 1100px) {
		.package {
			grid-template-columns: minmax(0, 1fr);
			grid-template-rows: none;
		}
		.rig {
			grid-area: auto;
			margin-block-start: 28px;
		}
	}
</style>
