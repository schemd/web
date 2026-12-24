<script lang="ts">
	/**
	 * Two outputs side by side, each made from the last drawing that compiled. One that is older than
	 * the text being edited stays in view, but it says so, claims no check and cannot be copied.
	 */
	import { onMount, untrack, type Snippet } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Copy from '#lib/components/Copy.svelte';
	import CheckNote from '#lib/continuity/CheckNote.svelte';
	import { useLanguage } from '#lib/i18n/index.ts';
	import { formattedSvg } from '#lib/export-svg.ts';
	import {
		lineOffset,
		linesByNet,
		netMarks,
		netStyle,
		type TracedNet
	} from '#lib/continuity/nets.ts';
	import type { Follow } from '#lib/continuity/follow.svelte.ts';
	import { drawCircuit } from '#lib/packages/client.ts';
	import { sayRefusal } from '#lib/convert/refusal.ts';
	import { measureDeck } from '#lib/packages/measure-client.ts';
	import type { Measurement } from '#lib/packages/measure.ts';
	import type ResponseChart from '#lib/packages/Response.svelte';
	import type { View as Made, ViewId } from '#lib/packages/run.ts';
	import type { WorkspaceQueryState } from '#lib/state-uri.ts';
	import type { SourceLanguage } from '#lib/source-tokens.ts';
	import { fenceOf } from './fence.ts';
	import { OUTPUTS, type OutputId } from './outputs.ts';
	const { t } = useLanguage();

	let {
		workspace,
		svg,
		fence,
		nets,
		follow,
		behind,
		error,
		checks,
		picked = $bindable(),
		lines = $bindable({})
	}: {
		workspace: WorkspaceQueryState;
		svg: string;
		fence: string;
		nets: readonly TracedNet[];
		follow: Pick<Follow, 'followed' | 'hovered' | 'active' | 'toggle'>;
		/** The text being edited has moved on, so `workspace` is the previous drawing. */
		behind: boolean;
		/** That text has an error. */
		error: boolean;
		checks: Snippet;
		/** What each side shows. */
		picked: readonly OutputId[];
		lines?: Record<string, Map<string, number[]>>;
	} = $props();

	const LANGUAGES: Partial<Record<OutputId, SourceLanguage>> = {
		json: 'json',
		spice: 'spice',
		kicad: 'kicad',
		fence: 'schemd',
		svg: 'html'
	};
	const STORE = 'schemd:playground-outputs';
	onMount(() => {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(STORE) ?? 'null');
			if (!Array.isArray(saved) || saved.length !== 2 || saved[0] === saved[1]) return;
			const known = saved.flatMap((id) => OUTPUTS.find((item) => item.id === id)?.id ?? []);
			if (known.length === 2) picked = known;
		} catch {
			/* The defaults are useful on their own. */
		}
	});
	function pick(index: number, id: OutputId) {
		/* Choosing what the other side shows swaps the two instead of showing it twice. */
		const before = picked[index]!;
		picked = picked.map((old, at) => (at === index ? id : old === id ? before : old));
		try {
			localStorage.setItem(STORE, JSON.stringify(picked));
		} catch {
			/* The choice still applies to this visit. */
		}
	}

	/* ---------- Formats written by the packages, in a worker ---------- */
	const NEEDS: Partial<Record<OutputId, ViewId>> = {
		json: 'json',
		spice: 'spice',
		kicad: 'kicad',
		words: 'words',
		measure: 'spice'
	};
	/** The answers, with the workspace they were made from. */
	let answers = $state.raw<{
		readonly from?: WorkspaceQueryState;
		readonly views: Partial<Record<ViewId, Made>>;
	}>({ views: {} });
	const views = $derived(answers.views);
	let broken = $state('');
	/* A string, so choosing two outputs made from one format asks for it once. */
	const wanted = $derived([...new Set(picked.flatMap((id) => NEEDS[id] ?? []))].sort().join(' '));
	let turn = 0;
	$effect(() => {
		const [asked, state] = [wanted, workspace];
		if (!asked || !state.source.trim()) return;
		const mine = ++turn;
		broken = '';
		drawCircuit({
			circuit: { id: 'mine', from: 'schemd', title: state.title, text: state.source },
			fence: fenceOf(state),
			previous: untrack(() => nets),
			views: asked.split(' ') as ViewId[]
		}).then(
			(made) => {
				if (mine === turn) answers = { from: state, views: made.views };
			},
			(error: unknown) => {
				if (mine !== turn) return;
				answers = { from: state, views: {} };
				broken = error instanceof Error ? error.message : String(error);
			}
		);
	});

	let Chart = $state<typeof ResponseChart>();
	/** The last measurement, with the deck it was made from. */
	let measurement = $state.raw<{ readonly from: string; readonly result: Measurement }>();
	const measured = $derived(measurement?.result);
	const deck = $derived(picked.includes('measure') ? views.spice : undefined);
	$effect(() => {
		const text = deck?.text;
		if (!text) {
			measurement = undefined;
			return;
		}
		const control = new AbortController();
		void Promise.all([
			measureDeck(text, control.signal),
			import('#lib/packages/Response.svelte')
		]).then(([result, chart]) => {
			if (!result || control.signal.aborted) return;
			Chart = chart.default;
			measurement = { from: text, result };
		});
		return () => control.abort();
	});

	/** Whether what an output shows was made from the text as it is now. */
	const fresh = $derived(
		picked.map(
			(id) =>
				!behind &&
				(!NEEDS[id] || answers.from === workspace) &&
				(id !== 'measure' || !deck?.text || measurement?.from === deck.text)
		)
	);
	/* Most changes convert in a moment, so the notice waits for one that does not. */
	let late = $state(false);
	const waiting = $derived(fresh.includes(false));
	$effect(() => {
		late = false;
		if (!waiting) return;
		const timer = setTimeout(() => (late = true), 400);
		return () => clearTimeout(timer);
	});

	const svgText = $derived(picked.includes('svg') ? formattedSvg(svg) : '');
	const made = (id: OutputId): Partial<Made> => {
		const view = NEEDS[id];
		if (view) return views[view] ?? (broken ? { refused: broken } : {});
		return { text: id === 'svg' ? svgText : id === 'fence' ? fence : '' };
	};
	const found = $derived(
		picked.map((id) =>
			id === 'measure'
				? new Map<string, number[]>()
				: linesByNet(made(id).text ?? '', nets, new Map(made(id).nodes))
		)
	);
	$effect(() => {
		lines = { output0: found[0]!, output1: found[1]! };
	});

	const netAt = (map: Map<string, number[]>, line: number | undefined) =>
		line === undefined ? '' : (nets.find((net) => map.get(net.key)?.includes(line))?.key ?? '');
