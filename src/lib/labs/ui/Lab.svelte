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
		changedLines,
		labelOf,
		placeOf,
		quantity,
		readBench,
		reverse,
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
	const place = $derived(page.linked ?? page.id);
	const saved = $derived(memory?.of(place));

	let root = $state<HTMLElement>();
	let paper = $state<'source' | 'form' | 'parts' | 'engine'>('source');
	let guide = $state<'lesson' | 'faults'>('lesson');
	let current = $state(0);
	let answer = $state<number>();
	/** The fault that is in the source now, while the reader looks for it. */
	let hunting = $state<number>();
	let told = $state(false);
	/** The reader's own source, while an example stands in the editor. */
	let aside = $state<string>();
	/** A source that was replaced as a whole, and what replaced it. */
	let replaced = $state<{ from: string; to: string }>();
	/** What the reader made of a shared circuit on an earlier visit. */
	let earlier = $state<string>();
	/** What the editor held at first. A message about the link goes away with the first edit. */
	let opening = $state(untrack(() => page.source));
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

	/** Only these two texts have lines that belong to a net. */
	const PAPERS = {
		source: () => session.lines,
		form: () => formLines,
		parts: () => new Map(),
		engine: () => new Map()
	};

	/** The value on each wire's line, and the current through each part's. */
	const notes = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- built fresh, never changed later
		const found = new Map<number, string>();
		if (session.state !== 'current') return found;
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
		page.readings.map((reading) => (session.whole ? read(session.run, reading, buses) : undefined))
	);

	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- cache of static source files
	const engineText = new Map<string, Promise<string>>();
	const loadEngine = (name: string): Promise<string> => {
		let pending = engineText.get(name);
		if (!pending) {
			/* A failed request is forgotten, so the next visit to the tab asks again. */
			pending = fetch(`/api/lab-engine/${name}`)
				.then((res) => (res.ok ? res.text() : ''))
				.catch(() => '')
				.then((text) => {
					if (!text) engineText.delete(name);
					return text;
				});
			engineText.set(name, pending);
		}
		return pending;
	};
	/* A source without parts has none of these tabs. */
	$effect(() => {
		if (session.empty) paper = 'source';
	});
	let engine = $state.raw<{ name: string; text: string }>();
	/* The circuit can change its engine while the tab is open. A file that arrives late is dropped. */
	$effect(() => {
		const { engine: name } = session.run;
		if (paper !== 'engine' || untrack(() => engine?.name) === name) return;
		let wanted = true;
		void loadEngine(name).then((text) => {
			if (wanted && text) engine = { name, text };
		});
		return () => (wanted = false);
	});

	function enter(index: number): void {
		current = index;
		answer = undefined;
		const next = page.steps[index]!;
		session.section = next.section ?? '';
		session.overview = false;
		/* Always a new list, so that the drawing knows that a step asks for it. */
		session.frame = [...(next.frame ?? [])];
		session.view = next.view ?? page.views[0]!;
		session.followName(next.follow);
		session.playing = false;
		session.show(next.at, next.window);
	}
	function move(index: number): void {
		memory?.keep(place, ({ steps }) => ({ steps: [...new Set([...steps, current, index])] }));
		enter(index);
	}
	/* Every change is made to the source as it stands, and taken back the same way. */
	const forth = $derived(step.change && applyChanges(session.source, step.change.edits));
	const back = $derived(step.change && applyChanges(session.source, reverse(step.change.edits)));
	function edit(source: string, changes: readonly Change[]): void {
		session.write(source);
		paper = 'source';
		const at = placeOf(source, changes[0]?.put ?? '');
		if (at !== undefined) point(source.slice(0, at).split('\n').length);
	}
	/** Put an example in the editor and keep the reader's own source until they come back. */
	function example(source: string): void {
		aside ??= session.source;
		session.write(source);
	}
	function leaveExample(): void {
		hunting = undefined;
		if (aside === undefined) return;
		replaced = { from: session.source, to: aside };
		session.write(aside);
		aside = undefined;
	}
	/** Replace the whole source, and keep what the reader would miss. */
	function replace(source: string): void {
		replaced = { from: aside ?? session.source, to: source };
		aside = undefined;
		hunting = undefined;
		session.write(source);
	}
	function hunt(index: number): void {
		example(applyChanges(page.source, page.faults[index]!.edits)!);
		hunting = index;
		told = false;
	}
	/* The hunt ends when none of the wrong text is left in the source. */
	const repaired = $derived(
		Boolean(fault && fault.edits.every(({ find }) => placeOf(session.source, find) !== undefined))
	);
	$effect(() => {
		if (!repaired || hunting === undefined || told) return;
		untrack(() => {
			told = true;
			memory?.keep(place, ({ found }) => ({ found: [...new Set([...found, hunting!])] }));
			/* Without a source of their own to go back to, the reader may go on from here. */
			if (aside === page.source) aside = undefined;
		});
	});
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
	/** Mark a one-based line, and leave the reader where they are. */
	function point(line: number): void {
		paper = 'source';
		void tick().then(() => {
			reveal(line - 1);
			pointed = line - 1;
		});
	}
	/** Take the reader to a one-based line. On a small screen the source may be out of sight. */
	let touch = false;
	function showLine(line: number): void {
		pane = 'source';
		point(line);
		void tick().then(() => {
			const field = root?.querySelector<HTMLTextAreaElement>('.source textarea');
			if (!field) return;
			field.closest('.source')!.scrollIntoView({ block: 'nearest' });
			/* Focus would open the keyboard of a phone over the line. */
			if (touch) return;
			const start = field.value
				.split('\n')
				.slice(0, line - 1)
				.join('\n').length;
			field.focus({ preventScroll: true });
			field.setSelectionRange(start + Number(line > 1), start + Number(line > 1));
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
	/** What stops the run comes before what is only a remark. */
	const said = $derived(
		[...session.run.problems]
			.sort((a, b) => Number(Boolean(a.note)) - Number(Boolean(b.note)))
			.slice(0, 3)
	);
	const kept = $derived(saved?.notes ?? []);
	function keep(): void {
		if (!session.keeps) return;
		const note: Note = {
			source: session.source,
			changes: changesOf(page.source, session.source, session.changed),
			values: results
		};
		memory?.keep(place, (old) => ({ notes: [...old.notes, note].slice(-12) }));
		session.view = 'notes';
	}
	function another(): void {
		const shot = readBench(session.source).settings.get('shot')?.text ?? '';
		const now = Number(/\d+/.exec(shot)?.[0] ?? 1);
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
	const has = (name: string) => session.run.tracks.some((track) => track.name === name);
	const knobs = $derived(
		page.knobs.flatMap((knob, index) =>
			quantity(labelOf(session.source, knob.part) ?? '', knob.unit) === undefined ? [] : [index]
		)
	);
	/** A view shows only when the circuit in the editor has something to put in it. */
	const OPEN: Partial<Record<LabView, () => boolean>> = {
		state: () => session.run.engine === 'quantum',
		sweep: () => knobs.length > 0 && page.readings.length > 0,
		spectrum: () => has(page.spectrum?.net ?? ''),
		along: () => (page.along ?? []).some(has)
	};
	const views = $derived<LabView[]>([
		...page.views.filter((view) => OPEN[view]?.() ?? true),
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
		const quiet = memory.listen();
		const { source } = memory.of(place);
		/* A link shows what it holds. The reader's changes to it wait behind a button. */
		if (source && page.linked) earlier = source;
		else if (source) known = session.source = source;
		opening = stored = session.source;
		enter(0);
		void session.start();
		addEventListener('pagehide', store);
		return () => {
			removeEventListener('pagehide', store);
			quiet();
			store();
			session.stop();
		};
	});
	/** The reader's source as this page last stored or loaded it. */
	let stored = untrack(() => page.source);
	/** The stored source that this page has already shown. */
	let known: string | undefined;
	/* A changed source waits here for the reader's next visit. It never leaves this browser. */
	function store(): void {
		const own = aside ?? session.source;
		/* A page without a change of its own must not undo what another tab stored. */
		if (!memory || own === stored) return;
		stored = own;
		const source = own === page.source ? undefined : own;
		memory.keep(place, (old) => {
			/* A version that this page never showed moves to the notebook before it is replaced. */
			const unseen =
				old.source !== undefined && old.source !== known && old.source !== source
					? old.source
					: undefined;
			known = source;
			if (unseen === undefined) return { source };
			const changes = changesOf(page.source, unseen, changedLines(page.source, unseen));
			return { source, notes: [...old.notes, { source: unseen, changes, values: [] }].slice(-12) };
		});
	}
	$effect(() => {
		void [session.source, aside];
		if (!memory) return;
		const timer = setTimeout(store, 600);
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

{#snippet problems()}
	{#if session.failure}
		<p>
			{#if session.failure.line}<button
					type="button"
					onclick={() => showLine(session.failure!.line!)}
				>
					{t('Line {0}', [session.failure.line])}
				</button>{/if}
			{t(session.failure.message)}
		</p>
	{:else}
		{#each said as problem, index (index)}
			<p>
				{#if problem.line}<button type="button" onclick={() => showLine(problem.line!)}>
						{t('Line {0}', [problem.line])}
					</button>{/if}
				{t(problem.says, [problem.part ?? ''])}
			</p>
		{/each}
	{/if}
{/snippet}

<div
	class="bench"
	bind:this={root}
	data-pane={pane}
	data-lab={page.id}
	data-live={session.live}
	data-state={session.state}
	onpointerdowncapture={(event) => (touch = event.pointerType === 'touch')}
	onkeydowncapture={() => (touch = false)}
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
			<button
				type="button"
				aria-pressed={guide === 'lesson'}
				onclick={() => {
					guide = 'lesson';
					if (hunting !== undefined) leaveExample();
				}}
			>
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
					{#if back !== undefined}
						<button type="button" class="btn primary" onclick={() => session.write(back!)}>
							{t('Put the line back')}
						</button>
					{:else if forth !== undefined}
						<button
							type="button"
							class="btn primary"
							onclick={() => edit(forth!, step.change!.edits)}
						>
							{step.change.label}
						</button>
					{:else}
						<p>
							{t(
								'This change does not fit your source. The text that it replaces is missing or stands there more than once.'
							)}
						</p>
						<button
							type="button"
							class="btn"
							onclick={() => example(applyChanges(page.source, step.change!.edits)!)}
						>
							{t('Show it on the source of this lab')}
						</button>
					{/if}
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
									<button
										type="button"
										class="btn"
										onclick={() =>
											session.write(
												applyChanges(session.source, reverse(item.edits)) ?? page.source
											)}
									>
										{t('Repair it')}
									</button>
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
		data-cable-side={paper === 'source' || paper === 'form' ? 'left' : undefined}
		data-cable-text={paper}
	>
		<div class="tabs">
			<button type="button" aria-pressed={paper === 'source'} onclick={() => (paper = 'source')}>
				schemd
			</button>
			{#if !session.empty}
				<button type="button" aria-pressed={paper === 'form'} onclick={() => (paper = 'form')}>
					{t(form.name)}
				</button>
				<button type="button" aria-pressed={paper === 'parts'} onclick={() => (paper = 'parts')}>
					{t('Part by part')}
				</button>
				<button type="button" aria-pressed={paper === 'engine'} onclick={() => (paper = 'engine')}>
					{t('Engine')}
				</button>
			{/if}
			{#if replaced && replaced.from !== replaced.to && session.source === replaced.to}
				<button type="button" class="reset" onclick={() => replace(replaced!.from)}>
					{t('Undo')}
				</button>
			{:else if session.source !== page.source && hunting === undefined}
				<button type="button" class="reset" onclick={() => replace(page.source)}>
					{t('Reset')}
				</button>
			{/if}
		</div>
		{#if aside !== undefined && aside !== page.source}
			<p class="aside" role="status">
				{t('This is an example. Your own source is kept.')}
				<button type="button" onclick={leaveExample}>{t('Back to your source')}</button>
			</p>
		{:else if earlier !== undefined && earlier !== session.source}
			<p class="aside" role="status">
				{t('You changed this circuit on an earlier visit.')}
				<button
					type="button"
					onclick={() => {
						replace(earlier!);
						earlier = undefined;
					}}
				>
					{t('Open your version')}
				</button>
			</p>
		{:else if page.notice && session.source === opening}
			<p class="aside" role="status">{page.notice}</p>
		{/if}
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
				{#if form.gaps.length}
					<p class="gap">
						{t('This text is not the whole circuit. It leaves out {0}.', [form.gaps.join(', ')])}
					</p>
				{/if}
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
			{:else if engine?.name === session.run.engine}
				<CodeEditor value={engine.text} readonly compact language="ts" ariaLabel={t('Engine')} />
			{/if}
		</div>
		{#if session.failure || said.length}
			<div class="problem" role="alert">{@render problems()}</div>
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

	{#if pane !== 'source' && (session.failure || said.length)}
		<div class="problem elsewhere" role="alert">{@render problems()}</div>
	{/if}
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
		{#if session.live && (session.state === 'failed' || session.slow)}
			<p class="aside" role="status">
				{session.state === 'failed'
					? t('This source does not run. Below is the last one that did.')
					: t('Running. Below is the last source that ran.')}
			</p>
		{/if}
		{#if session.empty}
			<div class="waiting">
				<p>
					{session.failure
						? t('This source does not run yet, so there is no drawing.')
						: t('The drawing appears after your browser has run this source.')}
				</p>
				<noscript><p>{t('A circuit from a link needs JavaScript to run.')}</p></noscript>
			</div>
		{:else}
			<Stage {session} {onpart} bind:tall />
		{/if}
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
			{#if page.readings.length}
				<div class="readings">
					<span class="over" id="over-run">{t('Whole run')}</span>
					<dl aria-labelledby="over-run">
						{#each page.readings as reading, index (index)}
							<div>
								<dt>{reading.name}</dt>
								<dd>{session.live ? sayReading(results[index], reading.unit) : ''}</dd>
							</div>
						{/each}
					</dl>
				</div>
			{/if}
			<button type="button" class="btn" disabled={!session.keeps} onclick={keep}>
				{t('Keep this run')}
			</button>
		</div>
		<div class="body">
			{#if shown === 'traces'}
				<Traces {session} />
			{:else if shown === 'state'}
				<Quantum {session} onshot={another} />
			{:else if shown === 'sweep'}
				<Sweep {session} {knobs} />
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
											<button type="button" onclick={() => replace(note.source)}>
												{t('Open')}
											</button>
											<button
												type="button"
												onclick={() =>
													memory?.keep(place, ({ notes }) => ({
														notes: notes.filter((_, index) => index !== row)
													}))}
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
		lines={{ [paper]: PAPERS[paper](), lanes }}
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
	.elsewhere {
		display: none;
	}
	.aside,
	.gap {
		flex: none;
		margin: 0;
		padding: 6px 14px;
		background: color-mix(in srgb, var(--mark) 12%, var(--bg-panel));
		font-size: 0.8125rem;
	}
	.aside button {
		margin-inline-start: 6px;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
	.waiting {
		margin: auto;
		padding: 24px;
		text-align: center;
		color: var(--ink-mute);
	}
	.waiting p {
		margin: 0 0 6px;
	}
	.text:has(.gap) {
		display: flex;
		flex-direction: column;
	}
	/* What stands here came from another source than the one in the editor. */
	.bench[data-state='failed'] :is(.drawing > :global(.stage), .time, .lens dl, .lens .body, .nets) {
		opacity: 0.55;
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
	.readings {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 2px 10px;
		margin-inline-start: auto;
		padding-inline: 8px;
	}
	.over {
		color: var(--ink-mute);
		font-size: 0.8125rem;
		white-space: nowrap;
	}
	.over::after {
		content: ':';
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 14px;
		margin: 0;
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
			scroll-margin-block-start: calc(var(--header-h) + 52px);
		}
		.elsewhere {
			display: block;
			order: 1;
			border-radius: var(--radius-md);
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
