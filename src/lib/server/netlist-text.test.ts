import { buildNetlist, parseSchematic, SCHEMATIC_RULES, verifyNetlist } from '@schemd/core';
import { describeNetlist } from '@schemd/core/describe';
import { describe, expect, it } from 'vitest';
import { RELATIVE_PLACEMENT_SOURCE } from '#lib/diagrams.ts';
import { findingText, netlistText } from './netlist-text.ts';

const fence = { bounds: { width: 900, height: 520 }, title: 'Netlist text' };
const netlistOf = (source: string) => buildNetlist(parseSchematic(source, fence));
const sample = netlistOf(RELATIVE_PLACEMENT_SOURCE);
const translated = ['es', 'de', 'fr'] as const;

describe('the description of a circuit', () => {
	it('keeps the sentences of the compiler in English', () => {
		expect(netlistText(sample, 'en')).toEqual(describeNetlist(sample));
	});
	it('counts in every other language without a plural', () => {
		expect(translated.map((locale) => netlistText(sample, locale).headline)).toEqual([
			'Componentes: 6. Redes: 3. Señales: eléctrico.',
			'Bauteile: 6. Netze: 3. Signale: elektrisch.',
			'Composants : 6. Équipotentielles : 3. Signaux : électrique.'
		]);
	});
	it('names every part and every terminal', () => {
		const text = netlistText(sample, 'de');
		expect(text.inventory).toContain('resistor R1 (10 kΩ)');
		expect(text.connections).toHaveLength(sample.nets.length);
		expect(text.connections[0]).toBe('Ein unbenanntes Netz verbindet VIN.positive und R1.in.');
	});
	it('describes a circuit without wires, and one without parts', () => {
		const alone = netlistOf('resistor:R1 "R" at (100, 100) #amber');
		const empty = { nodes: [], nets: [], edges: [] };
		for (const locale of translated)
			for (const netlist of [alone, empty]) {
				const text = netlistText(netlist, locale);
				const english = describeNetlist(netlist);
				expect(text.headline).not.toBe(english.headline);
				expect(text.inventory).not.toBe(english.inventory);
			}
	});
});

describe('the findings of the design rules', () => {
	/* The parser refuses some of these, so the netlist is changed by hand. */
	const net = (id: string, terminals: string[], extra = {}) => ({
		id,
		name: id,
		signalKinds: ['digital' as const],
		widths: [],
		lines: [3],
		terminals: terminals.map((end) => {
			const [componentId, port] = end.split('.') as [string, string];
			return { componentId, port };
		}),
		...extra
	});
	const node = (id: string, kind: string) => ({ id, kind, label: id, x: 0, y: 0, ports: [] });
	const wire = {
		from: { componentId: 'A', port: 'out' },
		to: { componentId: 'B', port: 'out' },
		netId: 'x',
		signalKind: 'digital' as const,
		width: undefined,
		line: 3
	};
	const findings = verifyNetlist({
		nodes: [node('A', 'port'), node('B', 'port'), node('G', 'ground'), node('P', 'power')],
		nets: [
			net('x', ['A.out', 'B.out'], { signalKinds: ['digital', 'quantum'], widths: [4, 8] }),
			net('rail', ['G.in', 'P.in'])
		],
		edges: [wire, { ...wire, line: 4 }]
	});

	it('covers every rule', () => {
		expect(new Set(findings.map((finding) => finding.code))).toEqual(
			new Set(Object.keys(SCHEMATIC_RULES))
		);
	});
	it.each(translated)('writes every finding in %s', (locale) => {
		for (const finding of findings) {
			const text = findingText(finding, locale);
			expect(text, finding.code).not.toBe(finding.message);
			expect(text, finding.code).not.toMatch(/\{\d\}| and /);
		}
	});
	it('keeps the names and numbers', () => {
		const text = (code: string) =>
			findingText(
				findings.find((finding) => finding.code === code)!,
				'de'
			);
		expect(text('width-mismatch')).toBe('Netz x gibt die Breiten 4 und 8 an.');
		expect(text('duplicate-connection')).toBe('A.out und B.out sind bereits in Zeile 3 verbunden.');
	});
	it('leaves English and unknown sentences as they are', () => {
		const finding = findings[0]!;
		expect(findingText(finding, 'en')).toBe(finding.message);
		expect(findingText({ code: finding.code, message: 'Something new.' }, 'de')).toBe(
			'Something new.'
		);
	});
});