</script>

<div class="slots">
	{#each picked as view, index (index)}
		{@const info = OUTPUTS.find((item) => item.id === view)!}
		{@const output = made(view)}
		<section
			class="slot"
			data-view={view}
			data-cable-side="below"
			data-cable-text={'output' + index}
		>
			<header>
				<select
					aria-label={index ? t('Second output') : t('First output')}
					value={view}
					onchange={(event) => pick(index, event.currentTarget.value as OutputId)}
				>
					{#each OUTPUTS as item (item.id)}<option value={item.id}>{t(item.label)}</option>{/each}
				</select>
				{#if fresh[index]}<CheckNote check={output.check} />
				{:else if late || error}<span class="outdated">{t('Older than your text')}</span>{/if}
				{#if view !== 'measure' && output.text}
					<Copy text={output.text} disabled={!fresh[index]} />
				{/if}
			</header>
			{#if behind && (late || error)}<p class="older">
					{error
						? t('From the last drawing that compiled. Your newer source has an error.')
						: t('From the last drawing that compiled. Your newer text has not become a drawing.')}
				</p>{/if}
			{#if view === 'checks'}
				<div class="body prose-pane">{@render checks()}</div>
			{:else if view === 'nets'}
				<div class="body">
					<table>
						<thead>
							<tr>
								<th scope="col">{t('Net')}</th>
								<th scope="col">{t('Pins')}</th>
								<th scope="col">{t('Source lines')}</th>
							</tr>
						</thead>
						<tbody>
							{#each nets as net (net.key)}
								<tr class:on={follow.active.includes(net.key)}>
									<th scope="row">
										<button
											type="button"
											style={netStyle(net)}
											aria-pressed={net.key === follow.followed}
											onclick={() => follow.toggle(net.key)}
										>
											{net.name}
										</button>
									</th>
									<td>{net.pins.join(', ')}</td>
									<td>{net.lines.join(', ')}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else if output.refused}
				<div class="body prose-pane">
					<p>
						<strong>
							{t('{0} cannot hold this circuit', [
								view === 'kicad' ? 'KiCad' : view === 'json' ? 'JSON' : 'SPICE'
							])}
						</strong>
					</p>
					<p>{t('The exporter says: {0}', [sayRefusal(t, output.refused)])}</p>
					<p>{t('Your source and drawing are unchanged.')}</p>
				</div>
			{:else if view === 'measure'}
				{#if measured?.kind === 'ac' && Chart}
					<Chart result={measured} {nets} nodes={new Map(deck?.nodes)} {follow} />
				{:else}
					<div class="body prose-pane">
						{#if measured?.kind === 'dc'}
							<p>
								{t('Steady voltages, solved from the SPICE netlist with ideal parts.')}
							</p>
							<dl class="volts">
								{#each measured.volts as { node, volts } (node)}
									<dt>{node}</dt>
									<dd>{Number(volts.toPrecision(4))} V</dd>
								{/each}
								{#each measured.floating as node (node)}
									<dt>{node}</dt>
									<dd>{t('Not defined')}</dd>
								{/each}
							</dl>
							{#if measured.floating.length}
								<p>
									{t(
										'A voltage is not defined where no steady current can reach ground. A capacitor does not pass one.'
									)}
								</p>
							{/if}
							<p>{t('An estimate from a small solver in this page. It is not ngspice.')}</p>
						{:else if measured?.kind === 'none'}
							<p><strong>{t('This circuit cannot be measured here.')}</strong></p>
							<p>
								{t(measured.reason)}{measured.part ? ' (' + measured.part + ')' : ''}
							</p>
						{:else}<p>{t('Converting…')}</p>{/if}
					</div>
				{/if}
			{:else}
				<div class="body">
					<CodeEditor
						readonly
						compact
						language={LANGUAGES[view] ?? 'text'}
						value={output.text ?? ''}
						reveal={lineOffset(output.text ?? '', found[index]!.get(follow.followed)?.[0])}
						ariaLabel={info.label}
						lineNets={netMarks(found[index]!, nets, follow.active)}
						ontrace={(line) => (follow.hovered = netAt(found[index]!, line))}
						onpick={(line) => {
							const key = netAt(found[index]!, line);
							if (key) follow.toggle(key);
						}}
					/>
				</div>
				{#if view === 'svg' && workspace.mode !== 'full'}
					<p class="note">
						{t('This SVG output carries no pin names, so nets cannot be followed here.')}
					</p>
				{/if}
			{/if}
		</section>
	{/each}
</div>

<style>
	.slots {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--gutter);
		block-size: 100%;
		padding-inline-start: var(--gutter);
	}
	.slot {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
		overflow: hidden;
		border-radius: 6px;
		background: var(--bg-panel);
	}
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 4px 10px 4px 6px;
	}
	select {
		min-block-size: 32px;
		padding: 2px 6px;
		border: 0;
		border-radius: 4px;
		background: transparent;
		color: var(--ink);
		font-size: var(--text-sm);
		font-weight: 700;
	}
	header > :global(.check) {
		flex: 1;
		min-inline-size: 0;
		overflow: hidden;
		text-align: end;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	header > :global(.check .missing) {
		display: inline;
		margin-inline-start: 6px;
	}
	.outdated {
		flex: 1;
		font-size: var(--text-2xs);
		text-align: end;
	}
	.volts {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 4px 18px;
		margin: 0 0 12px;
		font-family: var(--font-mono);
	}
	.volts dd {
		margin: 0;
	}
	select:hover {
		background: var(--wash);
	}
	.older,
	.note {
		margin: 0;
		padding: 4px 12px;
		font-size: 0.8125rem;
	}
	.older {
		background: var(--warn-bg);
	}
	.note {
		color: var(--ink-mute);
	}
	.body {
		flex: 1;
		min-block-size: 0;
		overflow: auto;
		background: var(--bg);
	}
	.body :global(.editor) {
		block-size: 100%;
		min-block-size: 0;
		border: 0;
		border-radius: 0;
		background: var(--bg);
	}
	.body :global(.gutter) {
		border: 0;
		background: transparent;
	}
	.prose-pane {
		padding: 0.75rem 1rem;
		font-size: var(--text-sm);
	}
	table {
		inline-size: 100%;
		border-collapse: collapse;
		font-size: 0.8125rem;
	}
	th,
	td {
		padding: 0.4rem 0.75rem;
		text-align: start;
		vertical-align: top;
		border-block-end: 1px solid var(--line);
	}
	td {
		font-family: var(--font-mono);
		overflow-wrap: anywhere;
	}
	tr.on {
		background: var(--wash);
	}
	table button {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: 24px;
		font: 600 0.8125rem var(--font-mono);
	}
	table button::before {
		content: '';
		inline-size: 18px;
		block-size: 8px;
		border-radius: 1px;
		background: var(--net);
	}
	@media (max-width: 860px) {
		.slots {
			grid-template-columns: minmax(0, 1fr);
			padding: 0;
		}
		.slot {
			border-radius: 0;
		}
		.slot:nth-child(2) {
			display: none;
		}
		select {
			min-block-size: 44px;
		}
	}
</style>
