/**
 * The logic engine: gates that take time.
 *
 * Nothing is recalculated on a schedule. When a net changes, only the gates that read it are asked
 * for a new answer, and each answer arrives one gate delay later. The moments of a run are the
 * times at which something changed, so stepping through them shows a signal pass from gate to gate.
 */
import { quantity, say } from '../bench.ts';
import { gateFor, openPins, unusedPins, type Gate, type Level } from './gates.ts';
import {
	blank,
	netTracks,
	pinNets,
	variantOf,
	type Circuit,
	type PartModel,
	type Problem,
	type Run,
	type RunEvent
} from './run.ts';
import { writeVerilog } from './verilog.ts';

const MAX_MOMENTS = 20_000;

export function runLogic(circuit: Circuit): Run {
	const { document, netlist, bench } = circuit;
	const netOf = pinNets(netlist);
	const pins = new Map(netlist.nodes.map((item) => [item.id, item.ports]));
	const tracks = netTracks(circuit);
	const delay = quantity(bench.settings.get('gate')?.text ?? '', 's') ?? 1e-8;
	const length = quantity(bench.settings.get('run')?.text ?? '', 's') ?? 1e-6;
	/** Flip-flops that wake up holding a 1. */
	const high = new Set(bench.settings.get('high')?.text.split(/\s+/));
	const models: PartModel[] = [];
	const problems: Problem[] = [];
	const level = new Map<string, Level>(netlist.nets.map((net) => [net.id, 2]));
	const driven = new Map<string, string>();
	const readers = new Map<string, number[]>();
	const parts: {
		readonly id: string;
		readonly gate: Gate;
		readonly reads: readonly (string | undefined)[];
		readonly gives: readonly (string | undefined)[];
		seen: Level[];
		stored: Level;
	}[] = [];
	/** Changes waiting to happen, by time. Several can share one time. */
	const queue = new Map<number, { net: string; value: Level; part: string }[]>();
	const times: number[] = [];
	/* Whole picoseconds, so that equal delays along two paths arrive at the same moment. */
	const tick = (seconds: number) => Math.round(seconds * 1e12);
	/** Free-running clocks. Each edge plans the next one, so a long run never loses its clock. */
	const clocks = new Map<string, { half: number; edge: number; part: string }>();
	const plan = (time: number, net: string | undefined, value: Level, part: string) => {
		if (!net) return;
		const waiting = queue.get(time);
		if (waiting) waiting.push({ net, value, part });
		else {
			queue.set(time, [{ net, value, part }]);
			let i = times.length;
			while (i && times[i - 1]! < time) i -= 1;
			times.splice(i, 0, time);
		}
	};
	const drive = (net: string | undefined, part: string, line: number) => {
		if (!net) return;
		if (driven.has(net))
			problems.push({ line, part, says: '{0} drives a net that another output drives too.' });
		driven.set(net, part);
	};

	for (const part of document.components) {
		const { id } = part;
		const kind = part.kind as string;
		const line = bench.lines.get(id) ?? 1;
		const label = part.label ?? '';
		if (['port', 'junction', 'testpoint', 'ground', 'power', 'connector'].includes(kind)) continue;
		if (kind === 'logic') {
			const variant = variantOf(part);
			const net = netOf(id, 'out');
			drive(net, id, line);
			const value: Level = variant === 'high' ? 1 : variant === 'low' ? 0 : 2;
			/* Inputs start low and settle first, so the run shows what the new levels set in motion. */
			if (net) level.set(net, 0);
			plan(tick(delay), net, value, id);
			models.push({ part: id, line, law: 'Holds {0}', values: [String(value)] });
		} else if (kind === 'clock') {
			const net = netOf(id, 'out');
			drive(net, id, line);
			if (net) level.set(net, 0);
			const start = quantity(label, 's', 'at');
			const wide = quantity(label, 's', 'for');
			const hertz = quantity(label, 'Hz');
			if (start !== undefined && start >= 0 && wide !== undefined && wide > 0) {
				plan(tick(start), net, 1, id);
				plan(tick(start + wide), net, 0, id);
				models.push({
					part: id,
					line,
					law: 'One pulse at {0} that lasts {1}',
					values: [say(start, 's'), say(wide, 's')]
				});
			} else if (hertz !== undefined && hertz > 0) {
				const half = 0.5 / hertz;
				if (net) clocks.set(net, { half, edge: 1, part: id });
				plan(tick(half), net, 1, id);
				models.push({
					part: id,
					line,
					law: 'Rises {0} times a second',
					values: [say(hertz, 'Hz')]
				});
			} else problems.push({ line, part: id, says: '{0} needs a frequency in its label.' });
		} else {
			const gate = gateFor(part, pins.get(id) ?? []);
			if (!gate) {
				problems.push({ line, part: id, says: 'The logic engine has no model for {0}.' });
				continue;
			}
			const ports = pins.get(id) ?? [];
			const wired = (pin: string) => netOf(id, pin) !== undefined;
			for (const pin of unusedPins(gate, ports, wired))
				problems.push({
					line,
					part: id + '.' + pin,
					says: 'The model of this part does not read the pin {0}.'
				});
			for (const pin of openPins(gate, ports, wired))
				problems.push({
					line,
					part: id + '.' + pin,
					says: 'No wire reaches {0}, so it counts as 0.',
					note: true
				});
			const reads = gate.inputs.map((pin) => netOf(id, pin));
			const gives = gate.outputs.map((pin) => netOf(id, pin));
			for (const net of gives) drive(net, id, line);
			for (const net of new Set(reads))
				if (net) readers.set(net, [...(readers.get(net) ?? []), parts.length]);
			parts.push({ id, gate, reads, gives, seen: [], stored: high.has(id) ? 1 : 0 });
			models.push({ part: id, line, law: gate.law, values: [] });
		}
	}
	for (const net of netlist.nets)
		if (!driven.has(net.id)) {
			const track = tracks.find((item) => item.id === net.id)!;
			problems.push({
				line: net.lines[0],
				part: track.name,
				says: 'Nothing drives {0}, so its level is unknown.',
				note: true
			});
		}

	/* Settle with every input low and every stored bit at 0, as after switching on. */
	const read = (part: (typeof parts)[number]) =>
		part.reads.map((net): Level => (net ? level.get(net)! : 0));
	for (const part of parts)
		if (part.gate.keeps)
			part.gives.forEach(
				(net, i) => net && level.set(net, (i ? 1 - part.stored : part.stored) as Level)
			);
	for (let pass = 0; pass < parts.length + 2; pass += 1) {
		let still = true;
		for (const part of parts) {
			const now = read(part);
			const next = part.gate.next(now, now, part.stored);
			if (part.gate.keeps) part.stored = next[0]!;
			part.gives.forEach((net, i) => {
				if (!net || level.get(net) === next[i]) return;
				level.set(net, next[i]!);
				still = false;
			});
		}
		if (still) break;
	}
	for (const part of parts) part.seen = read(part);

	const at = [0];
	const events: RunEvent[] = [];
	const columns = new Map(netlist.nets.map((net) => [net.id, [level.get(net.id)! as number]]));
	const pending = new Map<string, Level>();
	const end = tick(length);
	let cut = false;
	const broken = problems.some((problem) => !problem.note) || Boolean(circuit.bad?.size);
	while (times.length && !broken) {
		const now = times.pop()!;
		if (now > end) break;
		if (at.length > MAX_MOMENTS) {
			cut = true;
			break;
		}
		const changed = new Set<string>();
		for (const { net, value, part } of queue.get(now)!) {
			const clock = clocks.get(net);
			if (clock?.part === part) {
				clock.edge += 1;
				plan(tick(clock.edge * clock.half), net, (clock.edge % 2) as Level, part);
			}
			if (level.get(net) === value) continue;
			level.set(net, value);
			changed.add(net);
			events.push({
				moment: at.length,
				part,
				says: value === 1 ? '{0} goes high' : value === 0 ? '{0} goes low' : '{0} becomes unknown'
			});
		}
		queue.delete(now);
		if (!changed.size) continue;
		at.push(now / 1e12);
		for (const [net, column] of columns) column.push(level.get(net)!);
		const asked = new Set([...changed].flatMap((net) => readers.get(net) ?? []));
		for (const index of asked) {
			const part = parts[index]!;
			const inputs = read(part);
			const next = part.gate.next(inputs, part.seen, part.stored);
			part.seen = inputs;
			if (part.gate.keeps) part.stored = next[0]!;
			part.gives.forEach((net, i) => {
				if (!net) return;
				const value = next[i]!;
				if ((pending.get(net) ?? columns.get(net)![0]) === value) return;
				pending.set(net, value);
				plan(now + tick(delay), net, value, part.id);
			});
		}
	}
	/* The last levels hold until the end of the run. A run that was cut ends at its last change. */
	const last = Math.max(length, at.at(-1)!);
	if (cut)
		problems.push({
			line: bench.settings.get('run')?.line,
			part: say(at.at(-1)!, 's'),
			says: 'The run stopped at {0} because it has too many changes. Ask for a shorter time in the run line.'
		});
	else if (at.at(-1)! < last) {
		at.push(last);
		for (const column of columns.values()) column.push(column.at(-1)!);
	}
	models.sort((a, b) => a.line - b.line);
	const run: Run = {
		engine: 'logic',
		unit: 's',
		at: Float64Array.from(at),
		tracks,
		values: Object.fromEntries([...columns].map(([id, column]) => [id, Float32Array.from(column)])),
		currents: {},
		events,
		models,
		problems,
		form: writeVerilog(circuit, delay)
	};
	return problems.some((problem) => !problem.note) && !cut ? blank(run) : run;
}
