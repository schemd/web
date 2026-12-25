/**
 * The state engine: a machine that is in one state at a time.
 *
 * It reads each arrow's label as UML writes it: a trigger, an optional `[condition]`, and an
 * optional `/ set name` or `/ clear name`. A trigger is an event such as `button`, or a time such
 * as `after 5 s` counted from when the state was entered. Events come from the `//! events` line.
 */
import type { SchematicComponent } from '@schemd/core';
import { quantity, say } from '../bench.ts';
import {
	blank,
	type Circuit,
	type OtherForm,
	type PartModel,
	type Problem,
	type Run,
	type RunEvent,
	type Track
} from './run.ts';

const MAX_STEPS = 2000;

export interface Arrow {
	readonly from: string;
	readonly to: string;
	readonly line: number;
	readonly event?: string;
	readonly after?: number;
	/** Each named flag, and the value it must have. */
	readonly needs: readonly (readonly [string, boolean])[];
	readonly sets: readonly (readonly [string, boolean])[];
}

export function readArrow(label: string): Omit<Arrow, 'from' | 'to' | 'line'> {
	const [head = '', action = ''] = label.split('/');
	const condition = /\[([^\]]*)\]/.exec(head)?.[1] ?? '';
	const trigger = head.replace(/\[[^\]]*\]/, '').trim();
	const after = quantity(trigger, 's', 'after');
	return {
		...(after !== undefined ? { after } : trigger ? { event: trigger } : {}),
		needs: condition
			.split(' and ')
			.map((part) => part.trim())
			.filter(Boolean)
			.map((part) => [part.replace(/^not\s+/, ''), !/^not\s/.test(part)] as const),
		sets: [...action.matchAll(/\b(set|clear)\s+(\w+)/g)].map(
			(found) => [found[2]!, found[1] === 'set'] as const
		)
	};
}

export interface PlannedEvent {
	readonly name: string;
	readonly time: number;
}
/** `button at 2 s, button at 9 s` */
export const readEvents = (text: string): PlannedEvent[] =>
	text
		.split(',')
		.flatMap((item) => {
			const time = quantity(item, 's', 'at');
			const name = /^\s*(\w+)/.exec(item)?.[1];
			return name && time !== undefined ? [{ name, time }] : [];
		})
		.sort((a, b) => a.time - b.time);

