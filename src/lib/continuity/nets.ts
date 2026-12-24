/**
 * One identity per net, kept while the source around it changes.
 *
 * The compiler numbers unnamed nets in source order, so `$2` can mean a
 * different net after a line moves. A reader who follows a net means its
 * terminals, so nets are matched between compiles by the pins they share. The
 * key and colour then stay with those pins through renaming, reordering and
 * layout, and a split, a join or a removal is reported instead of guessed.
 */
import type { SchematicNetlist } from '@schemd/core';
import { spiceCards, spiceNode } from './spice-cards.ts';

export interface TracedNet {
	/** Stable across compiles. Never shown to the reader. */
	readonly key: string;
	/** The compiler's own id in the current netlist. */
	readonly id: string;
	readonly name: string;
	/** 0 is reserved for ground; other nets use 1 to {@link NET_COLOURS}. */
	readonly colour: number;
	/** Nets past the first nine repeat a colour with another stripe. */
	readonly stripe: number;
	readonly pins: readonly string[];
	/** One-based source lines that connect this net. */
	readonly lines: readonly number[];
}

export type RememberedNet = Pick<TracedNet, 'key' | 'name' | 'colour' | 'stripe' | 'pins'>;

export const NET_COLOURS = 9;

const shared = (a: readonly string[], b: ReadonlySet<string>) =>
	a.reduce((count, pin) => count + Number(b.has(pin)), 0);

/** Name an unnamed net after a labelled part it reaches, else after its first pin. */
function describe(net: SchematicNetlist['nets'][number], kinds: ReadonlyMap<string, string>) {
	if (net.name) return net.name;
	const named = net.terminals.find(({ componentId }) =>
		['port', 'ground', 'junction'].includes(kinds.get(componentId) ?? '')
	);
	const first = named ?? net.terminals[0];
	return !first ? net.id : named ? first.componentId : first.componentId + '.' + first.port;
}

export function traceNets(
	netlist: SchematicNetlist,
	previous: readonly RememberedNet[] = []
): TracedNet[] {
	const kinds = new Map(netlist.nodes.map((node) => [node.id, node.kind]));
	const nets = netlist.nets.map((net) => {
		const pins = net.terminals.map((pin) => pin.componentId + '.' + pin.port);
		return {
			id: net.id,
			name: describe(net, kinds),
			named: Boolean(net.name),
			ground: net.terminals.some((pin) => kinds.get(pin.componentId) === 'ground'),
			pins,
			lines: [...net.lines]
		};
	});
	const matches = previous
		.flatMap((old, from) => {
			const had = new Set(old.pins);
			return nets.map((net, to) => ({ from, to, score: shared(net.pins, had) }));
		})
		.filter((match) => match.score > 0)
		.sort((a, b) => b.score - a.score || a.from - b.from || a.to - b.to);
	const kept = new Map<number, RememberedNet>();
	const used = new Set<number>();
	for (const { from, to } of matches) {
		if (used.has(from) || kept.has(to)) continue;
		used.add(from);
		kept.set(to, previous[from]!);
	}
	/* A net whose every part was renamed shares no pin, but may keep its name. */
	nets.forEach((net, to) => {
		if (kept.has(to) || !net.named) return;
		const from = previous.findIndex((old, index) => !used.has(index) && old.name === net.name);
		if (from < 0) return;
		used.add(from);
		kept.set(to, previous[from]!);
	});

	/* Green means ground. A net that gains or loses its ground symbol keeps its key, not its colour. */
	const keepsColour = (old: RememberedNet, ground: boolean) => (old.colour === 0) === ground;
	const slots = new Set(
		[...kept]
			.filter(([to, old]) => keepsColour(old, nets[to]!.ground))
			.map(([, old]) => old.colour + ':' + old.stripe)
	);
	const keys = new Set([...kept.values()].map((net) => net.key));
	const free = (first: number, last: number) => {
		for (let stripe = 0; ; stripe += 1)
			for (let colour = first; colour <= last; colour += 1) {
				const slot = colour + ':' + stripe;
				if (slots.has(slot)) continue;
				slots.add(slot);
				return { colour, stripe };
			}
	};
	const unique = (pins: readonly string[], id: string) => {
		const base = [...pins].sort()[0] ?? id;
		let key = base;
		for (let n = 2; keys.has(key); n += 1) key = base + '~' + n;
		keys.add(key);
		return key;
	};
	return nets.map((net, index) => {
		const old = kept.get(index);
		return {
			key: old?.key ?? unique(net.pins, net.id),
			id: net.id,
			name: net.name,
			...(old && keepsColour(old, net.ground)
				? { colour: old.colour, stripe: old.stripe }
				: net.ground
					? free(0, 0)
					: free(1, NET_COLOURS)),
			pins: net.pins,
			lines: net.lines
		};
	});
}

