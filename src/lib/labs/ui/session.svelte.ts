/** One reader's lab: the source, its last good run, and where they are looking. */
import { untrack } from 'svelte';
import { Follow } from '../../continuity/follow.svelte.ts';
import { linesByNet, traceNets, type TracedNet } from '../../continuity/nets.ts';
import { changedLines, say } from '../bench.ts';
import { isWhole, type Run } from '../engine/run.ts';
import { LabRunner } from '../lab-client.ts';
import type { OpenLab } from '../open.ts';
import { busValue, valuesOf } from '../readings.ts';
import type { LabPage, LabView } from '../types.ts';

/** The nets, qubits or states of a run, each with one colour that it keeps from run to run. */
function identities(
	lab: OpenLab,
	previous: readonly TracedNet[],
	lanes: readonly string[]
): TracedNet[] {
	/* Colours repeat after eight nets, so the nets with a trace choose theirs first. */
	const first = lanes.flatMap((entry) => entry.split(' '));
	const place = (name: string) => (first.includes(name) ? first.indexOf(name) : first.length);
	const tracks = [...lab.run.tracks].sort((a, b) => place(a.name) - place(b.name));
	return traceNets(
		{
			nodes: lab.netlist.nodes,
			nets: tracks.map((track) => ({
				id: track.id,
				name: track.name,
				terminals: track.pins.map((pin) => {
					const dot = pin.lastIndexOf('.');
					return { componentId: pin.slice(0, dot), port: pin.slice(dot + 1) };
				}),
				lines: track.lines
			}))
		} as unknown as Parameters<typeof traceNets>[0],
		previous
	);
}

const WAIT = 180;

export class LabSession {
	readonly page: LabPage;
	source = $state('');
	/** The last source that compiled and ran. The page keeps showing it while an edit is broken. */
	lab = $state.raw<OpenLab>()!;
	nets = $state.raw<readonly TracedNet[]>([]);
	/** The source that `lab` was compiled from. */
	#ran = $state.raw<string>();
	failure = $state.raw<{ source: string; message: string; line?: number }>();
	/** A run that takes long enough for the reader to wonder. */
	slow = $state(false);
	/** Whether the traces came from this browser yet. The server sends none. */
	live = $state(false);
	moment = $state(0);
	/** The stretch of the run that the traces show, in its own unit. */
	from = $state(0);
	to = $state(1);
	section = $state('');
	/** Whether the reader asked for the whole drawing, however small its text becomes. */
	overview = $state(false);
	/** Parts that the lesson wants in view, the first one before all others. */
	frame = $state.raw<readonly string[]>([]);
	part = $state('');
	view = $state<LabView>('traces');
	playing = $state(false);
	readonly follow: Follow;
	readonly runner = new LabRunner();

	run: Run = $derived(this.lab.run);
	/** Whether what the page shows belongs to the source in the editor. */
	state: 'current' | 'running' | 'failed' = $derived(
		this.failure?.source === this.source
			? 'failed'
			: this.live && this.#ran === this.source
				? 'current'
				: 'running'
	);
	/** Whether the numbers on the page may be read as results. */
	whole = $derived(this.live && isWhole(this.run));
	/** Whether they may also be kept as the results of this source. */
	keeps = $derived(this.whole && this.state === 'current');
	/** A circuit from a link has nothing to show before its first run. */
	empty = $derived.by(() => this.page.linked !== undefined && !this.live);
	end = $derived(this.run.at.at(-1) ?? 0);
	now = $derived(this.run.at[this.moment] ?? 0);
	changed = $derived.by(() => changedLines(this.page.source, this.source));
	/** One-based source lines by net, for the marks and the paths. */
	lines = $derived.by(() => {
		const found = linesByNet(this.source, this.nets);
		if (this.run.engine === 'circuit' || this.run.engine === 'logic') return found;
		for (const net of this.nets)
			found.set(
				net.key,
				[...(found.get(net.key) ?? []), ...net.lines.map((line) => line - 1)].filter(
					(line, index, all) => all.indexOf(line) === index
				)
			);
		return found;
	});
	/** Every net that touches the chosen section, or all of them. */
	near = $derived.by(() => {
		const parts = this.lab.sections.find((item) => item.name === this.section)?.parts;
		if (!parts) return this.nets;
		return this.nets.filter((net) =>
			net.pins.some((pin) => parts.includes(pin.slice(0, pin.lastIndexOf('.'))))
		);
	});
	event = $derived.by(() => {
		const { events } = this.run;
		let found = events[0];
		for (const item of events) {
			if (item.moment > this.moment) break;
			found = item;
		}
		return found && found.moment <= this.moment ? found : undefined;
	});

	#timer: ReturnType<typeof setTimeout> | undefined;
	#wait: ReturnType<typeof setTimeout> | undefined;
	/** Where the cursor stood, as a share of the last run that had a length. */
	#share = 0.6;
	#turn = 0;
	#wanted: { at?: number; window?: readonly [number, number] } | undefined;

