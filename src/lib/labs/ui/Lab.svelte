<script lang="ts">
	/**
	 * A lab: one source, and everything it means.
	 *
	 * What the reader changes stands on the left, what answers stands on the right, and the nets
	 * between them join the two. Each control writes to the source and to nothing else, so the
	 * source always explains the picture.
	 */
	import { onMount, tick, untrack } from 'svelte';
	import CodeEditor from '#lib/components/CodeEditor.svelte';
	import Cables from '#lib/continuity/Cables.svelte';
	import NetStrip from '#lib/continuity/NetStrip.svelte';
	import { netMarks } from '#lib/continuity/nets.ts';
	import { useLanguage } from '#lib/i18n/index.ts';
	import {
		applyChanges,
		labelOf,
		quantity,
		say,
		setQuantity,
		setSetting,
		setType,
		type Change
	} from '../bench.ts';
	import { read } from '../readings.ts';
	import type { Knob, LabPage, LabView } from '../types.ts';
	import Plot from './Plot.svelte';
	import Quantum from './Quantum.svelte';
	import { LabMemory, type Note } from '../memory.svelte.ts';
	import { LabSession } from './session.svelte.ts';
	import Stage from './Stage.svelte';
	import Sweep from './Sweep.svelte';
	import Traces from './Traces.svelte';
	import Transport from './Transport.svelte';
	import { changesOf, sayReading, spectrum } from './words.ts';
	const { t } = useLanguage();

	let { page }: { page: LabPage } = $props();
	/* The page remounts this component for another lab. */
	const session = new LabSession(untrack(() => page));
	const { follow } = session;
	/** The source as it stands, for a page that wants to copy it. */
	export const currentSource = (): string => session.source;
	let memory = $state.raw<LabMemory>();
	const saved = $derived(memory?.of(page.id));

	let root = $state<HTMLElement>();
	let paper = $state<'source' | 'form' | 'parts' | 'engine'>('source');
	let guide = $state<'lesson' | 'faults'>('lesson');
	let current = $state(0);
	let answer = $state<number>();
	/** The fault that is in the source now, while the reader looks for it. */
	let hunting = $state<number>();
	let told = $state(false);
	/** The source from before the last step, fault or reset. */
	let before = $state<string>();
	/** The drawing takes the place of the results, for a circuit that needs the height. */
	let tall = $state(false);
	/** What small screens show. */
	let pane = $state<'guide' | 'source' | 'drawing'>('guide');

	const step = $derived(page.steps[current]!);
	const fault = $derived(hunting === undefined ? undefined : page.faults[hunting]);
	const hidden = $derived(Boolean(fault && !told));
	const form = $derived(session.run.form);
	const formLines = $derived(
		new Map(session.nets.map((net) => [net.key, form.lines[net.id] ?? []]))
	);
	const shownLines = $derived(paper === 'form' ? formLines : session.lines);

	/** The value on each wire's line, and the current through each part's. */
	const notes = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built fresh, never changed later
		const found = new Map<number, string>();
		if (!session.live || session.source !== shownSource) return found;
		for (const net of session.nets) {
			const text = session.say(net);
			if (!text) continue;
			for (const line of net.lines)
				if (session.source.split('\n')[line - 1]?.includes('->')) found.set(line - 1, text);
		}
		for (const part of session.lab.parts) {
			const amps = session.run.currents[part.id]?.[session.moment];
			if (amps !== undefined) found.set(part.line - 1, say(Math.abs(amps) < 1e-9 ? 0 : amps, 'A'));
		}
		return found;
	});
	/** The source that the present run came from. */
	let shownSource = $state(untrack(() => page.source));
	$effect(() => {
		void session.lab;
		shownSource = untrack(() => (session.failure ? shownSource : session.source));
	});

	/** What fits between the panes: the nets of the section, and those with a trace before others. */
	const ROOM = 14;
	const traced = untrack(() => new Set(page.lanes.flatMap((entry) => entry.split(' '))));
	const strip = $derived.by(() => {
		const near = session.near.filter((net) => net.colour !== 0);
		const first = near.filter((net) => traced.has(net.name));
		const rest = near.filter((net) => !traced.has(net.name));
		const chosen = new Set(near.length <= ROOM ? near : [...first, ...rest].slice(0, ROOM));
		return session.nets.filter((net) => chosen.has(net) || follow.active.includes(net.key));
	});
	const values = $derived(new Map(strip.map((net) => [net.key, session.say(net)])));
	const lanes = $derived.by(() => {
		void [session.view, session.run, follow.followed];
		const rows = [...(root?.querySelectorAll('[data-lane]') ?? [])];
		return new Map(
			session.nets.map((net) => [
				net.key,
				rows.flatMap((row, i) => (row.getAttribute('data-lane') === net.key ? [i] : []))
			])
		);
	});

	const buses = $derived(new Map(session.lab.buses.map((bus) => [bus.name, bus.nets])));
	const results = $derived(
		page.readings.map((reading) => (session.live ? read(session.run, reading, buses) : undefined))
	);

	const engines = {
		circuit: () => import('../engine/circuit.ts?raw'),
		logic: () => import('../engine/logic.ts?raw'),
		quantum: () => import('../engine/quantum.ts?raw'),
		states: () => import('../engine/states.ts?raw')
	};
	let engine = $state('');
	async function openEngine(): Promise<void> {
		paper = 'engine';
		engine = (await engines[session.run.engine]()).default;
	}

	function enter(index: number): void {
		current = index;
		answer = undefined;
		const next = page.steps[index]!;
		session.section = next.section ?? '';
		session.view = next.view ?? page.views[0]!;
		session.followName(next.follow);
		session.playing = false;
		session.show(next.at, next.window);
	}
	function move(index: number): void {
		memory?.keep(page.id, { steps: [...new Set([...(saved?.steps ?? []), current, index])] });
		enter(index);
	}
	function edit(changes: readonly Change[]): void {
		before = session.source;
		session.write(applyChanges(session.source, changes) ?? applyChanges(page.source, changes)!);
		paper = 'source';
		void showFirst(changes);
	}
	async function showFirst(changes: readonly Change[]): Promise<void> {
		await tick();
		const at = session.source.indexOf(changes[0]?.put ?? '');
		if (at >= 0) showLine(session.source.slice(0, at).split('\n').length);
	}
	const applied = $derived(
		Boolean(step.change?.edits.every(({ put }) => session.source.includes(put)))
	);
	function hunt(index: number): void {
		before = page.source;
		hunting = index;
		told = false;
		session.write(applyChanges(page.source, page.faults[index]!.edits)!);
	}
	/* The hunt ends when none of the wrong text is left in the source. */
	const repaired = $derived(
		Boolean(fault && fault.edits.every(({ find }) => session.source.includes(find)))
	);
	$effect(() => {
		if (!repaired || hunting === undefined || told) return;
		untrack(() => {
			told = true;
			memory?.keep(page.id, { found: [...new Set([...(saved?.found ?? []), hunting!])] });
		});
	});
	function reset(): void {
		before = session.source;
		hunting = undefined;
		session.write(page.source);
	}

	const RANGE = 400;
	const shareOf = ({ from, to, scale }: Knob, value: number) =>
		(scale === 'ratio'
			? Math.log(value / from) / Math.log(to / from)
			: (value - from) / (to - from)) * RANGE;
	function turn(knob: Knob, share: number): void {
		const { from, to, scale, step: least = (to - from) / RANGE } = knob;
		const raw =
			scale === 'ratio'
				? from * (to / from) ** (share / RANGE)
				: from + ((to - from) * share) / RANGE;
		const value =
			scale === 'ratio'
				? Number(raw.toPrecision(2))
				: Number((Math.round(raw / least) * least).toPrecision(6));
		session.write(setQuantity(session.source, knob.part, knob.unit, value), 60);
	}
	const inputs = $derived(session.lab.parts.filter((part) => part.kind === 'logic'));
	const flip = (id: string, level: string) =>
		session.write(setType(session.source, id, level === 'high' ? 'low' : 'high'));
	function onpart(id: string): void {
		const part = session.lab.parts.find((item) => item.id === id);
		if (!part) return;
		if (part.kind === 'logic') return flip(id, part.variant);
		session.part = id;
		showLine(part.line);
	}
	function showLine(line: number): void {
		paper = 'source';
		void tick().then(() => {
			reveal(line - 1);
			pointed = line - 1;
		});
	}
	/** Scroll to a zero-based line, unless it shows already. */
	function reveal(line: number): void {
		const field = root?.querySelector<HTMLTextAreaElement>('.source textarea');
		if (!field) return;
		const height = parseFloat(getComputedStyle(field).lineHeight);
		const top = line * height;
		if (top < field.scrollTop || top > field.scrollTop + field.clientHeight - 2 * height)
			field.scrollTop = Math.max(0, top - field.clientHeight / 3);
	}
	let pointed = $state<number>();
	/* Bring the chosen net, or else the chosen section, into the part of the source that shows. */
	let lastNet = '';
	let lastSection = '';
	$effect(() => {
		const { followed } = follow;
		const { section } = session;
		const { lines, lab } = untrack(() => session);
		const text = untrack(() => session.source).split('\n');
		let wanted: number | undefined;
		if (followed && followed !== lastNet) {
			const own = lines.get(followed) ?? [];
			wanted = own.find((line) => text[line]?.includes('->')) ?? own[0];
		} else if (section && section !== lastSection)
			wanted = (lab.sections.find((item) => item.name === section)?.from ?? 1) - 1;
		[lastNet, lastSection] = [followed, section];
		if (wanted !== undefined) void tick().then(() => reveal(wanted!));
	});
	const kept = $derived(saved?.notes ?? []);
	function keep(): void {
		const note: Note = {
			source: session.source,
			changes: changesOf(page.source, session.source, session.changed),
			values: results
		};
		memory?.keep(page.id, { notes: [...kept, note].slice(-12) });
		session.view = 'notes';
	}
	function another(): void {
		const now = Number(/\d+/.exec(/^\/\/! shot (.*)$/m.exec(session.source)?.[1] ?? '')?.[0] ?? 1);
		session.write(setSetting(session.source, 'shot', String(now + 1)));
	}

	const VIEWS: Record<LabView, string> = {
		traces: 'Traces',
		state: 'Quantum state',
		sweep: 'Sweep',
		spectrum: 'Spectrum',
		along: 'Along the cable',
		notes: 'Notebook'
	};
	const views = $derived<LabView[]>([
		...page.views.filter((view) => view !== 'state' || session.run.engine === 'quantum'),
		'notes'
	]);
	/** A pasted circuit can take away the view that was open. */
	const shown = $derived(views.includes(session.view) ? session.view : views[0]!);
	const tones = $derived.by(() => {
		if (shown !== 'spectrum' || !page.spectrum || !session.live) return [];
		const track = session.run.tracks.find((item) => item.name === page.spectrum!.net);
		const trace = track && session.run.values[track.id];
		return trace ? spectrum(session.run.at, trace, page.spectrum.upto) : [];
	});
	const cable = $derived(
		(page.along ?? []).flatMap((name, i) => {
			const track = session.run.tracks.find((item) => item.name === name);
			const value = track && session.run.values[track.id]?.[session.moment];
			return value === undefined ? [] : [[i, value] as const];
		})
	);

	onMount(() => {
		memory = new LabMemory();
		const { source } = memory.of(page.id);
		if (source) session.source = source;
		enter(0);
		void session.start();
		return () => session.stop();
	});
	/* A changed source waits here for the reader's next visit. It never leaves this browser. */
	$effect(() => {
		const { source } = session;
		if (!memory || hunting !== undefined) return;
		const keepSource = source === page.source ? undefined : source;
		const timer = setTimeout(() => memory?.keep(page.id, { source: keepSource }), 600);
		return () => clearTimeout(timer);
	});
