import { expect, it } from 'vitest';
import { convertCircuitikz } from '@schemd/circuitikz';
import { CIRCUITIKZ_PRESETS, setVoltageDirection } from '../circuitikz-presets';
import { guides } from '../../routes/packages/guides.server';

const guide = guides.get('circuitikz')!;

it('converts the documented label example in strict mode and preserves values when hidden', () => {
	const entry = guide.apiDocs.find((doc) => doc.id === 'convertCircuitikz')!;
	expect(entry.fields?.some((field) => field.name === 'options.labels')).toBe(true);
	const preset = CIRCUITIKZ_PRESETS.find((p) => p.id === 'label-sides')!;
	expect(entry.example).toContain(preset.tex);
	const visible = convertCircuitikz(preset.tex, { strict: true, labels: 'value' });
	expect(visible.diagnostics).toEqual([]);
	expect(visible.fence?.labels).toBe('value');
	expect(visible.source).toMatch(/resistor:R1 .*label-pos=top/);
	expect(visible.source).toMatch(/capacitor:C1 .*label-pos=bottom/);
	const hidden = convertCircuitikz(preset.tex, { strict: true, labels: 'none' });
	expect(hidden.fence?.labels).toBe('none');
	expect(hidden.source).toEqual(visible.source);
	expect(hidden.sourceMap).toEqual(visible.sourceMap);
});

it('keeps the switch table and the converted resting contacts in sync', () => {
	const rows = guide.subsetSections!.flatMap((section) => section.rows);
	const preset = CIRCUITIKZ_PRESETS.find((p) => p.id === 'buttons')!;
	const result = convertCircuitikz(preset.tex, { strict: true });
	expect(result.ok).toBe(true);
	for (const [key, type] of [
		['ncs', 'spst-closed'],
		['nopb', 'pushbutton'],
		['ncpb', 'pushbutton-nc']
	] as const) {
		const row = rows.find(([names]) => names.split(', ').includes(key));
		expect(row?.[1]).toContain(`[type=${type}]`);
		expect(result.source).toMatch(new RegExp(`type=${type}(?: |\\])`));
	}
});

it('keeps the polarity table and emitted terminal connections in sync', () => {
	const example = CIRCUITIKZ_PRESETS.find((p) => p.id === 'sources')!;
	const rules = guide.subsetSections!.find((section) => section.id === 'conventions')!.rows;
	expect(rules).toHaveLength(4);
	for (const [direction, voltage, current, battery] of rules) {
		const result = convertCircuitikz(setVoltageDirection(example.tex, direction!), {
			strict: true
		});
		expect(result.ok).toBe(true);
		const terminal = (side: string | undefined) => (side === 'Start' ? 'positive' : 'negative');
		expect(result.source).toContain('V1.' + terminal(voltage) + ' -> I2.');
		expect(result.source).toContain('R1.out -> I1.' + terminal(current));
		expect(result.source).toContain('I1.negative -> B1.' + terminal(battery));
		expect(result.source).toContain(
			'B1.' + (battery === 'Start' ? 'negative' : 'positive') + ' -> V2.' + terminal(voltage)
		);
		expect(result.source).toContain(
			'V2.' + (voltage === 'Start' ? 'negative' : 'positive') + ' -> I2.positive'
		);
	}
});

it('converts the resistor, inductor, instrument and open-circuit examples in strict mode', () => {
	const convert = (id: string) => {
		const preset = CIRCUITIKZ_PRESETS.find((p) => p.id === id)!;
		const result = convertCircuitikz(preset.tex, { strict: true });
		expect(result.ok).toBe(true);
		expect(result.diagnostics).toEqual([]);
		return result.source!;
	};
	const resistors = convert('resistors');
	expect(resistors).toMatch(/resistor:R1 .*standard=iec/);
	expect(resistors).not.toMatch(/resistor:R2 .*standard=iec/);
	const inductors = convert('inductors');
	expect(inductors).toMatch(/inductor:L1 .*standard=iec/);
	expect(inductors).not.toMatch(/inductor:L2 .*standard=iec/);
	const meters = convert('meters');
	for (const kind of ['lamp', 'fuse', 'ammeter', 'voltmeter'])
		expect(meters).toContain('type=' + kind);
	const gap = convert('open');
	expect(gap).toContain('style=chassis');
	expect(gap).toContain('style=signal');
	expect(gap).not.toMatch(/R1\..* -> C1\.|C1\..* -> R1\./);
});
