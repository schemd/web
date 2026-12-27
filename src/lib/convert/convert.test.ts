import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { circuit } from '../circuits.ts';
import { checkPins, checkSpice, kicadGroups } from '../continuity/check.ts';
import { linesByNet, traceNets } from '../continuity/nets.ts';
import { nativeTools, sha256 } from '../packages/native.ts';
import { adapter } from './adapter.ts';
import manifest from './module.json';
import { buildNetlist, parseSchematic } from '@schemd/core';

const bytes = readFileSync('src/lib/convert/convert.wasm');
const convert = adapter(new WebAssembly.Module(bytes));
const parse = (source: string) => parseSchematic(source, { title: 'Test', bounds: 'auto' });
const netsOf = (source: string) => traceNets(buildNetlist(parse(source)));
const spiceCheck = (source: string, change = (deck: string) => deck, strict = true) =>
	checkSpice(
		change(convert('to-spice', source, { strict }).text),
		parse(source).components,
		netsOf(source)
	);
const board = circuit('board')!.text;
const divider = circuit('divider')!.text;

describe('SPICE and KiCad converter module', () => {
	it('is the build its manifest describes, within the size limits of an optional module', () => {
		expect(sha256(bytes)).toBe(manifest.sha256);
		expect(bytes.length).toBe(manifest.bytes);
		// Keep in sync with scripts/check-build-budget.ts (schemd-spice 0.2.0 + zlib variance).
		expect(bytes.length).toBeLessThan(620 * 1024);
		expect(gzipSync(bytes).length).toBeLessThan(240 * 1024);
		const lock = readFileSync('integrations/convert/Cargo.lock', 'utf8');
		for (const [name, version] of Object.entries(manifest.crates))
			expect(lock).toContain(`name = "${name}"\nversion = "${version}"\nsource = "registry`);
	});

	it('reads a KiCad sheet, keeps its positions, and confirms the connections', () => {
		const kept = convert('from-kicad', board);
		expect(kept).toMatchObject({ verified: true, warnings: [] });
		expect(kept.text).toContain('resistor:R1 "330" at (300, 120)');
		expect(kept.text).toContain('net=LED_A');
		const arranged = convert('from-kicad', board, { arrange: true });
		expect(arranged.verified).toBe(true);
		expect(arranged.text).not.toContain(' at (');
	});

	it('exports a drawing with voltage and current references as if it had none', () => {
		const marked = `${divider}\nvoltage "V" across R1.in -> R1.out\n  current along R1.in -> R1.out`;
		for (const operation of ['to-spice', 'to-kicad'] as const)
			expect(convert(operation, marked)).toEqual(convert(operation, divider));
		expect(() => convert('to-spice', `${divider}\nvoltage "V" along R1.in -> R1.out`)).toThrow(
			/line \d+/
		);
		expect(() =>
			convert('to-spice', `${divider}\nvoltage "V" across MISSING.in -> R1.out`)
		).toThrow(/line \d+/);
		expect(() => convert('to-spice', 'voltage "V" across R1.in -> R1.out')).toThrow(/line 1/);
	});

	it('writes a KiCad netlist with the same pins on the same nets', () => {
		const { text } = convert('to-kicad', divider);
		const nets = netsOf(divider);
		const check = checkPins(nets, kicadGroups(text));
		expect(check).toMatchObject({ same: true, compared: 6, total: 8 });
		expect(check.missing).toEqual(['OUT.in', 'G1.in']);
		const found = linesByNet(text, nets);
		const out = nets.find((net) => net.name === 'out')!;
		const lines = text.split('\n');
		expect(found.get(out.key)!.map((line) => lines[line]!.trim())).toEqual([
			'(net (code "2") (name "out")',
			'(node (ref "R1") (pin "out") (pinfunction "out"))',
			'(node (ref "R2") (pin "in") (pinfunction "in"))'
		]);
	});

	it('carries a KiCad board to SPICE and back without changing a connection', () => {
		const source = convert('from-kicad', board).text;
		const deck = convert('to-spice', source, { strict: false });
		expect(spiceCheck(source, undefined, false).same).toBe(true);
		expect(convert('from-spice', deck.text).verified).toBe(true);
	});

	it('refuses what it cannot hold, and names the line', () => {
		expect(() => convert('to-spice', circuit('adder')!.text, { strict: true })).toThrow('line 3');
		expect(() => convert('from-kicad', '(kicad_sch')).toThrow('line 1');
		expect(() => convert('to-spice', '')).toThrow('between 1 byte and 256 KB');
	});
});

