/** The recorded voltage divider the home page follows through four formats. */
import * as core from '@schemd/core';
import { buildNetlist, compileSchematic } from '@schemd/core';
import { schemdToJson } from '@schemd/json';
import type { FollowDemo } from '#lib/continuity/FollowOneNet.svelte';
import { traceNets } from '#lib/continuity/nets.ts';
import { plotterEvidence } from '#lib/plotter-evidence.ts';
import samples from './spice-examples.json';

let cache: FollowDemo | undefined;

export function followDemo(): FollowDemo {
	if (cache) return cache;
	const sample = samples.find(({ id }) => id === 'divider')!;
	const fence = { title: sample.title, bounds: 'auto' as const };
	const result = compileSchematic(sample.source, { ...fence, mode: 'full', idPrefix: 'follow' });
	const nets = traceNets(buildNetlist(result.document));
	const keys = new Map(nets.flatMap((net) => net.pins.map((pin) => [pin, net.key] as const)));
	cache = {
		source: sample.source,
		svg: result.svg,
		wires: plotterEvidence(core, result, fence).wires.map(({ line, d }) => ({ line, d })),
		nets,
		deck: sample.deck.trim(),
		nodes: sample.pinMap.split('\n').flatMap((row) => {
			const [node, pin] = row.split(' ');
			const key = keys.get(pin ?? '');
			return node && key ? [[node, key] as const] : [];
		}),
		json: JSON.stringify(schemdToJson(sample.source, fence), null, 2)
	};
	return cache;
}
