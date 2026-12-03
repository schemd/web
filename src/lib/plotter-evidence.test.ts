import { describe, expect, it } from 'vitest';
import * as core from '@schemd/core';
import { compileSchematic, componentObstacleRectangle } from '@schemd/core';
import { plotterEvidence } from './plotter-evidence.ts';
import { HERO_SPEC } from './server/landing.ts';

const DRAFTED = `source:VS "5 V" #slate [type=voltage-dc]
resistor:RS "10 k\\Omega" #amber
capacitor:CS "100 nF" #cyan [orientation=down]
ground:GS #slate

VS.positive -> RS.in #blue [ortho]
RS.out -> CS.in #cyan [ortho]
CS.out -> GS.in #slate [ortho]
VS.negative -> GS.in #slate [ortho]`;

const RELATIVE = `resistor:R4 "10 k" at (200, 120) #amber [orientation=down]
ground:G4 "0 V" below R4 by 20 aligned-x with R4 #slate
R4.out -> G4.in #slate [ortho]`;

function evidenceFor(source: string, bounds: core.SchematicFence['bounds']) {
	const fence = { bounds, title: 'Evidence' };
	const compiled = compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'ev' });
	return { compiled, evidence: plotterEvidence(core, compiled, fence) };
}

describe('plotter evidence', () => {
	it('reports a fixed sheet and the router keep-out for every pinned part', () => {
		const fence = { width: HERO_SPEC.width, height: HERO_SPEC.height };
		const { compiled, evidence } = evidenceFor(HERO_SPEC.source, fence);
		expect(evidence.bounds).toBe('fixed');
		expect(evidence.sheet).toEqual(compiled.sheet);
		expect(evidence.clearance).toBe(core.SCHEMATIC_OBSTACLE_CLEARANCE);
		expect(evidence.cell).toBe(core.SCHEMATIC_CONGESTION_CELL_SIZE);
		expect(evidence.parts.every((part) => part.placed === 'explicit')).toBe(true);
		for (const component of compiled.document.components) {
			const part = evidence.parts.find((entry) => entry.id === component.id)!;
			const keepOut = componentObstacleRectangle(component);
			expect(part.keepOut).toEqual({
				x: keepOut.minX,
				y: keepOut.minY,
				width: keepOut.maxX - keepOut.minX,
				height: keepOut.maxY - keepOut.minY
			});
		}
	});

	it('carries each routed path as drawn, its net, and the pins it joins', () => {
		const { compiled, evidence } = evidenceFor(HERO_SPEC.source, { width: 840, height: 600 });
		expect(evidence.wires).toHaveLength(compiled.document.connections.length);
		const drawn = [...compiled.svg.matchAll(/class="[^"]*schematic-trace[^"]*" d="([^"]+)"/g)].map(
			(match) => match[1]
		);
		expect(evidence.wires.map((wire) => wire.d)).toEqual(drawn);
		const first = evidence.wires[0]!;
		expect(first).toMatchObject({ line: 12, netId: '$1', from: { id: 'VIN' }, to: { id: 'R1' } });
		/* A routed wire starts and ends on its pins. */
		for (const wire of evidence.wires) {
			expect(wire.d.startsWith(`M ${wire.from.x} ${wire.from.y}`)).toBe(true);
		}
		expect(evidence.congestion).toEqual(compiled.routing.congestion);
	});

	it('numbers drafted parts in the order the compiler placed them on a measured sheet', () => {
		const { compiled, evidence } = evidenceFor(DRAFTED, 'auto');
		expect(evidence.bounds).toBe('auto');
		expect(evidence.margin).toBe(core.SCHEMATIC_SHEET_MARGIN);
		expect(evidence.sheet).toEqual(compiled.sheet);
		expect(evidence.parts.map((part) => [part.id, part.placed, part.order])).toEqual(
			compiled.placements.map((placement, index) => [placement.id, 'drafted', index + 1])
		);
	});

	it('keeps the relation a part was placed against', () => {
		const { evidence } = evidenceFor(RELATIVE, 'auto');
		const ground = evidence.parts.find((part) => part.id === 'G4')!;
		expect(ground.placed).toBe('relative');
		expect(ground.relations).toEqual([
			{ kind: 'below', ref: 'R4', gap: 20 },
			{ kind: 'aligned-x', ref: 'R4' }
		]);
		expect(evidence.parts.find((part) => part.id === 'R4')!.placed).toBe('explicit');
	});
});
