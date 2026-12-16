import { expect, it } from 'vitest';
import { convertCircuitikz } from '@schemd/circuitikz';
import { CIRCUITIKZ_PRESETS } from '../circuitikz-presets';
import { guides } from '../../routes/packages/guides.server';

const guide = guides.get('circuitikz')!;

it('converts the documented label example in strict mode and preserves values when hidden', () => {
	const entry = guide.apiDocs.find((doc) => doc.id === 'convertCircuitikz')!;
	expect(entry.fields?.some((field) => field.name === 'options.labels')).toBe(true);
	const preset = CIRCUITIKZ_PRESETS.find((p) => p.id === entry.presetId)!;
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
