/**
 * Compare the pins an output carries with the nets of the drawing it came from.
 *
 * Formats leave things out: a SPICE netlist has no ports, a KiCad one has no junction dots. So a
 * check counts the pins it saw and names the rest, and never speaks for a pin it could not see.
 */
import type { SchematicComponent } from '@schemd/core';
import type { TracedNet } from './nets.ts';
import { mergedDevices, spiceCards, spiceName, spiceNode } from './spice-cards.ts';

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

/** Pins per SPICE node, from the converter's `node PART.pin` rows. For following a net, not checking it. */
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

/**
 * The name schemd-spice gives a part. SPICE needs the first letter to say what the device is, and it
 * ignores case, so `r1` beside `R1` becomes `r1_2`.
 */
function spiceRef(letter: string, id: string, used: Set<string>): string {
	const clean =
		id
			.replace(/[+ /:]/g, (character) => (character === '+' ? 'P' : '_'))
			.replace(/[^\w.$-]/g, '') || 'X';
	const base = clean[0]!.toUpperCase() === letter ? clean : letter + '_' + clean;
	let ref = base;
	for (let n = 2; used.has(spiceName(ref)); n += 1) ref = base + '_' + n;
	used.add(spiceName(ref));
	return ref;
}

/** Device letter, the pins in the order the card lists them, and another name when it needs one. */
type Device = readonly [letter: string, pins: readonly string[], id?: string];
const ENDS = ['in', 'out'];
const POLES = ['positive', 'negative'];
const CONTROL = ['control-positive', 'control-negative'];

/** The cards a part becomes. None for a part that SPICE has no device for. */
function devices(part: SchematicComponent): readonly Device[] {
	switch (part.kind) {
		case 'resistor':
		case 'protection':
		case 'load':
			return [['R', ENDS]];
		case 'capacitor':
			return [['C', ENDS]];
		case 'inductor':
			return [['L', ENDS]];
		case 'meter':
			return [[part.variant === 'ammeter' ? 'V' : 'R', ENDS]];
		case 'switch':
			return part.variant === 'spdt' || part.variant === 'relay' ? [] : [['R', ENDS]];
		case 'transformer': {
			const second = ['secondary-in', 'secondary-out'];
			return [
				['L', ['primary-in', 'primary-out'], 'L_' + part.id + '_P'],
				['L', part.dots === 'opposite' ? second.reverse() : second, 'L_' + part.id + '_S'],
				['K', []]
			];
		}
		case 'diode':
			return part.diodeType === 'scr' || part.diodeType === 'triac'
				? []
				: [['D', ['anode', 'cathode']]];
		case 'transistor': {
			const type = part.transistorType;
			if (type === 'npn' || type === 'pnp') return [['Q', ['collector', 'base', 'emitter']]];
			if (type === 'nmos' || type === 'pmos') return [['M', ['drain', 'gate', 'source', 'source']]];
			return type === 'njfet' || type === 'pjfet' ? [['J', ['drain', 'gate', 'source']]] : [];
		}
		case 'amplifier':
			return [['X', ['positive', 'negative', 'out']]];
		case 'source': {
			const type = part.variant ?? 'voltage-dc';
			if (type === 'vcvs' || type === 'vccs')
				return [[type === 'vcvs' ? 'E' : 'G', [...POLES, ...CONTROL]]];
			if (type === 'ccvs' || type === 'cccs')
				return [
					['V', CONTROL, 'VSENSE_' + part.id],
					[type === 'ccvs' ? 'H' : 'F', POLES]
				];
			return [[type.startsWith('current') ? 'I' : 'V', POLES]];
		}
		default:
			return [];
	}
}

/**
 * Check the device cards of a deck against the drawing.
 *
 * Only a pin that a card connects is counted. The converter also reports which pins each node stands
 * for, but that list says what it meant to write, so it is not evidence of what it wrote.
 */
export function checkSpice(
	deck: string,
	parts: readonly SchematicComponent[],
	nets: readonly Pick<TracedNet, 'key' | 'pins'>[]
): PinCheck {
	const cards = new Map(spiceCards(deck).flatMap((card) => (card ? [[card.ref, card]] : [])));
	const joins = new Map<string, Set<string>>();
	const used = new Set<string>();
	/* Two cards that SPICE reads under one name are not two devices. */
	let same = !mergedDevices(deck);
	for (const part of parts) {
		/* A supply rail is written as a source only when it has a voltage and nothing else drives it. */
		const rail = part.kind === 'power';
		for (const [letter, pins, id] of rail ? [['V', ['in']] as Device] : devices(part)) {
			const ref = spiceRef(letter, id ?? part.id, used);
			const card = cards.get(ref);
			if (!card) {
				if (rail) used.delete(spiceName(ref));
				else same = false;
				continue;
			}
			cards.delete(ref);
			if (rail && spiceNode(card.nodes[1] ?? '') !== '0') same = false;
			pins.forEach((port, index) => {
				const [pin, name] = [part.id + '.' + port, card.nodes[index]];
				if (name === undefined) return void (same = false);
				const node = spiceNode(name);
				joins.set(node, (joins.get(node) ?? new Set()).add(pin));
			});
		}
	}
	/* A card no part explains could connect anything. */
	if (cards.size) same = false;

	/* A pin with no wire gets a node of its own, and there is no net to compare it with. */
	const wired = new Set(nets.flatMap((net) => net.pins));
	const groups = [...joins].filter(([, pins]) => pins.size > 1 || wired.has([...pins][0]!));

	/* SPICE has one ground, node 0, so every net with a ground symbol is the same net there. */
	const symbols = new Set(
		parts.flatMap((part) => (part.kind === 'ground' ? [part.id + '.in'] : []))
	);
	const grounded = nets.filter((net) => net.pins.some((pin) => symbols.has(pin)));
	const ground = new Set(grounded.flatMap((net) => net.pins));
	/* With no symbol at all, a net named GND is the one SPICE takes as its ground. */
	if (ground.size)
		for (const [node, pins] of groups)
			for (const pin of pins) if (ground.has(pin) !== (node === '0')) same = false;
	const joined = [
		...nets.filter((net) => !grounded.includes(net)),
		...(ground.size ? [{ key: '0', pins: [...ground] }] : [])
	];
	const check = checkPins(
		joined,
		groups.map(([, pins]) => [...pins])
	);
	return { ...check, same: same && check.same };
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
