import { expect, it } from 'vitest';
import { convertCircuitikz } from '@schemd/circuitikz';
import { CIRCUITIKZ_PRESETS } from '../circuitikz-presets';
import { circuitikzFeatures, detectCircuitikzFeatures } from './circuitikz-features';
import { guides } from '../../routes/packages/guides.server';

it('keeps switch support when the converter rejects the label visibility option', () => {
	const features = detectCircuitikzFeatures((source, options) => {
		if (options && 'labels' in options) throw new TypeError('Unknown option');
		return convertCircuitikz(source.replace(/ncs|ncpb|nopb/g, 'nos'), options);
	});
	expect(features).toEqual({ labels: false, switches: true });
});

it('only documents controls the installed converter can demonstrate', () => {
	const guide = guides.get('circuitikz')!;
	const fields = guide.apiDocs.find((doc) => doc.id === 'convertCircuitikz')!.fields!;
	expect(fields.some((field) => field.name === 'options.labels')).toBe(circuitikzFeatures.labels);
	const rows = guide.subsetSections!.flatMap((section) => section.rows);
	expect(rows.some((row) => row[0]?.includes('ncs,'))).toBe(circuitikzFeatures.switches);
	for (const preset of CIRCUITIKZ_PRESETS) {
		if (!preset.requires) continue;
		const result = convertCircuitikz(preset.tex, { strict: true });
		expect(result.ok, preset.id).toBe(circuitikzFeatures[preset.requires]);
		if (!result.ok) continue;
		const tokens =
			preset.requires === 'labels'
				? ['label-pos=top', 'label-pos=bottom']
				: ['type=spst-closed', 'type=pushbutton]', 'type=pushbutton-nc'];
		for (const token of tokens) expect(result.source).toContain(token);
	}
});
