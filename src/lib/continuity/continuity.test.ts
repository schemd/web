import { describe, expect, it } from 'vitest';
import { compileSchematic, inspectSchematic } from '@schemd/core';
import { jsonToSchemd, schemdToJson, type SchemdJsonDocument } from '@schemd/json';
import { analyzeDrawing } from '../playground-analysis';
import { firstNet, followNet, linesByNet, traceNets } from './nets';
import { cabledNets, cablePath, cableTree, laneOrder } from './cables';
import { readJson, writeJson } from './json';
import { mergeJson } from './merge';
import { reviewDocuments } from './review';

const parts = `// input filter
source:V1 "5 V" at (90, 160) #blue [type=voltage-dc]
resistor:R1 "10 k" at (250, 80) #amber
resistor:R2 "1 k" at (410, 80) #amber
capacitor:C1 "1 nF" at (560, 160) #cyan [orientation=down]
ground:G1 at (250, 300) #slate`;
const wires = [
	'V1.positive -> R1.in #blue [ortho]',
	'R1.out -> R2.in #amber [ortho net=mid]',
	'R2.out -> C1.in #cyan [ortho net=vout]',
	'C1.out -> G1.in #slate [ortho]',
	'V1.negative -> G1.in #slate [ortho]'
];
const make = (lines = wires, head = parts) => head + '\n' + lines.join('\n');
const netlist = (source: string) =>
	inspectSchematic(compileSchematic(source, { bounds: 'auto', title: 'T' }).document).netlist;
const byPin = (nets: ReturnType<typeof traceNets>, pin: string) =>
	nets.find((net) => net.pins.includes(pin))!;

describe('net identity', () => {
	const start = traceNets(netlist(make()));
	const out = byPin(start, 'C1.in');

	it('gives ground its own colour and every other net a different one', () => {
		expect(byPin(start, 'G1.in').colour).toBe(0);
		expect(new Set(start.map((net) => net.colour + ':' + net.stripe)).size).toBe(start.length);
		expect(firstNet(start)).toBe(out);
	});
	it('keeps key and colour when lines are reordered and nets renamed', () => {
		const changed = make([...wires].reverse()).replace('net=vout', 'net=filtered');
		const next = traceNets(netlist(changed), start);
		for (const old of start) {
			const now = byPin(next, old.pins[0]!);
			expect([now.key, now.colour, now.stripe]).toEqual([old.key, old.colour, old.stripe]);
		}
		const outcome = followNet(out.key, start, next);
		expect(outcome).toMatchObject({ state: 'kept', net: { name: 'filtered' } });
	});
	it('keeps a named net when all of its parts are renamed', () => {
		const next = traceNets(netlist(make().replaceAll('R2', 'R7').replaceAll('C1', 'C7')), start);
		expect(followNet(out.key, start, next)).toMatchObject({ state: 'kept', net: { name: 'vout' } });
	});
	it('asks after a split, a join and a removal', () => {
		const three = [
			...wires,
			'port:P1 "P" at (700, 80) #blue',
			'C1.in -> P1.in #cyan [ortho net=vout]'
		];
		const before = traceNets(netlist(make(three)));
		const cut = three.map((line) =>
			line.startsWith('R2.out') ? 'R2.out -> C1.out #cyan [ortho]' : line
		);
		const split = followNet(
			byPin(before, 'R2.out').key,
			before,
			traceNets(netlist(make(cut)), before)
		);
		expect(split).toMatchObject({ state: 'split', name: 'vout' });
		expect(split).toHaveProperty('choices.length', 2);
		const bridged = make([
			...wires.slice(0, 2),
			'R1.out -> C1.in #cyan [ortho net=mid]',
			...wires.slice(3),
			'R2.out -> R1.out #cyan [ortho net=mid]'
		]);
		expect(followNet(out.key, start, traceNets(netlist(bridged), start))).toMatchObject({
			state: 'joined'
		});
		const removed = make(wires.filter((line) => !line.startsWith('R2.out')));
		expect(followNet(out.key, start, traceNets(netlist(removed), start))).toEqual({
			state: 'gone',
			name: 'vout',
			choices: []
		});
	});
	it('repeats colours only with another stripe past nine nets', () => {
		const rows = Array.from({ length: 24 }, (_, i) => i);
		const source = rows
			.flatMap((i) => [
				`port:A${i} "a" at (80, ${60 + i * 60}) #blue`,
				`port:B${i} "b" at (400, ${60 + i * 60}) #blue`
			])
			.concat(rows.map((i) => `A${i}.out -> B${i}.in #blue`))
			.join('\n');
		const nets = traceNets(netlist(source));
		expect(nets).toHaveLength(24);
		expect(new Set(nets.map((net) => net.colour + ':' + net.stripe)).size).toBe(24);
	});
	it('finds a net in source, JSON and a node-named netlist', () => {
		expect(linesByNet(make(), start).get(out.key)).toEqual([8]);
		const json = JSON.stringify(schemdToJson(make(), { bounds: 'auto', title: 'T' }), null, 2);
		const lines = json.split('\n');
		expect(
			linesByNet(json, start)
				.get(out.key)!
				.map((line) => lines[line]!.trim())
		).toEqual(['"from": "R2.out",', '"to": "C1.in",']);
		const deck = '* vout title\nR2 mid vout 1k\nC1 vout 0 1n';
		expect(linesByNet(deck, start, new Map([['vout', out.key]])).get(out.key)).toEqual([1, 2]);
	});
});