</script>

{#snippet diff(changes: readonly Change[])}
	<div class="diff">
		{#each changes as { find, put }, index (index)}
			{#each find.split('\n') as line, i (i)}<code class="old">{line}</code>{/each}
			{#each put.split('\n') as line, i (i)}<code class="new">{line}</code>{/each}
		{/each}
	</div>
{/snippet}

<div
	class="bench"
	bind:this={root}
	data-pane={pane}
	data-lab={page.id}
	data-live={session.live}
	class:tall
>
	<div class="panes" role="group" aria-label={t('Parts of the lab')}>
		{#each [['guide', 'Lesson'], ['source', 'Source'], ['drawing', 'Circuit']] as const as [id, name] (id)}
			<button type="button" aria-pressed={pane === id} onclick={() => (pane = id)}>
				{t(name)}
			</button>
		{/each}
	</div>

	<section class="guide" aria-label={t('Lesson')}>
		<div class="tabs">
			<button type="button" aria-pressed={guide === 'lesson'} onclick={() => (guide = 'lesson')}>
				{t('Lesson')}
			</button>
			{#if page.faults.length}
				<button type="button" aria-pressed={guide === 'faults'} onclick={() => (guide = 'faults')}>
					{t('Find the fault')}
				</button>
			{/if}
			{#if guide === 'lesson'}
				<div class="walk">
					<button
						type="button"
						aria-label={t('Previous step')}
						disabled={!current}
						onclick={() => move(current - 1)}
					>
						←
					</button>
					<span>{t('{0} of {1}', [current + 1, page.steps.length])}</span>
					<button
						type="button"
						aria-label={t('Next step')}
						disabled={current === page.steps.length - 1}
						onclick={() => move(current + 1)}
					>
						→
					</button>
				</div>
			{/if}
		</div>
		<div class="words">
			{#if guide === 'lesson'}
				<h2>{step.title}</h2>
				<!-- eslint-disable-next-line svelte/no-at-html-tags -- the site's own text, rendered on the server -->
				<div class="prose">{@html step.html}</div>
				{#if step.ask}
					<fieldset>
						<legend>{step.ask.question}</legend>
						{#each step.ask.answers as choice, index (index)}
							<label class:right={answer !== undefined && index === step.ask.right}>
								<input type="radio" name="answer-{current}" value={index} bind:group={answer} />
								{choice}
							</label>
						{/each}
						{#if answer !== undefined}
							<p role="status">
								<b>{answer === step.ask.right ? t('That is right.') : t('That is not it.')}</b>
								{step.ask.why}
							</p>
						{/if}
					</fieldset>
				{/if}
				{#if step.change}
					{@render diff(step.change.edits)}
					<button
						type="button"
						class="btn primary"
						onclick={() =>
							applied ? session.write(before ?? page.source) : edit(step.change!.edits)}
					>
						{applied ? t('Put the line back') : step.change.label}
					</button>
				{/if}
			{:else}
				<p>
					{t(
						'Each button puts one fault into the source. Follow the nets until you find the line that is wrong, and repair it in the source.'
					)}
				</p>
				<ol class="faults">
					{#each page.faults as item, index (index)}
						<li>
							<p>
								{item.symptom}
								{#if saved?.found.includes(index)}<small>{t('Found')}</small>{/if}
							</p>
							{#if hunting !== index}
								<button type="button" class="btn" onclick={() => hunt(index)}>
									{t('Put this fault in')}
								</button>
							{:else if told}
								<p role="status">
									<b>{repaired ? t('Repaired.') : t('This is the line.')}</b>
									{item.why}
								</p>
								{@render diff(item.edits)}
								{#if !repaired}
									<button type="button" class="btn" onclick={reset}>{t('Repair it')}</button>
								{/if}
							{:else}
								<button type="button" class="btn" onclick={() => (told = true)}>
									{t('Show me the line')}
								</button>
							{/if}
						</li>
					{/each}
				</ol>
			{/if}
		</div>
	</section>

	<section
		class="source"
		aria-label={t('Source')}
		data-cable-side="left"
		data-cable-text={paper === 'form' ? 'form' : 'source'}
	>
		<div class="tabs">
			<button type="button" aria-pressed={paper === 'source'} onclick={() => (paper = 'source')}>
				schemd
			</button>
			<button type="button" aria-pressed={paper === 'form'} onclick={() => (paper = 'form')}>
				{t(form.name)}
			</button>
			<button type="button" aria-pressed={paper === 'parts'} onclick={() => (paper = 'parts')}>
				{t('Part by part')}
			</button>
			<button type="button" aria-pressed={paper === 'engine'} onclick={openEngine}>
				{t('Engine')}
			</button>
			{#if session.source !== page.source && !hidden}
				<button type="button" class="reset" onclick={reset}>{t('Reset')}</button>
			{/if}
		</div>
		<div class="text">
			{#if paper === 'source'}
				<CodeEditor
					bind:value={session.source}
					compact
					ariaLabel={t('Source of this lab')}
					lineNets={netMarks(session.lines, session.nets, follow.active)}
					lineNotes={notes}
					mappedLines={hidden ? undefined : new Set(session.changed)}
					mappedLine={pointed}
					errorLine={session.failure?.line === undefined ? undefined : session.failure.line - 1}
					onedit={() => {
						pointed = undefined;
						session.soon(350);
					}}
					ontrace={(line) => (follow.hovered = follow.onLine(session.lines, line))}
				/>
			{:else if paper === 'form'}
				<CodeEditor
					value={form.text}
					readonly
					compact
					language={form.language}
					ariaLabel={t(form.name)}
					lineNets={netMarks(formLines, session.nets, follow.active)}
					ontrace={(line) => (follow.hovered = follow.onLine(formLines, line))}
					onpick={(line) => follow.toggle(follow.onLine(formLines, line))}
				/>
			{:else if paper === 'parts'}
				<div class="table">
					<table>
						<thead>
							<tr><th>{t('Part')}</th><th>{t('What it does')}</th></tr>
						</thead>
						<tbody>
							{#each session.run.models as model (model.part)}
								{@const amps = session.run.currents[model.part]?.[session.moment]}
								<tr>
									<th scope="row">
										<button type="button" onclick={() => showLine(model.line)}>{model.part}</button>
									</th>
									<td>
										{t(model.law, model.values)}
										{#if amps !== undefined && session.live}
											<span>{t('Now {0}', [say(Math.abs(amps) < 1e-9 ? 0 : amps, 'A')])}</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<CodeEditor value={engine} readonly compact language="ts" ariaLabel={t('Engine')} />
			{/if}
		</div>
		{#if session.failure}
			<p class="problem" role="alert">{t(session.failure.message)}</p>
		{:else if session.run.problems.length}
			<div class="problem" role="alert">
				{#each session.run.problems.slice(0, 3) as problem, index (index)}
					<p>
						{#if problem.line}<button type="button" onclick={() => showLine(problem.line!)}>
								{t('Line {0}', [problem.line])}
							</button>{/if}
						{t(problem.says, [problem.part ?? ''])}
					</p>
				{/each}
			</div>
		{/if}
		{#if page.knobs.length || inputs.length}
			<div class="knobs" role="group" aria-label={t('Values you can change')}>
				{#each page.knobs as knob, index (index)}
					{@const value = quantity(labelOf(session.source, knob.part) ?? '', knob.unit)}
					{#if value !== undefined}
						<label>
							<b>{knob.part}</b>
							<input
								type="range"
								min="0"
								max={RANGE}
								value={shareOf(knob, value)}
								aria-valuetext={say(value, knob.unit)}
								oninput={(event) => turn(knob, Number(event.currentTarget.value))}
							/>
							<span>{say(value, knob.unit)}</span>
						</label>
					{/if}
				{/each}
				{#if inputs.length}
					<div class="inputs">
						{#each inputs as input (input.id)}
							<button
								type="button"
								aria-pressed={input.variant === 'high'}
								onclick={() => flip(input.id, input.variant)}
							>
								<b>{input.id}</b>
								{input.variant === 'high' ? 1 : 0}
							</button>
						{/each}
					</div>
				{/if}
			</div>
		{/if}
	</section>

	<div class="nets">
		<NetStrip
			nets={strip}
			{values}
			followed={follow.followed}
			bind:hovered={() => follow.hovered, (key) => (follow.hovered = key)}
			onfollow={(key) => (follow.picked = key)}
		/>
	</div>

	<section class="drawing" aria-label={t('Circuit')} data-cable-side="drawing">
		<Stage {session} {onpart} bind:tall />
	</section>
	<div class="time"><Transport {session} online={showLine} /></div>
	<section
		class="lens"
		aria-label={t('Results')}
		data-cable-side={shown === 'traces' ? 'right' : undefined}
		data-cable-text="lanes"
	>
		<div class="tabs">
			{#each views as view (view)}
				<button type="button" aria-pressed={shown === view} onclick={() => (session.view = view)}>
					{t(VIEWS[view])}{view === 'notes' && kept.length ? ` (${kept.length})` : ''}
				</button>
			{/each}
			<dl>
				{#each page.readings as reading, index (index)}
					<div>
						<dt>{reading.name}</dt>
						<dd>{session.live ? sayReading(results[index], reading.unit) : ''}</dd>
					</div>
				{/each}
			</dl>
			<button type="button" class="btn" disabled={!session.live} onclick={keep}>
				{t('Keep this run')}
			</button>
		</div>
		<div class="body">
			{#if shown === 'traces'}
				<Traces {session} />
			{:else if shown === 'state'}
				<Quantum {session} onshot={another} />
			{:else if shown === 'sweep'}
				<Sweep {session} />
			{:else if shown === 'spectrum'}
				{#if tones.length}
					<div class="chart">
						<p>
							{t('Level of each frequency in {0}, in decibels above one volt.', [
								page.spectrum!.net
							])}
						</p>
						<Plot
							points={tones}
							xs={(value) => say(value, 'Hz')}
							ys={(value) => Math.round(value) + ' dB'}
							label={t('Spectrum of {0}', [page.spectrum!.net])}
						/>
					</div>
				{/if}
			{:else if shown === 'along'}
				{#if cable.length}
					<div class="chart">
						<p>{t('The voltage at each point of the cable at {0}.', [say(session.now, 's')])}</p>
						<Plot
							points={cable}
							xs={(value) => page.along![Math.round(value)] ?? ''}
							ys={(value) => say(value, 'V')}
							dots
							label={t('Voltage along the cable')}
						/>
					</div>
				{/if}
			{:else}
				<div class="table notebook">
					{#if kept.length}
						<table>
							<thead>
								<tr>
									<th>{t('Changed lines')}</th>
									{#each page.readings as reading, index (index)}<th>{reading.name}</th>{/each}
									<th><span class="sr-only">{t('Actions')}</span></th>
								</tr>
							</thead>
							<tbody>
								{#each kept as note, row (row)}
									<tr>
										<td>
											{#each note.changes as line, index (index)}<code>{line}</code>{:else}{t(
													'The lab as it came'
												)}{/each}
										</td>
										{#each page.readings as reading, index (index)}
											<td>{sayReading(note.values[index], reading.unit)}</td>
										{/each}
										<td>
											<button type="button" onclick={() => session.write(note.source)}>
												{t('Open')}
											</button>
											<button
												type="button"
												onclick={() =>
													memory?.keep(page.id, {
														notes: kept.filter((_, index) => index !== row)
													})}
											>
												{t('Remove')}
											</button>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{:else}
						<p>
							{t('Keep a run to compare it with later ones. The notebook stays in this browser.')}
						</p>
					{/if}
				</div>
			{/if}
		</div>
	</section>
	<Cables
		{root}
		nets={strip}
		shown={follow.active}
		active={follow.active}
		lines={{ source: shownLines, form: formLines, lanes }}
	/>
</div>

<style>
	.bench {
		position: relative;
		display: grid;
		grid-template-columns: minmax(380px, 29rem) 158px minmax(0, 1fr);
		grid-template-rows: fit-content(28rem) minmax(0, 1fr) auto minmax(0, 17.5rem);
		column-gap: 0;
		row-gap: 8px;
		block-size: max(720px, calc(100dvh - var(--header-h) - 92px));
	}
	section {
		display: flex;
		flex-direction: column;
		min-block-size: 0;
		min-inline-size: 0;
		border-radius: var(--radius-md);
		background: var(--bg-panel);
		overflow: hidden;
	}
	.guide {
		grid-area: 1 / 1;
		min-block-size: 12rem;
	}
	.source {
		grid-area: 2 / 1 / 5 / 2;
	}
	.nets {
		grid-area: 1 / 2 / -1 / 3;
		position: relative;
		z-index: 4;
		display: flex;
		flex-direction: column;
		justify-content: center;
		inline-size: 108px;
		margin-inline: auto;
		min-block-size: 0;
	}
	.drawing {
		grid-area: 1 / 3 / 3 / 4;
	}
	.time {
		grid-area: 3 / 3;
		border-radius: var(--radius-md);
		background: var(--bg-panel);
	}
	.lens {
		grid-area: 4 / 3;
	}
	@media (min-width: 861px) {
		.tall {
			grid-template-rows: fit-content(28rem) minmax(0, 1fr) auto;
		}
		.tall .source {
			grid-row: 2 / 4;
		}
		.tall .lens {
			display: none;
		}
	}
	.tabs {
		display: flex;
		flex: none;
		align-items: center;
		gap: 2px;
		min-block-size: 38px;
		padding: 4px 8px;
	}
	.tabs > button:not(.btn),
	.walk button {
		min-block-size: 30px;
		padding: 2px 9px;
		border-radius: 4px;
		font-size: 0.8125rem;
		color: var(--ink-mute);
		white-space: nowrap;
	}
	.tabs > button:not(.btn):hover,
	.walk button:hover:not(:disabled) {
		color: var(--ink);
		background: var(--wash);
	}
	.tabs > button[aria-pressed='true']:not(.btn) {
		border-radius: 0;
		box-shadow: inset 0 -2px var(--accent);
		color: var(--ink);
		font-weight: 600;
	}
	.reset {
		margin-inline-start: auto;
	}
	.walk {
		display: flex;
		align-items: center;
		margin-inline-start: auto;
		font-size: 0.8125rem;
		font-variant-numeric: tabular-nums;
	}
	.walk button {
		color: var(--ink);
		font-size: 1rem;
	}
	.walk button:disabled {
		color: var(--line-strong);
	}
	.words {
		flex: 1;
		min-block-size: 0;
		padding: 6px 16px 14px;
		overflow-y: auto;
		font-size: 0.9375rem;
		line-height: 1.5;
	}
	h2 {
		margin: 0 0 6px;
		font-size: 1.125rem;
		line-height: 1.3;
	}
	.prose :global(p) {
		margin: 0 0 8px;
	}
	.words p {
		margin: 0 0 8px;
	}
	fieldset {
		margin: 6px 0 10px;
		padding: 0;
		border: 0;
	}
	legend {
		margin-block-end: 4px;
		padding: 0;
		font-weight: 600;
	}
	fieldset label {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding: 3px 6px;
		border-radius: 4px;
	}
	fieldset label.right {
		background: color-mix(in srgb, var(--accent) 14%, transparent);
	}
	fieldset p {
		margin-block-start: 6px;
	}
	.diff {
		margin-block: 0 8px;
		border-radius: 4px;
		background: var(--bg-inset);
		overflow-x: auto;
	}
	.diff code {
		display: block;
		inline-size: max-content;
		min-inline-size: 100%;
		padding: 2px 8px;
		background: none;
		font: 0.75rem/1.5 var(--font-mono);
		white-space: pre;
	}
	.old::before {
		content: '− ';
	}
	.new::before {
		content: '+ ';
	}
	.diff .old {
		color: var(--ink-mute);
		text-decoration: line-through;
	}
	.diff .new {
		background: color-mix(in srgb, var(--mark) 16%, transparent);
	}
	.faults {
		margin: 0;
		padding-inline-start: 1.3em;
	}
	.faults li {
		margin-block-end: 12px;
	}
	small {
		margin-inline-start: 6px;
		padding: 1px 6px;
		border-radius: 3px;
		background: var(--wash);
	}
	.text {
		flex: 1;
		min-block-size: 0;
		--editor-min: 0;
	}
	.text :global(.editor) {
		border: 0;
		border-radius: 0;
		background: var(--bg);
	}
	.text :global(.gutter) {
		border: 0;
		background: transparent;
	}
	.problem {
		flex: none;
		margin: 0;
		padding: 7px 14px;
		background: color-mix(in srgb, var(--danger) 12%, var(--bg-panel));
		font-size: 0.8125rem;
	}
	.problem p {
		margin: 0;
	}
	.problem button {
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.knobs {
		flex: none;
		max-block-size: 11rem;
		padding: 7px 12px;
		overflow-y: auto;
	}
	.knobs label {
		display: grid;
		grid-template-columns: 4.4rem minmax(0, 1fr) 5rem;
		align-items: center;
		gap: 8px;
		min-block-size: 27px;
		font: 0.8125rem var(--font-mono);
	}
	.knobs label span {
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	.knobs input {
		inline-size: 100%;
		accent-color: var(--accent);
	}
	.inputs {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.inputs button {
		min-block-size: 30px;
		padding: 2px 8px;
		border: 1px solid var(--line-strong);
		border-radius: 4px;
		font: 0.8125rem var(--font-mono);
	}
	.inputs button[aria-pressed='true'] {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--accent-ink);
	}
	.lens .tabs {
		flex-wrap: wrap;
	}
	.lens .btn {
		min-block-size: 30px;
		font-size: 0.8125rem;
	}
	dl {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		justify-content: end;
		gap: 2px 18px;
		margin: 0;
		padding-inline: 10px;
		font-size: 0.8125rem;
	}
	dl div {
		display: flex;
		gap: 6px;
	}
	dt {
		color: var(--ink-mute);
	}
	dd {
		margin: 0;
		font: 600 0.8125rem/1.5 var(--font-mono);
		font-variant-numeric: tabular-nums;
	}
	.body {
		flex: 1;
		min-block-size: 0;
		border-block-start: 1px solid var(--line);
	}
	.chart {
		display: flex;
		flex-direction: column;
		block-size: 100%;
		padding: 8px 12px;
	}
	.chart :global(.plot) {
		flex: 1;
	}
	.chart p,
	.notebook p {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--ink-mute);
	}
	.table {
		block-size: 100%;
		overflow: auto;
	}
	.notebook > p {
		padding: 14px;
	}
	table {
		inline-size: 100%;
		border-collapse: collapse;
		font-size: 0.8125rem;
	}
	th,
	td {
		padding: 6px 12px;
		border-block-end: 1px solid var(--line);
		text-align: start;
		vertical-align: top;
	}
	thead th {
		position: sticky;
		inset-block-start: 0;
		background: var(--bg-panel);
	}
	tbody th button {
		font: 600 0.8125rem var(--font-mono);
		text-decoration: underline;
		text-decoration-color: var(--line-strong);
		text-underline-offset: 3px;
	}
	td span {
		display: block;
		color: var(--ink-mute);
		font-family: var(--font-mono);
	}
	td code {
		display: block;
		background: none;
		white-space: nowrap;
	}
	td button {
		margin-inline-end: 10px;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.panes {
		display: none;
	}
	@media (max-width: 1180px) and (min-width: 861px) {
		.bench {
			grid-template-columns: minmax(330px, 22rem) 132px minmax(0, 1fr);
		}
	}
	@media (max-width: 860px) {
		.bench {
			--cables: none;
			display: flex;
			flex-direction: column;
			block-size: auto;
		}
		.panes {
			position: sticky;
			inset-block-start: var(--header-h);
			z-index: 5;
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			background: var(--bg);
		}
		.panes button {
			min-block-size: 44px;
			border-block-end: 3px solid var(--line);
			color: var(--ink-mute);
			font-weight: 600;
		}
		.panes button[aria-pressed='true'] {
			border-block-end-color: var(--accent);
			color: var(--ink);
		}
		.bench[data-pane='guide'] > .source,
		.bench[data-pane='source'] > .guide,
		.bench[data-pane='drawing'] > :is(.guide, .source) {
			display: none;
		}
		.source {
			block-size: 30rem;
		}
		.drawing {
			block-size: 24rem;
		}
		.lens {
			min-block-size: 18rem;
		}
		.words {
			overflow: visible;
		}
		.nets {
			order: 1;
			inline-size: auto;
			margin: 0;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.nets :global([data-strip]) {
			flex-direction: row;
			overflow: visible;
			inline-size: max-content;
		}
		.nets :global([data-strip] button) {
			min-block-size: 44px;
		}
		.drawing,
		.time,
		.lens {
			order: 2;
		}
		.tabs > button:not(.btn),
		.walk button,
		.inputs button {
			min-block-size: 40px;
			min-inline-size: 40px;
		}
		.tabs {
			overflow-x: auto;
		}
		.knobs label {
			min-block-size: 40px;
		}
	}
</style>