describe('SPICE pin checks', () => {
	const filter = `source:V1 "5 V" at (90, 160) #blue [type=voltage-dc]
resistor:R1 "10 k" at (250, 80) #amber
resistor:R2 "1 k" at (410, 80) #amber
capacitor:C1 "1 nF" at (560, 160) #cyan [orientation=down]
ground:G1 at (250, 300) #slate
V1.positive -> R1.in #blue [ortho]
R1.out -> R2.in #amber [ortho net=mid]
R2.out -> C1.in #cyan [ortho net=vout]
C1.out -> G1.in #slate [ortho]
V1.negative -> G1.in #slate [ortho]`;

	it('counts only the pins a device card connects', () => {
		expect(spiceCheck(filter)).toEqual({ compared: 8, total: 9, missing: ['G1.in'], same: true });
		const port = filter + '\nport:P1 "P" at (700, 80) #blue\nC1.in -> P1.in #cyan [ortho]';
		expect(spiceCheck(port)).toEqual({
			compared: 8,
			total: 10,
			missing: ['P1.in', 'G1.in'],
			same: true
		});
	});
	it.each([
		['one node changed', /^(R2 \S+) vout/m, '$1 mid'],
		['two pins of a source swapped', /^V1 (\S+) (\S+)/m, 'V1 $2 $1'],
		['ground written as a node', /^(C1 \S+) 0/m, '$1 far'],
		['a card left out', /^R1 .*\n/m, ''],
		['a card nothing in the drawing explains', /^R1 /m, 'R9 vout 0 1k\nR1 '],
		['ground given another name throughout', /(?<=^(?:V1|C1) \S+) 0\b/gm, ' earth'],
		['two nodes that differ only in case', /\bvout\b/g, 'MID'],
		['a node that SPICE reads as ground', /\bvout\b/g, 'GND']
	])('notices %s, whatever the converter reports', (_, from, to) => {
		const check = spiceCheck(filter, (deck) => {
			expect(deck).toMatch(from);
			return deck.replace(from, to);
		});
		expect(check.same).toBe(false);
	});
	it('takes another spelling of the same node as the same node', () => {
		for (const [from, to] of [
			[/(?<=^V1 \S+) 0\b/m, ' Gnd'],
			[/^(R2 )mid/m, '$1MID']
		] as const)
			expect(
				spiceCheck(filter, (deck) => {
					expect(deck).toMatch(from);
					return deck.replace(from, to);
				}).same
			).toBe(true);
	});
	it.each([
		['mid', 'MID', /^R1 MID mid_2 /m, 'names that differ only in case'],
		['GND', 'vin', /^R1 vin GND_2 /m, 'a net named GND beside a ground'],
		['gnd', 'vin', /^R1 vin gnd_2 /m, 'the same in small letters']
	])('keeps the nets %s and %s apart: %s', (name, other, card) => {
		const source = filter
			.replace('net=mid', 'net=' + name)
			.replace('-> R1.in #blue [ortho]', '-> R1.in #blue [ortho net=' + other + ']');
		const joined = (text: string) =>
			netsOf(text)
				.map((net) =>
					net.pins
						.filter((pin) => !/^G/.test(pin))
						.sort()
						.join(' ')
				)
				.sort();
		for (const options of [{ strict: true }, { strict: false }, { strict: true, ltspice: true }]) {
			const deck = convert('to-spice', source, options).text;
			expect(deck).toMatch(card);
			/* Reading it back joins the same pins. */
			const back = convert('from-spice', deck, { strict: true });
			expect(back).toMatchObject({ verified: true, warnings: [] });
			expect(joined(back.text)).toEqual(joined(source));
		}
		expect(spiceCheck(source)).toMatchObject({ same: true, compared: 8 });
		/* A deck that was written without the suffix is not certified. */
		expect(spiceCheck(source, (deck) => deck.replaceAll(name + '_2', name)).same).toBe(false);
	});
	it('gives two parts whose names differ only in case a name each', () => {
		const pair = filter.replaceAll('R2', 'r1');
		expect(convert('to-spice', pair, { strict: true }).text).toMatch(/^r1_2 mid vout /m);
		expect(spiceCheck(pair)).toMatchObject({ same: true, compared: 8 });
		expect(spiceCheck(pair, (deck) => deck.replace(/^r1_2/m, 'r1')).same).toBe(false);
		expect(spiceCheck(filter.replaceAll('R2', 'r2'))).toMatchObject({ same: true, compared: 8 });
		/* GND is a name for a node, so a part may have it beside the ground, whose node is 0. */
		const named = filter.replaceAll('R2', 'R0').replaceAll('C1', 'GND');
		expect(spiceCheck(named)).toMatchObject({ same: true, compared: 8 });
	});
	it('says what an import cannot keep, and refuses it in strict mode', () => {
		const deck = 'RC low-pass filter\nV1 in 0 SIN(0 1 1k)\nR1 in out 1k\nC1 out 0 1u IC=2\n.end\n';
		const read = convert('from-spice', deck);
		expect(read.verified).toBe(true);
		expect(read.warnings).toEqual([
			expect.stringMatching(/^warning\[lossy-waveform\] line 2: .*frequency/),
			expect.stringMatching(/^warning\[dropped-parameter\] line 4: .*IC=2/)
		]);
		expect(() => convert('from-spice', deck, { strict: true })).toThrow('lossy-waveform');
	});
	it('refuses a unit that does not fit the part in strict mode', () => {
		const wrong = filter.replace('"10 k"', '"2.2 V"');
		expect(() => convert('to-spice', wrong, { strict: true })).toThrow('unit-mismatch');
		expect(convert('to-spice', wrong).warnings).toHaveLength(1);
	});
	it('takes a net named GND as the ground when nothing else is', () => {
		const source = filter
			.replace(/^ground.*\n/m, '')
			.replace(/^C1.out.*\n/m, '')
			.replace(
				'V1.negative -> G1.in #slate [ortho]',
				'V1.negative -> C1.out #slate [ortho net=GND]'
			);
		expect(spiceCheck(source)).toEqual({ compared: 8, total: 8, missing: [], same: true });
	});
	it('reads the card of every kind of part the exporter writes', () => {
		const wire = (id: string, ports: string[]) =>
			ports.map((port, i) => `${id}.${port} -> N${i + 1}.node #blue [ortho]`);
		const cases: [string, string[]][] = [
			['resistor:A "1 k"', ['in', 'out']],
			['inductor:A "1 m"', ['in', 'out']],
			['load:A "10"', ['in', 'out']],
			['protection:A "F"', ['in', 'out']],
			['switch:A "S"', ['in', 'out']],
			['meter:A "M" [type=ammeter]', ['in', 'out']],
			['meter:A "M"', ['in', 'out']],
			['diode:A "D" [type=led]', ['anode', 'cathode']],
			['transistor:A "Q"', ['collector', 'base', 'emitter']],
			['transistor:A "M" [type=pmos]', ['drain', 'gate', 'source']],
			['transistor:A "J" [type=njfet]', ['drain', 'gate', 'source']],
			['amplifier:A "U"', ['positive', 'negative', 'out']],
			['transformer:A "2:1"', ['primary-in', 'primary-out', 'secondary-in', 'secondary-out']],
			[
				'transformer:A "2:1" [dots=opposite]',
				['primary-in', 'primary-out', 'secondary-in', 'secondary-out']
			],
			['source:A "1 mA" [type=current-dc]', ['positive', 'negative']],
			...['vcvs', 'vccs', 'ccvs', 'cccs'].map((type): [string, string[]] => [
				`source:A "2" [type=${type}]`,
				['positive', 'negative', 'control-positive', 'control-negative']
			])
		];
		for (const [part, ports] of cases) {
			const [, head, options = ''] = /^([^[]+?)( \[.*)?$/.exec(part)!;
			const source = [
				`${head} at (300, 200) #blue${options}`,
				...ports.map((_, i) => `testpoint:N${i + 1} "T" at (${100 + 150 * i}, 500) #slate`),
				...wire('A', ports)
			].join('\n');
			const check = spiceCheck(source);
			expect(check, part).toMatchObject({ same: true, compared: ports.length });
			expect(check.missing, part).toEqual(ports.map((_, i) => `N${i + 1}.node`));
		}
	});
	it('reads one ground from several ground symbols, and a rail as the source it becomes', () => {
		const source = `power:VCC "5 V" at (100, 40) #blue
resistor:R1 "1 k" at (100, 160) #amber [orientation=down]
resistor:R2 "1 k" at (300, 160) #amber [orientation=down]
ground:G1 at (100, 300) #slate
ground:G2 at (300, 300) #slate
VCC.in -> R1.in #blue
VCC.in -> R2.in #blue
R1.out -> G1.in #slate
R2.out -> G2.in #slate`;
		expect(spiceCheck(source)).toEqual({
			compared: 5,
			total: 7,
			missing: ['G1.in', 'G2.in'],
			same: true
		});
	});
});

describe('pin checks', () => {
	const nets = [
		{ key: 'a', pins: ['R1.out', 'R2.in'] },
		{ key: 'b', pins: ['R2.out', 'G.in'] }
	];
	it('counts what it saw and names what it did not', () => {
		expect(checkPins(nets, [['R1.out', 'R2.in'], ['R2.out']])).toEqual({
			compared: 3,
			total: 4,
			missing: ['G.in'],
			same: true
		});
	});
	it('fails when a net was split, two were joined, or a pin is not in the drawing', () => {
		expect(checkPins(nets, [['R1.out'], ['R2.in']]).same).toBe(false);
		expect(checkPins(nets, [['R1.out', 'R2.in', 'R2.out']]).same).toBe(false);
		expect(checkPins(nets, [['R1.out', 'R9.in']]).same).toBe(false);
	});
});

it('records what the shipped Rust compiler really writes', async () => {
	const { CIRCUITS } = await import('../circuits.ts');
	const { prepare } = await import('../packages/run.ts');
	const { default: recorded } = await import('../server/rust-hashes.json');
	const tools = await nativeTools();
	for (const item of CIRCUITS) {
		const { source, fence } = await prepare(item, tools);
		const { svg, snapshot } = tools.rust(source, fence);
		expect({ svg: sha256(svg), snapshot: sha256(snapshot) }, item.id).toEqual(
			(recorded as Record<string, unknown>)[item.id]
		);
	}
});
