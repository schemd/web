/**
 * Read one line of a SPICE deck by position.
 *
 * A node may have any name, `dc` and `ac` included, so a keyword is only a keyword after the nodes.
 */
export interface SpiceCard {
	readonly ref: string;
	/** The letter that says what the device is. */
	readonly type: string;
	readonly nodes: readonly string[];
	/** The value, the model or the source parameters. */
	readonly rest: readonly string[];
}

/** Nodes after the name of each device. The rest have two; an X card ends its list with a name. */
const NODES: Readonly<Record<string, number>> = { Q: 3, J: 3, M: 4, E: 4, G: 4, K: 0 };

/** One name for every spelling of a device. SPICE ignores the case of ASCII letters. */
export const spiceName = (name: string) => name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

/**
 * One name for every spelling of a node. SPICE ignores the case of ASCII letters and reads `gnd` as
 * node 0, and so does the importer in schemd-spice, so `MID` and `mid` are the same node.
 */
export function spiceNode(name: string): string {
	const node = spiceName(name);
	return node === 'gnd' ? '0' : node;
}

/** Undefined for a comment, a directive or an empty line. */
export function spiceCard(line: string): SpiceCard | undefined {
	const [ref, ...words] = line.split(';', 1)[0]!.trim().split(/\s+/);
	if (!ref || !/^[a-z]/i.test(ref)) return undefined;
	const type = ref[0]!.toUpperCase();
	const count = type === 'X' ? words.length - 1 : (NODES[type] ?? 2);
	return { ref, type, nodes: words.slice(0, count), rest: words.slice(count) };
}

/** The device on each line of a deck. Lines inside a `.subckt` have node names of their own. */
export function spiceCards(deck: string): (SpiceCard | undefined)[] {
	let inside = false;
	return deck.split('\n').map((line) => {
		if (/^\s*\.subckt\b/i.test(line)) inside = true;
		if (/^\s*\.ends\b/i.test(line)) inside = false;
		return inside ? undefined : spiceCard(line);
	});
}

/** Two devices of a deck that SPICE would read under one name. `GND` is an ordinary name here. */
export function mergedDevices(deck: string) {
	const spelled = new Map<string, string>();
	for (const card of spiceCards(deck)) {
		if (!card) continue;
		const name = spiceName(card.ref);
		const other = spelled.get(name);
		if (other !== undefined) return [other, card.ref] as const;
		spelled.set(name, card.ref);
	}
	return undefined;
}