	constructor(page: LabPage) {
		this.page = page;
		this.source = page.source;
		this.lab = page.opened;
		this.nets = identities(page.opened, [], page.lanes);
		this.view = page.views[0] ?? 'traces';
		this.frame = page.steps[0]?.frame ?? [];
		this.to = this.end;
		this.follow = new Follow(() => this.nets);
	}

	/** Compile and run what the editor holds now. */
	async start(): Promise<void> {
		clearTimeout(this.#timer);
		const turn = (this.#turn += 1);
		const text = this.source;
		clearTimeout(this.#wait);
		this.#wait = setTimeout(() => (this.slow = true), 500);
		const result = await this.runner.open(text, this.page.title);
		if (turn !== this.#turn) return;
		clearTimeout(this.#wait);
		this.slow = false;
		if (!result)
			this.failure = {
				source: text,
				message: 'This browser could not finish the run. Try a shorter one.'
			};
		else if (!result.ok) this.failure = { ...result, source: text };
		else {
			this.failure = undefined;
			this.#take(result, text);
		}
	}
	/** Run soon, once typing or dragging pauses. */
	soon(wait = WAIT): void {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.start(), wait);
	}
	#take(lab: OpenLab, source: string): void {
		const first = !this.live;
		if (!first && this.end) this.#share = this.now / this.end;
		const whole = first || (this.from === 0 && this.to === this.end);
		const sameEnd = lab.run.at.at(-1) === this.end;
		this.nets = identities(lab, this.nets, this.page.lanes);
		this.lab = lab;
		this.#ran = source;
		this.live = true;
		if (whole || !sameEnd) {
			this.from = 0;
			this.to = this.end;
		}
		if (!lab.sections.some((item) => item.name === this.section)) this.section = '';
		if (this.#wanted) this.show(this.#wanted.at, this.#wanted.window);
		else this.seek(this.#share * this.end);
	}
	/** Replace the source, as a step, a control or a fault does. */
	write(source: string, wait = 0): void {
		if (source === this.source) return;
		this.source = source;
		this.soon(wait);
	}
	/** Put the cursor at a time, and choose the stretch around it. */
	show(at?: number, window?: readonly [number, number]): void {
		this.#wanted = this.live ? undefined : { at, window };
		if (!this.live) return;
		if (window) {
			this.from = Math.max(0, window[0]);
			this.to = Math.min(this.end, window[1]);
		}
		if (at !== undefined) this.seek(at);
	}
	momentAt(time: number): number {
		const { at } = this.run;
		let [low, high] = [0, at.length - 1];
		while (low < high) {
			const middle = (low + high + 1) >> 1;
			if (at[middle]! <= time * (1 + 1e-12)) low = middle;
			else high = middle - 1;
		}
		return low;
	}
	seek(time: number): void {
		this.moment = this.momentAt(time);
		const width = this.to - this.from;
		if (width < this.end && (this.now < this.from || this.now > this.to)) {
			this.from = Math.max(0, Math.min(this.end - width, this.now - width / 2));
			this.to = this.from + width;
		}
	}
	/** To the next or previous event, or by a fiftieth of the view where nothing happens. */
	step(direction: 1 | -1): void {
		this.playing = false;
		const { events, at, unit } = this.run;
		if (unit === 'step') {
			this.moment = Math.max(0, Math.min(at.length - 1, this.moment + direction));
			return;
		}
		const next =
			direction > 0
				? events.find((item) => item.moment > this.moment)?.moment
				: events.findLast((item) => item.moment < this.moment)?.moment;
		this.seek(next === undefined ? this.now + (direction * (this.to - this.from)) / 50 : at[next]!);
	}
	zoom(ratio: number): void {
		const width = Math.min(this.end, (this.to - this.from) * ratio);
		const inside = Math.min(1, Math.max(0, (this.now - this.from) / (this.to - this.from || 1)));
		this.from = Math.max(0, Math.min(this.end - width, this.now - inside * width));
		this.to = this.from + width;
	}
	/** What a net carries at the cursor, in words short enough for a wire. */
	say(net: TracedNet): string {
		if (!this.live) return '';
		return sayValue(this.run, net.id, this.moment);
	}
	bus(name: string): number | undefined {
		const found = this.lab.buses.find((item) => item.name === name);
		return found && busValue(this.run, found.nets, this.moment);
	}
	keyOf(name: string): string | undefined {
		return this.nets.find((net) => net.name === name)?.key;
	}
	has = (name: string): boolean => valuesOf(this.run, name) !== undefined;
	followName(name: string | undefined): void {
		const key = name && untrack(() => this.keyOf(name));
		if (key) this.follow.picked = key;
	}
	stop(): void {
		clearTimeout(this.#timer);
		clearTimeout(this.#wait);
		this.#turn += 1;
		this.runner.stop();
	}
}

export function sayValue(run: Run, id: string, moment: number): string {
	const value = run.values[id]?.[moment];
	if (value === undefined) return '';
	if (run.engine === 'circuit') return say(Math.abs(value) < 5e-7 ? 0 : value, 'V');
	if (run.engine === 'quantum') return 'P₁ ' + Math.round(Math.abs(value) * 100) + ' %';
	return value === 2 ? '?' : String(value);
}
