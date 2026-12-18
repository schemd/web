import { expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { convertCircuitikz } from '@schemd/circuitikz';
import {
	CIRCUITIKZ_PRESETS,
	referenceImage,
	toggleVoltageRP,
	changedSources
} from './circuitikz-presets';
import { normalizeCompileRequest } from './compile-contract';

it('pairs only exact built-in examples with their locally rendered TeX references', () => {
	for (const preset of CIRCUITIKZ_PRESETS) {
		for (const tex of [preset.tex, toggleVoltageRP(preset.tex)]) {
			const path = referenceImage(tex);
			expect(path).toMatch(/^\/circuitikz\/.+\.png$/);
			expect(existsSync('static' + path)).toBe(true);
			expect(referenceImage(tex + '% custom')).toBe('');
		}
	}
});
it('highlights changed source directions and excludes unchanged components', () => {
	const tex = CIRCUITIKZ_PRESETS[0]!.tex;
	const a = convertCircuitikz(tex).source!;
	const b = convertCircuitikz(toggleVoltageRP(tex)).source!;
	const unchanged = '\nsource:B2 at (80, 350) #blue [type=battery orientation=up]';
	expect(changedSources(a + unchanged, b + unchanged)).toEqual(['B1']);
	expect(changedSources(a, a)).toEqual([]);
});
it('keeps technical rendering opt-in at the shared request boundary', () => {
	const request = { source: '', title: 'Lab', width: 300, height: 200, mode: 'full' };
	expect(normalizeCompileRequest(request)).toEqual(request);
	expect(normalizeCompileRequest({ ...request, technical: true })?.technical).toBe(true);
	expect(normalizeCompileRequest({ ...request, technical: 'yes' })).toBeUndefined();
});
