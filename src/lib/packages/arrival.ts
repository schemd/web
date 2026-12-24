/** Where a circuit's nets appear in the text it arrived in, before any conversion. */
import { linesByNet, type TracedNet } from '../continuity/nets.ts';
import type { Notation } from '../circuits.ts';

/** A range of the original text and the schemd line made from it. Both are one-based. */
export interface ArrivalSpan {
	readonly line: number;
	readonly endLine?: number;
	readonly schemdLine: number;
}

const DECLARATION = /^\s*[\w-]+:([\w-]+)/;

export function arrivalLines(
	from: Notation,
	text: string,
	source: string,
	nets: readonly TracedNet[],
	spans: readonly ArrivalSpan[] = []
): Map<string, number[]> {
	if (from === 'spice') {
		const ground = nets.find((net) => net.colour === 0);
		return linesByNet(
			text,
			nets,
			new Map([
				...nets.map((net) => [net.name, net.key] as const),
				...(ground ? [['0', ground.key] as const] : [])
			])
		);
	}
	const partNets = (id: string) =>
		nets.filter((net) => net.pins.some((pin) => pin.startsWith(id + '.')));
	if (from === 'kicad') {
		const found = new Map<string, number[]>(nets.map((net) => [net.key, []]));
		text.split('\n').forEach((line, index) => {
			const part = /"Reference" "([^"]+)"/.exec(line)?.[1];
			const label = /\(label "([^"]+)"/.exec(line)?.[1];
			for (const net of part ? partNets(part) : nets.filter((item) => item.name === label))
				found.get(net.key)!.push(index);
		});
		return found;
	}
	if (from !== 'tex') return linesByNet(text, nets);
	const lines = source.split('\n');
	const found = new Map<string, Set<number>>(nets.map((net) => [net.key, new Set<number>()]));
	for (const span of spans) {
		/* A part in the TeX sits between two nets, and both are on that line. */
		const id = DECLARATION.exec(lines[span.schemdLine - 1] ?? '')?.[1];
		const touched = id ? partNets(id) : nets.filter((net) => net.lines.includes(span.schemdLine));
		for (const net of touched)
			for (let line = span.line; line <= (span.endLine ?? span.line); line += 1)
				found.get(net.key)!.add(line - 1);
	}
	return new Map([...found].map(([key, set]) => [key, [...set].sort((a, b) => a - b)]));
}
