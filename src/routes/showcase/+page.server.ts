import type { PageServerLoad } from './$types';
import { compileSchematic } from '@schemd/core';
import { createSchemdMcpServer } from '@schemd/mcp';
import { circuit } from '#lib/circuits.ts';
import { linesOf } from '#lib/continuity/follow.svelte.ts';
import { arrivalLines } from '#lib/packages/arrival.ts';
import { measure } from '#lib/packages/measure.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { recordedRust, specimen, specimenView } from '#lib/server/packages.ts';

const print = (value: unknown) => JSON.stringify(value, null, 2);

/** A client that sends a wrong document, reads the refusals and corrects it. Every reply is real. */
async function conversation() {
	const shown = await specimen(circuit('ghz')!);
	const good = JSON.parse(shown.circuit.text) as {
		components: { kind: string }[];
		connections: { to: string }[];
	};
	const bad = structuredClone(good);
	bad.components[4]!.kind = 'cx';
	bad.connections[3]!.to = 'M0.input';
	const server = createSchemdMcpServer();
	const call = (name: string, args: Record<string, unknown>) =>
		print(server.callTool(name, args).structuredContent);
	return {
		drawing: shown.drawing,
		bad: print(bad),
		good: print(good),
		refusal: call('schemd_from_json', { document: bad }),
		schema: call('schemd_schema', { kind: 'cnot' }),
		words: (await specimenView(shown.circuit, 'words')).text
	};
}

export const load: PageServerLoad = async () => {
	const [registry, paper, ladder, board, deck, netlist, filter, agent] = await Promise.all([
		getRegistry(),
		specimen(circuit('bridge')!),
		specimen(circuit('ladder')!),
		specimen(circuit('board')!),
		specimenView(circuit('ladder')!, 'spice'),
		specimenView(circuit('board')!, 'kicad'),
		specimen(circuit('sallen-key')!),
		conversation()
	]);
	const arrived = ({ prepared, drawing }: typeof paper) => [
		...arrivalLines(prepared.from, prepared.text, prepared.source, drawing.nets, prepared.spans)
	];
	const { source, fence } = filter.prepared;
	const typescript = compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'play' }).svg;
	return {
		latest: registry.latest,
		paper: { ...paper, lines: arrived(paper) },
		ladder: { ...ladder, lines: arrived(ladder), nodes: deck.nodes, measured: measure(deck.text) },
		board: {
			...board,
			netlist: netlist.text,
			check: netlist.check,
			lines: [...linesOf(netlist.text, board.drawing.nets)]
		},
		agent,
		files: {
			source,
			fence,
			typescript,
			same: recordedRust('sallen-key', source, fence).svg === typescript
		}
	};
};