describe('cables', () => {
	it('draws the followed net, all nets, or only the one pointed at', () => {
		const keys = ['a', 'b', 'c'];
		expect(cabledNets('focus', keys, 'b', '')).toEqual(['b']);
		expect(cabledNets('focus', keys, 'b', 'c')).toEqual(['b', 'c']);
		expect(cabledNets('continuity', keys, 'b', '')).toEqual(keys);
		expect(cabledNets('clean', keys, 'b', '')).toEqual([]);
		expect(cabledNets('clean', keys, 'b', 'a')).toEqual(['a']);
	});
	it('rounds corners without leaving its points', () => {
		expect(
			cablePath(
				[
					[0, 0],
					[20, 0],
					[20, 30]
				],
				5
			)
		).toBe('M0 0L15 0Q20 0 20 5L20 30');
		expect(cablePath([])).toBe('');
	});
});

describe('applying edited JSON', () => {
	const fence = { bounds: 'auto' as const, title: 'T' };
	const source = make();
	const before = schemdToJson(source, fence);
	const lineOf = new Map(
		compileSchematic(source, fence).sourceMap.nodes.map((node) => [node.id, node.line])
	);
	const merge = (edit: (document: SchemdJsonDocument) => unknown) => {
		const after = structuredClone(before);
		edit(after);
		return mergeJson(source, before, after, lineOf, (text) => schemdToJson(text, fence));
	};
	type Draft = { components: { label?: string; at?: object; color?: string; options?: object }[] };
	it('changes only the edited words and keeps the comment', () => {
		const merged = merge((document) => {
			const { components } = document as unknown as Draft;
			components[1]!.label = '22 k';
			components[1]!.at = { x: 260, y: 90 };
			components[2]!.color = '#rose';
		});
		expect(merged).toBe(
			source
				.replace('"10 k" at (250, 80)', '"22 k" at (260, 90)')
				.replace('"1 k" at (410, 80) #amber', '"1 k" at (410, 80) #rose')
		);
	});
	it('refuses anything it cannot express as a small edit', () => {
		expect(
			merge((document) => {
				(document as unknown as Draft).components[1]!.options = { type: 'variable' };
			})
		).toBeUndefined();
		expect(merge((document) => (document.connections as unknown[]).pop())).toBeUndefined();
		expect(
			merge((document) => {
				(document as unknown as Draft).components[1]!.label = 'a "b"';
			})
		).toBeUndefined();
	});
	it('never loses an edit to the references', () => {
		const marked = source + '\nvoltage "V_1" across R1.in -> R1.out';
		const was = schemdToJson(marked, fence);
		const withEdit = (
			edit: (document: { annotations: { label?: string }[] } & Draft) => unknown
		) => {
			const after = structuredClone(was);
			edit(after as never);
			return mergeJson(marked, was, after, lineOf, (text) => schemdToJson(text, fence));
		};
		expect(withEdit((document) => (document.annotations[0]!.label = 'V_2'))).toBeUndefined();
		expect(withEdit((document) => document.annotations.pop())).toBeUndefined();
		/* An edit to a part keeps the line of the reference as it was written. */
		expect(withEdit((document) => (document.components[2]!.label = '2 k'))).toBe(
			marked.replace('"1 k"', '"2 k"')
		);
	});
	it('refuses to move a part whose position is written relative to another', () => {
		const relative = source.replace('at (410, 80)', 'right-of R1 by 60');
		const was = schemdToJson(relative, fence);
		const after = structuredClone(was);
		(after as unknown as Draft).components[2]!.at = { x: 500, y: 80 };
		expect(mergeJson(relative, was, after, lineOf, (text) => schemdToJson(text, fence))).toBe(
			undefined
		);
	});
	it('reviews a conversion by what it changes', () => {
		const side = (text: string) => {
			const compiled = compileSchematic(text, { ...fence, mode: 'full' });
			return {
				settings: { source: text, width: 760, height: 440, autoBounds: true, title: 'T' },
				analysis: analyzeDrawing(compiled, fence),
				svg: compiled.svg
			};
		};
		const converted = jsonToSchemd(before);
		if (!converted.ok) throw new Error('Fixture did not convert.');
		const rows = (text: string) =>
			reviewDocuments(side(source), side(text))
				.filter((row) => row.changed)
				.map((row) => row.name);
		expect(rows(source)).toEqual([]);
		expect(rows(converted.source)).toEqual(['Exact text']);
		expect(rows(source.replace('"1 k"', '"2 k"'))).toEqual(['Values and labels', 'Exact text']);
		expect(rows(source.replace('net=vout', 'net=v2'))).toEqual(['Wires', 'Exact text']);
		expect(rows(make(wires.slice(0, -1)))).toContain('Connections');

		/* Only the way it is written changed: spaces, a comment and options set to their defaults. */
		const spaced = source
			.replace(/^(resistor:R2 .*)$/m, '\n// a note\n$1 [type=fixed orientation=right labels=both]')
			.replaceAll(' -> ', '  ->  ');
		expect(rows(spaced)).toEqual(['Exact text']);

		const detail = (name: string, from: string, to: string) => {
			expect(source).toContain(from);
			return reviewDocuments(side(source), side(source.replace(from, to))).find(
				(row) => row.name === name
			)!.details;
		};
		expect(detail('Part options', 'type=voltage-dc', 'type=voltage-ac')).toEqual([
			'V1 type: voltage-dc → voltage-ac'
		]);
		expect(detail('Part options', '#cyan [orientation=down]', '#cyan [orientation=up]')).toEqual([
			'C1 orientation: down → up'
		]);
		expect(detail('Part options', '"1 k" at (410, 80) #amber', '"1 k" at (410, 80) #cyan')).toEqual(
			['R2 color: amber → cyan']
		);
		expect(detail('Wires', '[ortho net=vout]', '[ortho net=vout dashed]')).toEqual([
			'R2.out -> C1.in dashed: false → true'
		]);
		/* The same pins joined through another wire: the nets agree and the drawing does not. */
		expect(detail('Wires', 'V1.negative -> G1.in', 'V1.negative -> C1.out')).toEqual([
			'− V1.negative -> G1.in',
			'+ V1.negative -> C1.out'
		]);
		expect(detail('Connections', 'V1.negative -> G1.in', 'V1.negative -> C1.out')).toEqual([]);
		const mark = (line: string) => side(source + '\n' + line);
		const marks = (a: string, b: string) =>
			reviewDocuments(mark(a), mark(b))
				.filter((row) => row.changed)
				.map((row) => [row.name, row.details]);
		expect(
			marks('voltage "V" across R1.in -> R1.out', 'voltage "V" across R1.out -> R1.in')
		).toEqual([
			['Voltages and currents', ['− voltage R1.in → R1.out', '+ voltage R1.out → R1.in']],
			['Exact text', []]
		]);
		expect(
			marks('current "I" along R1.in -> R1.out', 'current "J" along R1.in -> R1.out [pos=after]')[0]
		).toEqual([
			'Voltages and currents',
			['current R1.in → R1.out label: I → J', 'current R1.in → R1.out pos: mid → after']
		]);
		expect(
			marks('voltage across R1.in -> R1.out', 'voltage "V_R" across R1.in -> R1.out')[0]
		).toEqual(['Voltages and currents', ['voltage R1.in → R1.out label: (none) → V_R']]);
		/* Nothing it compares differs here, only the order of the parts, so it does not say "same". */
		const [first, ...others] = parts.split('\n').slice(1);
		expect(rows(make(wires, ['// input filter', ...others, first].join('\n')))).toEqual([
			'Drawing',
			'Exact text'
		]);
	});
});

