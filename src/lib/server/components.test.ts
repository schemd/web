import { describe, expect, it } from 'vitest';
import * as core from '@schemd/core';
import { RC_FILTER_BOUNDS, RC_FILTER_SOURCE } from '../diagrams';
import { partDeclaration } from '../editor-operations';
import { plotterEvidence } from '../plotter-evidence';
import { describeComponentPorts } from '@schemd/core/schema';
import { componentReference, componentSheet } from './components';

describe('generated component references', () => {
	it('rejects unknown and inherited object keys', () => {
		for (const kind of ['constructor', 'toString', '__proto__', 'unknown'])
			expect(componentSheet(kind)).toBeUndefined();
	});
	it('opens every default and variant source inside the default playground canvas', () => {
		for (const kind of core.COMPONENT_KINDS) {
			const sheet = componentSheet(kind)!;
			for (const specimen of [sheet.specimen, ...(sheet.variants?.specimens ?? [])]) {
				expect(() =>
					core.compileSchematic(specimen.source, {
						bounds: { width: 960, height: 640 },
						title: kind
					})
				).not.toThrow();
			}
		}
	});
	it('places every inserted default within the default canvas', () => {
		for (const entry of componentReference()) {
			const source = entry.template.replace(
				'at (X, Y)',
				`at (${Math.max(90, entry.inset.x)}, ${Math.max(90, entry.inset.y)})`
			);
			expect(() =>
				core.compileSchematic(source, { bounds: { width: 960, height: 640 }, title: entry.kind })
			).not.toThrow();
		}
	});
	it('finds space for every library part in the starter circuit', () => {
		const options = { bounds: RC_FILTER_BOUNDS, title: 'Starter' };
		const evidence = plotterEvidence(
			core,
			core.compileSchematic(RC_FILTER_SOURCE, options),
			options
		);
		for (const part of componentReference()) {
			const source =
				RC_FILTER_SOURCE +
				'\n' +
				partDeclaration(
					RC_FILTER_SOURCE,
					part,
					options.bounds.width,
					options.bounds.height,
					evidence
				);
			const { document } = core.compileSchematic(source, options);
			expect(document.components.at(-1)?.kind).toBe(part.kind);
			expect(document.components).toHaveLength(evidence.parts.length + 1);
		}
	});
	it('says any side only for the parts that are one pin at their centre', () => {
		const central = core.COMPONENT_KINDS.filter((kind) =>
			componentSheet(kind)!.pins.some((pin) => pin.side === 'any side')
		);
		expect(central.sort()).toEqual(['junction', 'testpoint']);
		for (const kind of central)
			for (const [x, y] of [
				[150, 400],
				[650, 400],
				[400, 150],
				[400, 650]
			])
				expect(
					core.compileSchematic(
						`${kind}:A at (400, 400) #blue\njunction:B at (${x}, ${y}) #blue\nB.node -> A.node #blue [ortho]`,
						{ bounds: { width: 800, height: 800 }, title: kind }
					).svg
				).toContain(`M ${x} ${y} ${x === 400 ? 'V' : 'H'} 400"`);
	});
	it('reports each variant terminal set from its actual options', () => {
		const sheet = componentSheet('transistor')!;
		for (const variant of sheet.variants!.specimens)
			expect(variant.pins.map((pin) => pin.name)).toEqual(
				describeComponentPorts('transistor', { type: variant.value })
			);
		expect(
			sheet.variants!.specimens.find((item) => item.value === 'nmos')!.pins.map((pin) => pin.name)
		).toContain('gate');
		expect(sheet.options.find((opt) => opt.name === 'enclosure')?.values).toEqual([
			'circle',
			'none'
		]);
		expect(
			core.compileSchematic('transistor:Q1 at (120, 136) #amber [type=npn enclosure=none]', {
				bounds: { width: 320, height: 240 },
				title: 'bare npn'
			}).svg
		).not.toContain('<circle');
	});
	it('exposes the four-terminal transformer datasheet and inductor valuesByType restrictions', () => {
		const transformer = componentSheet('transformer')!;
		expect(transformer.pins.map((pin) => pin.name)).toEqual([
			'primary-in',
			'primary-out',
			'secondary-in',
			'secondary-out'
		]);
		expect(transformer.variants?.option).toBe('core');
		expect(transformer.variants?.specimens.map((item) => item.value)).toEqual(['iron', 'air']);
		const inductor = componentSheet('inductor')!;
		const standard = inductor.options.find((opt) => opt.name === 'standard')!;
		expect(standard.values).toEqual(['ieee', 'iec']);
		expect(standard.valuesByType).toEqual(['ieee when type=coupled', 'ieee when type=transformer']);
	});
});