export function runStates(circuit: Circuit): Run {
	const { document, bench } = circuit;
	const problems: Problem[] = [];
	const states = document.components.filter((part) => part.kind === 'state');
	const start = document.components.find((part) => part.kind === 'initial');
	for (const part of document.components)
		if (!['state', 'initial', 'final', 'port', 'junction', 'testpoint'].includes(part.kind))
			problems.push({
				line: bench.lines.get(part.id),
				part: part.id,
				says: 'The state engine has no model for {0}.'
			});
	const arrows: Arrow[] = document.connections.map((wire) => ({
		from: wire.from.componentId,
		to: wire.to.componentId,
		line: wire.line,
		...readArrow(wire.label ?? '')
	}));
	const length = quantity(bench.settings.get('run')?.text ?? '', 's') ?? 60;
	const events = readEvents(bench.settings.get('events')?.text ?? '');
	const names = [
		...new Set(arrows.flatMap((arrow) => [...arrow.needs, ...arrow.sets].map(([n]) => n)))
	];
	const flags = new Map(names.map((name) => [name, false]));
	let state = arrows.find((arrow) => arrow.from === start?.id)?.to;
	if (!start || !state)
		problems.push({ says: 'Add an initial part and an arrow from it to the first state.' });
	for (const event of new Set(events.map((item) => item.name)))
		if (!arrows.some((arrow) => arrow.event === event))
			problems.push({
				line: bench.settings.get('events')?.line,
				part: event,
				says: 'No arrow waits for the event {0}.',
				note: true
			});
	const planned = (bench.settings.get('events')?.text ?? '')
		.split(',')
		.filter((item) => item.trim());
	for (const item of planned) {
		const parsed = readEvents(item);
		if (!parsed.length)
			problems.push({
				line: bench.settings.get('events')?.line,
				part: item.trim(),
				says: 'The event "{0}" needs a name and a time, such as "button at 2 s".'
			});
		else if (parsed[0]!.time < 0)
			problems.push({
				line: bench.settings.get('events')?.line,
				part: item.trim(),
				says: 'A time of {0} is below zero.'
			});
	}
	for (const arrow of arrows)
		if (/^after\b/.test(arrow.event ?? '') || (arrow.after !== undefined && arrow.after < 0))
			problems.push({
				line: arrow.line,
				part: arrow.event ?? 'after',
				says: 'The arrow "{0}" needs a time, such as "after 5 s".'
			});

	const at = [0];
	const visits: (string | undefined)[] = [state];
	const kept = new Map(names.map((name) => [name, [0]]));
	const log: RunEvent[] = [];
	let [now, entered, steps] = [0, 0, 0];
	const pending = [...events];
	const allowed = (arrow: Arrow) => arrow.needs.every(([name, value]) => flags.get(name) === value);
	const record = (time: number) => {
		at.push(time);
		visits.push(state);
		for (const name of names) kept.get(name)!.push(Number(flags.get(name)));
	};
	const take = (arrow: Arrow, time: number, resetTimer = false) => {
		for (const [name, value] of arrow.sets) flags.set(name, value);
		const moved = arrow.to !== state;
		state = arrow.to;
		if (moved || resetTimer) entered = time;
		log.push({
			moment: at.length,
			part: arrow.to,
			says: moved ? 'The machine enters {0}' : 'The machine stays in {0} and remembers the event'
		});
		record(time);
	};
	let cut = false;
	const broken = problems.some((problem) => !problem.note) || Boolean(circuit.bad?.size);
	while (state && !broken) {
		if (steps >= MAX_STEPS) {
			cut = true;
			break;
		}
		steps += 1;
		/* An arrow with no trigger fires as soon as its condition holds. */
		const immediate = arrows.find(
			(arrow) =>
				arrow.from === state &&
				arrow.after === undefined &&
				arrow.event === undefined &&
				allowed(arrow)
		);
		if (immediate) {
			take(immediate, now, true);
			continue;
		}
		/* The next timer that may fire, and the next event, whichever comes first. */
		const timer = arrows
			.filter((arrow) => arrow.from === state && arrow.after !== undefined && allowed(arrow))
			.map((arrow) => ({ arrow, time: Math.max(now, entered + arrow.after!) }))
			.sort((a, b) => a.time - b.time)[0];
		const event = pending[0];
		if (event && (!timer || event.time <= timer.time)) {
			if (event.time > length) break;
			pending.shift();
			now = event.time;
			const arrow = arrows.find(
				(item) => item.from === state && item.event === event.name && allowed(item)
			);
			if (arrow) take(arrow, now);
			else {
				log.push({
					moment: at.length,
					part: event.name,
					says: 'Nothing here waits for {0}, so it is lost'
				});
				record(now);
			}
		} else if (timer) {
			if (timer.time > length) break;
			now = timer.time;
			take(timer.arrow, now, true);
		} else break;
	}
	/* A run that was cut ends at its last change. Nothing after that is known. */
	if (cut)
		problems.push({
			line: bench.settings.get('run')?.line,
			part: say(now, 's'),
			says: 'The run stopped at {0} because it has too many changes. Ask for a shorter time in the run line.'
		});
	else if (!broken) record(length);

	const shown = states.map((part) => part.id);
	const tracks: Track[] = states.map((part) => ({
		id: part.id,
		name: part.id,
		pins: document.connections
			.filter((wire) => wire.from.componentId === part.id)
			.map((wire) => part.id + '.' + wire.from.port),
		lines: [
			part.line,
			...arrows.filter((arrow) => arrow.from === part.id).map((arrow) => arrow.line)
		]
	}));
	const models: PartModel[] = states.map((part) => ({
		part: part.id,
		line: part.line,
		law: 'Leaves by {0}',
		values: [
			arrows
				.filter((arrow) => arrow.from === part.id)
				.map((arrow) => describe(arrow) + ' → ' + arrow.to)
				.join('; ') || '–'
		]
	}));
	const run: Run = {
		engine: 'states',
		unit: 's',
		at: Float64Array.from(at),
		tracks,
		values: Object.fromEntries(
			shown.map((id) => [id, Float32Array.from(visits, (visit) => Number(visit === id))])
		),
		currents: {},
		events: log,
		models,
		problems,
		flags: Object.fromEntries([...kept].map(([name, column]) => [name, Float32Array.from(column)])),
		form: table(states, arrows)
	};
	return problems.some((problem) => !problem.note) && !cut ? blank(run) : run;
}

const describe = (arrow: Arrow) =>
	(arrow.after !== undefined ? 'after ' + say(arrow.after, 's') : (arrow.event ?? 'always')) +
	(arrow.needs.length
		? ' [' + arrow.needs.map(([name, value]) => (value ? '' : 'not ') + name).join(' and ') + ']'
		: '');

/** The transition table a program or a circuit is written from. */
function table(states: readonly SchematicComponent[], arrows: readonly Arrow[]): OtherForm {
	const rows = [
		['state', 'when', 'do', 'next'],
		...arrows.map((arrow) => [
			arrow.from,
			describe(arrow),
			arrow.sets.map(([name, value]) => name + ' = ' + Number(value)).join(', ') || '-',
			arrow.to
		])
	];
	const widths = [0, 1, 2, 3].map((i) => Math.max(...rows.map((row) => row[i]!.length)));
	const text = rows.map((row) =>
		row
			.map((cell, i) => cell.padEnd(widths[i]!))
			.join('  ')
			.trimEnd()
	);
	const lines = Object.fromEntries(
		states.map((part) => [
			part.id,
			arrows.flatMap((arrow, i) => (arrow.from === part.id ? [i + 1] : []))
		])
	);
	return { name: 'Transition table', language: 'text', text: text.join('\n'), lines, gaps: [] };
}
