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

/**
 * One name for every spelling of a node. SPICE ignores the case of ASCII letters and reads `gnd` as
 * node 0, and so does the importer in schemd-spice, so `MID` and `mid` are the same node.
 */
export function spiceNode(name: string): string {
	const node = name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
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

/**
 * Two nodes of a deck that SPICE would join although the drawing keeps them apart.
 *
 * `rows` are the converter's `node PART.pin` lines, which name the node of every net. Node 0 may also
 * come from a supply rail alone. Then a net named GND is that ground, and nothing is joined to it.
 */
export function mergedNodes(deck: string, rows: string): [string, string] | undefined {
	const names = new Set(rows.split('\n').flatMap((row) => row.split(' ', 1)[0] || []));
	for (const card of spiceCards(deck))
		for (const node of card?.nodes ?? []) if (node !== '0') names.add(node);
	const spelled = new Map<string, string>();
	for (const name of names) {
		const other = spelled.get(spiceNode(name));
		if (other !== undefined) return [other, name];
		spelled.set(spiceNode(name), name);
	}
	return undefined;
}
