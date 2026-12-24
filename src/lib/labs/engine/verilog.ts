/** Write a logic circuit as structural Verilog, one part to a line. */
import { quantity } from '../bench.ts';
import { gateFor } from './gates.ts';
import { netTracks, pinNets, variantOf, type Circuit, type OtherForm } from './run.ts';

const RESERVED = new Set([
	'and',
	'or',
	'not',
	'xor',
	'nand',
	'nor',
	'xnor',
	'buf',
	'reg',
	'wire',
	'module',
	'output',
	'input',
	'initial',
	'end',
	'begin'
]);

export function writeVerilog(circuit: Circuit, delay: number): OtherForm {
	const netOf = pinNets(circuit.netlist);
	const pins = new Map(circuit.netlist.nodes.map((item) => [item.id, item.ports]));
	const names = new Map<string, string>();
	const used = new Set<string>(RESERVED);
	for (const track of netTracks(circuit)) {
		const base = track.name.replace(/\W/g, '_').replace(/^(\d)/, 'n$1');
		let name = base;
		for (let n = 2; used.has(name); n += 1) name = base + '_' + n;
		used.add(name);
		names.set(track.id, name);
	}
	const lines: string[] = [];
	const touched: Record<string, number[]> = Object.fromEntries(
		[...names.keys()].map((id) => [id, []])
	);
	const write = (text: string, nets: readonly (string | undefined)[] = []) => {
		for (const net of new Set(nets)) if (net) touched[net]!.push(lines.length);
		lines.push(text);
	};
	const ns = Number((delay * 1e9).toPrecision(4));
	write('`timescale 1ns/1ps');
	write('module lab;');
	const stored = new Set<string>();
	const high = new Set(circuit.bench.settings.get('high')?.text.split(/\s+/));
	const bodies: { text: string; nets: (string | undefined)[] }[] = [];
	for (const part of circuit.document.components) {
		const kind = part.kind as string;
		const variant = variantOf(part);
		const label = part.label ?? '';
		const net = (pin: string) => netOf(part.id, pin);
		const say = (pin: string, open = "1'b0") => names.get(net(pin) ?? '') ?? open;
		if (kind === 'logic' && net('out')) {
			stored.add(net('out')!);
			bodies.push({
				text: `  initial begin ${say('out')} = 0; #${ns} ${say('out')} = ${variant === 'high' ? 1 : variant === 'low' ? 0 : "1'bx"}; end`,
				nets: [net('out')]
			});
		} else if (kind === 'clock' && net('out')) {
			stored.add(net('out')!);
			const start = quantity(label, 's', 'at');
			const wide = quantity(label, 's', 'for');
			const half = Number((0.5e9 / (quantity(label, 'Hz') ?? 1e6)).toPrecision(6));
			bodies.push({
				text:
					start !== undefined && wide
						? `  initial begin ${say('out')} = 0; #${start * 1e9} ${say('out')} = 1; #${wide * 1e9} ${say('out')} = 0; end`
						: `  initial begin ${say('out')} = 0; forever #${half} ${say('out')} = ~${say('out')}; end`,
				nets: [net('out')]
			});
		} else if (kind === 'flipflop') {
			const q = names.get(net('q') ?? '') ?? part.id + '_q';
			if (net('q')) stored.add(net('q')!);
			else bodies.push({ text: `  reg ${q};`, nets: [] });
			const set = net('preset') ? `if (${say('preset')}) ${q} <= #${ns} 1; else ` : '';
			const clear = net('clear') ? `if (${say('clear')}) ${q} <= #${ns} 0; else ` : '';
			const wake = [
				'posedge ' + say('clock'),
				...(net('preset') ? ['posedge ' + say('preset')] : []),
				...(net('clear') ? ['posedge ' + say('clear')] : [])
			].join(' or ');
			const next =
				variant === 't'
					? `${q} ^ ${say('t', "1'b1")}`
					: variant === 'jk'
						? `(${say('j')} & ~${q}) | (~${say('k')} & ${q})`
						: say('d');
			const text =
				variant === 'sr-latch'
					? `  always @* if (${say('r')}) ${q} = #${ns} 0; else if (${say('s')}) ${q} = #${ns} 1;`
					: `  always @(${wake}) ${set}${clear}${q} <= #${ns} ${next};`;
			bodies.push({
				text: `${text} // ${part.id}`,
				nets: ['s', 'r', 'd', 't', 'j', 'k', 'clock', 'preset', 'clear', 'q'].map(net)
			});
			bodies.push({ text: `  initial ${q} = ${high.has(part.id) ? 1 : 0};`, nets: [net('q')] });
			if (net('nq'))
				bodies.push({ text: `  assign ${say('nq')} = ~${q};`, nets: [net('nq'), net('q')] });
		} else {
			const gate = gateFor(part, pins.get(part.id) ?? []);
			if (!gate) continue;
			const nets = [...gate.outputs, ...gate.inputs].map(net);
			if (kind === 'mux')
				bodies.push({
					text: `  assign #${ns} ${say('out1')} = ${say('select')} ? ${say('in2')} : ${say('in1')}; // ${part.id}`,
					nets
				});
			else if (kind === 'adder')
				bodies.push({
					text: `  assign #${ns} {${say('out2', part.id + '_c')}, ${say('out1', part.id + '_s')}} = ${gate.inputs.map((pin) => say(pin)).join(' + ')}; // ${part.id}`,
					nets
				});
			else
				bodies.push({
					text: `  ${kind === 'buffer' ? 'buf' : kind} #${ns} ${part.id}(${say('out1', part.id + '_y')}, ${gate.inputs.map((pin) => say(pin)).join(', ')});`,
					nets
				});
		}
	}
	const declare = (word: string, ids: readonly string[]) => {
		for (let i = 0; i < ids.length; i += 6) {
			const row = ids.slice(i, i + 6);
			write(`  ${word} ${row.map((id) => names.get(id)).join(', ')};`, row);
		}
	};
	declare('reg', [...stored]);
	declare(
		'wire',
		[...names.keys()].filter((id) => !stored.has(id))
	);
	for (const { text, nets } of bodies) write(text, nets);
	write('endmodule');
	return { name: 'Verilog', language: 'verilog', text: lines.join('\n'), lines: touched };
}
