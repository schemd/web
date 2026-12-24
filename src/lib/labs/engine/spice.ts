/** Write the circuit the solver was given as a SPICE deck, one part to a line. */
import type { Element, Lowered } from './circuit.ts';
import { netTracks, type Circuit, type OtherForm } from './run.ts';

export const figure = (value: number) => {
	const text = value.toExponential(3).replace(/\.?0+e/, 'e');
	const size = Math.abs(value);
	return size >= 0.01 && size < 1e5
		? String(Number(value.toPrecision(6)))
		: text.replace('e+', 'e');
};

export function writeSpice(
	circuit: Circuit,
	{ elements, nodes, size, logic }: Lowered,
	time: number,
	step: number
): OtherForm {
	const tracks = new Map(netTracks(circuit).map((track) => [track.id, track]));
	const used = new Set(['0', 'gnd']);
	const names: string[] = [];
	for (let i = 0; i < size; i += 1) {
		const base = (tracks.get(nodes[i] ?? '')?.name ?? 'inner' + (i - nodes.length + 1)).replace(
			/\W/g,
			'_'
		);
		let name = base;
		for (let n = 2; used.has(name.toLowerCase()); n += 1) name = base + '_' + n;
		used.add(name.toLowerCase());
		names.push(name);
	}
	const at = (node: number) => (node < 0 ? '0' : names[node]!);
	const lines: string[] = [
		'* ' + ((circuit.bench.sections[0]?.name ?? 'Lab') + ', written from the schemd source')
	];
	const touched: Record<string, number[]> = Object.fromEntries(
		[...tracks.keys()].map((id) => [id, []])
	);
	const ground = [...tracks.values()].find((track) => track.ground)?.id;
	const models = new Set<string>();
	const write = (text: string, ...ends: number[]) => {
		for (const node of new Set(ends)) {
			const id = node < 0 ? ground : nodes[node];
			if (id) touched[id]?.push(lines.length);
		}
		lines.push(text);
	};
	const refs = new Set<string>();
	const card = (letter: string, item: Element) => {
		const id = item.part.replace(/\W/g, '_');
		const base = id[0]!.toUpperCase() === letter ? id : letter + '_' + id;
		let ref = base;
		for (let n = 2; refs.has(ref.toLowerCase()); n += 1) ref = base + '_' + n;
		refs.add(ref.toLowerCase());
		return ref;
	};
	const rail = (side: { readonly node: number } | { readonly volts: number }) =>
		'volts' in side ? figure(side.volts) : `V(${at(side.node)})`;
	for (const item of elements) {
		if (item.type === 'R')
			write(`${card('R', item)} ${at(item.a)} ${at(item.b)} ${figure(item.ohms)}`, item.a, item.b);
		else if (item.type === 'C' || item.type === 'L')
			write(
				`${card(item.type, item)} ${at(item.a)} ${at(item.b)} ${figure(item.value)} IC=${figure(item.start)}`,
				item.a,
				item.b
			);
		else if (item.type === 'V' || item.type === 'I')
			write(`${card(item.type, item)} ${at(item.a)} ${at(item.b)} ${item.card}`, item.a, item.b);
		else if (item.type === 'D') {
			const name = 'D' + String(item.drop).replace('.', 'V');
			models.add(
				`.model ${name} D(IS=${figure(1e-3 / (Math.exp(item.drop / 0.05) - 1))} N=${figure(0.05 / 0.02585)} RS=${figure(item.ohms)})`
			);
			write(`${card('D', item)} ${at(item.a)} ${at(item.b)} ${name}`, item.a, item.b);
		} else if (item.type === 'M') {
			const name = 'SW' + figure(item.ohms).replace(/\W/g, '_');
			models.add(
				`.model ${name} SW(VT=${item.threshold} VH=0.02 RON=${figure(item.ohms)} ROFF=1e9)`
			);
			const [high, low] = item.sign > 0 ? [item.gate, item.b] : [item.b, item.gate];
			write(
				`${card('S', item)} ${at(item.a)} ${at(item.b)} ${at(high)} ${at(low)} ${name}`,
				item.a,
				item.b,
				item.gate
			);
		} else if (item.type === 'Q') {
			const drive = elements[item.junction] as Extract<Element, { type: 'D' }>;
			models.add('.model SWQ SW(VT=0.6 VH=0.02 RON=5 ROFF=1e9)');
			write(
				`${card('S', item)} ${at(item.a)} ${at(item.b)} ${at(drive.a)} ${at(drive.b)} SWQ`,
				item.a,
				item.b
			);
		} else if (item.type === 'S')
			write(
				`${card('R', item)} ${at(item.a)} ${at(item.b)} R='${item.closed(0) ? 'time<' : 'time>='}${figure(change(item.closed, time))} ? 0.01 : 1e9'`,
				item.a,
				item.b
			);
		else if (item.type === 'E')
			write(
				`${card('E', item)} ${at(item.a)} ${at(item.b)} ${at(item.plus)} ${at(item.minus)} ${item.gain}`,
				item.a,
				item.b,
				item.plus,
				item.minus
			);
		else if (item.type === 'A' || item.type === 'K') {
			const drive = `V(${at(item.plus)},${at(item.minus)})`;
			const gain = item.type === 'A' ? '1e5' : '1e6';
			write(
				`${card('B', item)} ${at(item.out)} 0 V=min(${rail(item.high)}, max(${rail(item.low)}, ${gain}*${drive}))`,
				item.out,
				item.plus,
				item.minus
			);
		} else if (item.type === 'G') {
			const read = item.pins.map((pin) => `(V(${at(pin)})>${figure(logic / 2)})`);
			const text = GATES[item.gate.law];
			if (!text) {
				write(`* ${item.part} keeps a bit, which a plain SPICE card cannot do`, ...item.pins);
				continue;
			}
			write(
				`${card('B', item)} ${at(item.outs[0]!)} 0 V=${text(read)} ? ${figure(logic)} : 0`,
				item.outs[0]!,
				...item.pins
			);
		}
	}
	lines.push(...[...models].sort(), `.tran ${figure(step)} ${figure(time)} UIC`, '.end');
	return { name: 'SPICE', language: 'spice', text: lines.join('\n'), lines: touched };
}

const join = (sign: string) => (pins: readonly string[]) => '(' + pins.join(sign) + ')';
const odd = (pins: readonly string[]) => `((${pins.join('+')})%2==1)`;
const GATES: Record<string, (pins: readonly string[]) => string> = {
	'High only while every input is high': join(' && '),
	'Low only while every input is high': (pins) => '!' + join(' && ')(pins),
	'High while any input is high': join(' || '),
	'Low while any input is high': (pins) => '!' + join(' || ')(pins),
	'High while an odd number of inputs are high': odd,
	'High while an even number of inputs are high': (pins) => '!' + odd(pins),
	'The opposite of its input': ([pin]) => '!' + pin,
	'Repeats its input': ([pin]) => pin!
};

/** When a timed switch moves, found by halving. */
function change(closed: (time: number) => boolean, time: number): number {
	const first = closed(0);
	if (closed(time) === first) return 1e9;
	let [low, high] = [0, time];
	for (let i = 0; i < 50; i += 1) {
		const middle = (low + high) / 2;
		if (closed(middle) === first) low = middle;
		else high = middle;
	}
	return high;
}