export type FollowOutcome =
	| { readonly state: 'kept'; readonly net: TracedNet }
	| {
			readonly state: 'split' | 'joined' | 'gone';
			readonly name: string;
			readonly choices: readonly TracedNet[];
	  };

/** What became of a followed net. Anything but `kept` needs the reader to choose. */
export function followNet(
	key: string,
	before: readonly RememberedNet[],
	after: readonly TracedNet[]
): FollowOutcome | undefined {
	const old = before.find((net) => net.key === key);
	if (!old) return undefined;
	const had = new Set(old.pins);
	const holders = after.filter((net) => shared(net.pins, had) > 0);
	if (!holders.length) {
		const renamed = after.find((net) => net.key === key);
		return renamed
			? { state: 'kept', net: renamed }
			: { state: 'gone', name: old.name, choices: [] };
	}
	if (holders.length > 1) return { state: 'split', name: old.name, choices: holders };
	const [net] = holders;
	const now = new Set(net!.pins);
	const absorbed = before.some(
		(other) =>
			other.key !== key &&
			shared(other.pins, now) > 0 &&
			!after.some((candidate) => candidate !== net && candidate.key === other.key)
	);
	return absorbed
		? { state: 'joined', name: old.name, choices: [net!] }
		: { state: 'kept', net: net! };
}

/** The net a reader most likely wants first: an output, else the first one. */
export function firstNet(nets: readonly TracedNet[]): TracedNet | undefined {
	return nets.find((net) => /out/i.test(net.name)) ?? nets.find((net) => net.colour) ?? nets[0];
}

const TOKEN = /[A-Za-z_][\w-]*\.[A-Za-z_]\w*/g;
/** A KiCad netlist writes the same terminal as `(ref "R1") (pin "out")`. */
const KICAD_PIN = /\(node \(ref "([^"]+)"\) \(pin "([^"]+)"/;
const KICAD_NET = /\(net \(code/;

/**
 * Zero-based lines of `text` that mention each net, found by its pins.
 *
 * JSON, schemd, a fence and the SVG all write a terminal as `R1.out`, so one
 * scan serves them. A KiCad netlist names the part and pin apart, under a line
 * that opens the net. `nodes` adds the names a SPICE deck gives the nets.
 */
export function linesByNet(
	text: string,
	nets: readonly TracedNet[],
	nodes: ReadonlyMap<string, string> = new Map()
): Map<string, number[]> {
	const owner = new Map(nets.flatMap((net) => net.pins.map((pin) => [pin, net.key] as const)));
	const found = new Map<string, number[]>(nets.map((net) => [net.key, []]));
	const cards = nodes.size ? spiceCards(text) : [];
	const named = new Map([...nodes].map(([node, key]) => [spiceNode(node), key]));
	let opened: number | undefined;
	text.split('\n').forEach((line, index) => {
		const hits = new Set<string>();
		if (KICAD_NET.test(line)) opened = index;
		const pin = KICAD_PIN.exec(line);
		const joined = pin && owner.get(pin[1] + '.' + pin[2]);
		if (joined) {
			hits.add(joined);
			if (opened !== undefined) found.get(joined)!.push(opened);
			opened = undefined;
		}
		for (const [token] of line.matchAll(TOKEN)) {
			const key = owner.get(token);
			if (key) hits.add(key);
		}
		for (const node of cards[index]?.nodes ?? []) {
			/* The names may be those of an earlier drawing. */
			const key = named.get(spiceNode(node));
			if (key && found.has(key)) hits.add(key);
		}
		for (const key of hits) found.get(key)!.push(index);
	});
	return found;
}

/** Colour and stripe as the CSS custom properties every trace mark reads. */
export const netStyle = (net: Pick<TracedNet, 'colour' | 'stripe'>) =>
	`--net: var(--net-${net.colour}); --net-dash: var(--net-dash-${net.stripe % 4})`;

/** Colour each net's lines. Where nets share a line, one being followed or pointed at wins. */
export function netMarks(
	lines: ReadonlyMap<string, readonly number[]>,
	nets: readonly TracedNet[],
	active: readonly string[]
): Map<number, { style: string; on: boolean }> {
	const marks = new Map<number, { style: string; on: boolean }>();
	for (const net of nets) {
		const on = active.includes(net.key);
		for (const line of lines.get(net.key) ?? [])
			if (on || !marks.has(line)) marks.set(line, { style: netStyle(net), on });
	}
	return marks;
}

/** Where a zero-based line starts in a text, for scrolling an editor to it. */
export function lineOffset(text: string, line: number | undefined): number | undefined {
	if (line === undefined) return undefined;
	let at = 0;
	for (let row = 0; row < line; row += 1) at = text.indexOf('\n', at) + 1;
	return at;
}
