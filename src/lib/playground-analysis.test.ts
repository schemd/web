import { describe, expect, it } from 'vitest';
import { compileSchematic } from '@schemd/core';
import { explainFailure, formatDrawing, analyzeDrawing } from './playground-analysis';
import { HOST_COMPILER_LIMITS } from './compile-contract';
const source = String.raw`source:V5 "V_{ref}^{\pm}" at (100, 150) #blue [type=voltage-dc]
inductor:L5 "4.7 \mu H" at (330, 150) #cyan [orientation=down]
qgate:Q5 "R_y" at (570, 150) #purple [parameter="\pi/8" phase="e^{i\theta}"]
port:O5 "\langle Z \rangle" at (800, 150) #emerald`;
const request = {
	source,
	width: 760,
	height: 440,
	title: 'Workspace schematic',
	mode: 'full' as const
};
const fence = {
	bounds: { width: 760, height: 440 },
	title: request.title,
	limits: HOST_COMPILER_LIMITS
};
describe('playground compiler actions', () => {
	it('repairs the original O5 sheet, including a fixed-sheet move that clears the entire label', () => {
		const result = explainFailure(request, fence);
		expect(result.issues[0]?.line).toBe(4);
		expect(result.ghost).toContain('stroke-dasharray');
		expect(result.repairs.map((r) => r.label)).toEqual(
			expect.arrayContaining([
				'Fit sheet automatically',
				expect.stringMatching(/^Expand sheet/),
				expect.stringMatching(/^Move O5/)
			])
		);
		for (const repair of result.repairs) {
			const fixed = { ...request, ...repair.patch };
			expect(() =>
				compileSchematic(fixed.source, {
					...fence,
					bounds: repair.patch.autoBounds ? 'auto' : { width: fixed.width, height: fixed.height }
				})
			).not.toThrow();
		}
	});
	it('preserves connectivity and exposes selectable pins after formatting', () => {
		const options = { ...fence, bounds: 'auto' as const };
		const formatted = formatDrawing(request, options, 'canonical');
		const analyze = (src: string) => analyzeDrawing(compileSchematic(src, options), options);
		expect(analyze(formatted.source).netlist.nodes.map((n) => n.id)).toEqual(
			analyze(source).netlist.nodes.map((n) => n.id)
		);
		expect(analyze(source).pins.some((p) => p.id.startsWith('O5.'))).toBe(true);
	});
	it('keeps independent source errors visible without suggesting a sheet edit', () => {
		const res = explainFailure({ ...request, source: 'bad-one\nbad-two' }, fence);
		expect(res.issues.map((i) => i.line)).toEqual([1, 2]);
		expect(res.ghost).toBeUndefined();
	});
});

it('only combines repairs after recompiling the complete draft', () => {
	const src = 'resistor:R1 "R" at (130,120)\ndiode:D1 "D" at (310,120)';
	const result = explainFailure({ ...request, source: src }, fence);
	expect(result.repairs[0]?.patch.source).toBe(
		'resistor:R1 "R" at (130,120) #amber\ndiode:D1 "D" at (310,120) #rose'
	);
	expect(
		explainFailure({ ...request, source: src + '\ninvalid' }, fence).repairs.some((r) =>
			r.label.includes('safe fixes')
		)
	).toBe(false);
});
it('repairs an explicit bus width without guessing one bit or changing labels', () => {
	const src = 'port:A "width=4" #blue [width=8]\nport:B #blue [width=8]\nA.out -> B.in #cyan';
	for (const suffix of ['', ' [ortho]', ' [ortho width=2]']) {
		const edit = explainFailure({ ...request, source: src + suffix }, fence).repairs[0];
		expect(edit?.patch.source).toBe(src + ' [ortho width=8]');
		expect(() => compileSchematic(edit!.patch.source!, fence)).not.toThrow();
	}
});
it('patches component options locally without reformatting the surrounding source', () => {
	const src = '// note\nresistor:R1 "R" at (130,120) #amber';
	const result = formatDrawing({ ...request, source: src }, fence, 'patch', {
		op: 'set-option',
		id: 'R1',
		key: 'orientation',
		value: 'down'
	});
	expect(result.source).toContain('// note\nresistor:R1');
	expect(result.source).toContain('orientation=down');
});
it('flips direction and removes negative distance for placement-negative-gap', () => {
	const src =
		'resistor:R1 "1 k" at (300, 150) #amber\nresistor:R2 "2 k" right-of R1 by -160 #amber';
	const result = explainFailure({ ...request, source: src }, { ...fence, bounds: 'auto' });
	expect(result.issues[0]?.subcode).toBe('placement-negative-gap');
	const edit = result.repairs[0];
	expect(edit?.patch.source).toBe(
		'resistor:R1 "1 k" at (300, 150) #amber\nresistor:R2 "2 k" left-of R1 by 160 #amber'
	);
	expect(() => compileSchematic(edit!.patch.source!, { ...fence, bounds: 'auto' })).not.toThrow();
});