describe('JSON in the browser worker', () => {
	const base = { source: make(), width: 760, height: 440, autoBounds: true, title: 'T' } as const;
	it('round-trips a drawing without changing its text', () => {
		const read = readJson({ ...base, mode: 'full' });
		if (!read.ok) throw new Error(read.message);
		expect(writeJson(read.document, { ...base, mode: 'full' })).toMatchObject({
			ok: true,
			source: base.source
		});
	});
	it('reports the path of a mistake and rewrites only when it must', () => {
		const read = readJson({ ...base, mode: 'full' });
		if (!read.ok) throw new Error(read.message);
		const next = structuredClone(read.document) as unknown as {
			components: { kind: string }[];
			connections: unknown[];
		};
		next.connections.pop();
		const rewritten = writeJson(next, { ...base, mode: 'full' });
		expect(rewritten).toMatchObject({ ok: true });
		expect(rewritten.ok && rewritten.source).not.toContain('// input filter');
		next.components[0]!.kind = 'imaginary';
		expect(writeJson(next, { ...base, mode: 'full' })).toMatchObject({
			ok: false,
			issues: [{ path: '/components/0/kind' }]
		});
	});
});

describe('a net path', () => {
	it('starts at the terminal and reaches every line once', () => {
		const d = cableTree([100, 50], 80, [
			{ x: 60, y: 20 },
			{ x: 60, y: 50 },
			{ x: 60, y: 90 }
		]);
		expect(d.match(/M100 50/g)).toHaveLength(2);
		for (const y of [20, 50, 90]) expect(d).toMatch(new RegExp(`(L60 ${y}|M80 ${y}H60)`));
		expect(cableTree([0, 0], 1, [])).toBe('');
	});
	it('orders lanes to avoid crossings and skips nets with no lines', () => {
		expect(laneOrder([10, 20, 30], [[12], [], [31]])).toEqual([0, 2]);
		const order = laneOrder([10, 20], [[40], [22]]);
		expect([...order].sort()).toEqual([0, 1]);
	});
});
