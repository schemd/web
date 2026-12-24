/**
 * Compare the pins an output carries with the nets of the drawing it came from.
 *
 * Formats leave things out: a SPICE netlist has no ports, a KiCad one has no junction dots. So a
 * check counts the pins it saw and names the rest, and never speaks for a pin it could not see.
 */
import type { TracedNet } from './nets.ts';

export interface PinCheck {
	readonly compared: number;
	readonly total: number;
	/** Pins of the drawing that the output does not mention. */
	readonly missing: readonly string[];
	/** True when every pin seen is joined to the same others as in the drawing. */
	readonly same: boolean;
}

export function checkPins(
	nets: readonly Pick<TracedNet, 'key' | 'pins'>[],
	groups: Iterable<readonly string[]>
): PinCheck {
	const owner = new Map(nets.flatMap((net) => net.pins.map((pin) => [pin, net.key] as const)));
	const seen = new Set<string>();
	const used = new Set<string>();
	let same = true;
	for (const group of groups) {
		const keys = new Set(group.map((pin) => owner.get(pin)));
		const [key] = keys;
		if (keys.size !== 1 || key === undefined || used.has(key)) same = false;
		if (key !== undefined) used.add(key);
		for (const pin of group) if (owner.has(pin)) seen.add(pin);
	}
	const missing = [...owner.keys()].filter((pin) => !seen.has(pin));
	return { compared: seen.size, total: owner.size, missing, same };
}

/** Pins per SPICE node, from the converter's `node PART.pin` rows. */
export function spiceGroups(rows: string): Map<string, string[]> {
	const groups = new Map<string, string[]>();
	for (const row of rows.split('\n')) {
		const cut = row.indexOf(' ');
		if (cut < 1) continue;
		const node = row.slice(0, cut);
		groups.set(node, [...(groups.get(node) ?? []), row.slice(cut + 1)]);
	}
	return groups;
}

const KICAD_NODE = /\(node \(ref "([^"]+)"\) \(pin "([^"]+)"/;

/** Pins per net of a KiCad netlist. */
export function kicadGroups(text: string): string[][] {
	const groups: string[][] = [];
	for (const line of text.split('\n')) {
		if (/\(net \(code/.test(line)) groups.push([]);
		const node = KICAD_NODE.exec(line);
		if (node) groups.at(-1)?.push(node[1] + '.' + node[2]);
	}
	return groups;
}

/** SPICE node name to net key, so a deck's device lines can be followed. */
export function spiceNodes(
	nets: readonly Pick<TracedNet, 'key' | 'pins'>[],
	groups: ReadonlyMap<string, readonly string[]>
): Map<string, string> {
	const owner = new Map(nets.flatMap((net) => net.pins.map((pin) => [pin, net.key] as const)));
	return new Map(
		[...groups].flatMap(([node, pins]) => {
			const key = pins.map((pin) => owner.get(pin)).find(Boolean);
			return key ? [[node, key] as const] : [];
		})
	);
}
