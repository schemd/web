/** Write a logic circuit as structural Verilog, one part to a line. */
import { quantity } from '../bench.ts';
import { gateFor, unusedPins } from './gates.ts';
import { namer, netTracks, pinNets, variantOf, type Circuit, type OtherForm } from './run.ts';

const RESERVED =
	'always and assign automatic begin buf bufif0 bufif1 case casex casez cell cmos config deassign default defparam design disable edge else end endcase endconfig endfunction endgenerate endmodule endprimitive endspecify endtable endtask event for force forever fork function generate genvar highz0 highz1 if ifnone incdir include initial inout input instance integer join large liblist library localparam macromodule medium module nand negedge nmos nor noshowcancelled not notif0 notif1 or output parameter pmos posedge primitive pull0 pull1 pulldown pullup pulsestyle_ondetect pulsestyle_onevent rcmos real realtime reg release repeat rnmos rpmos rtran rtranif0 rtranif1 scalared showcancelled signed small specify specparam strong0 strong1 supply0 supply1 table task time tran tranif0 tranif1 tri tri0 tri1 triand trior trireg unsigned use vectored wait wand weak0 weak1 while wire wor xnor xor lab'.split(
		' '
	);

export function writeVerilog(circuit: Circuit, delay: number): OtherForm {
	const netOf = pinNets(circuit.netlist);
	const pins = new Map(circuit.netlist.nodes.map((item) => [item.id, item.ports]));
	const free = namer(RESERVED, 'n_');
	const names = new Map(netTracks(circuit).map((track) => [track.id, free(track.name)]));
	/** Outputs that no wire takes away still need a name of their own. */
	const spare: string[] = [];
	const loose = (wanted: string) => {
		const name = free(wanted);
		spare.push(name);
		return name;
	};
	const gaps: string[] = [];
	const lines: string[] = [];
	const touched: Record<string, number[]> = Object.fromEntries(
		[...names.keys()].map((id) => [id, []])
	);
	const write = (text: string, nets: readonly (string | undefined)[] = []) => {
		for (const net of new Set(nets)) if (net) touched[net]!.push(lines.length);
		lines.push(text);
	};
	const ticks = (seconds: number) => Number((seconds * 1e9).toPrecision(6));
	const ns = ticks(delay);
	write('`timescale 1ns/1ps');
	write('module lab;');
	const stored = new Set<string>();
	const high = new Set(circuit.bench.settings.get('high')?.text.split(/\s+/));
	const bodies: { text: string; nets: (string | undefined)[] }[] = [];
	for (const part of circuit.document.components) {
		if (circuit.bad?.has(part.id)) {
			gaps.push(part.id);
			continue;
		}
		const kind = part.kind as string;
		const variant = variantOf(part);
		const label = part.label ?? '';
		const net = (pin: string) => netOf(part.id, pin);
		const say = (pin: string) => names.get(net(pin) ?? '') ?? "1'b0";
		const out = (pin: string) => names.get(net(pin) ?? '') ?? loose(part.id + '_' + pin);
		if (kind === 'logic' && net('out')) {
			stored.add(net('out')!);
			bodies.push({
				text: `  initial begin ${say('out')} = 0; #${ns} ${say('out')} = ${variant === 'high' ? 1 : variant === 'low' ? 0 : "1'bx"}; end`,
				nets: [net('out')]
			});
		} else if (kind === 'clock' && net('out')) {
			const start = quantity(label, 's', 'at');
			const wide = quantity(label, 's', 'for');
			const hertz = quantity(label, 'Hz') ?? 0;
			if (!(start !== undefined && wide) && !(hertz > 0)) {
				gaps.push(part.id);
				continue;
			}
			stored.add(net('out')!);
			const half = Number((0.5e9 / hertz).toPrecision(6));
			bodies.push({
				text:
					start !== undefined && wide
						? `  initial begin ${say('out')} = 0; #${ticks(start)} ${say('out')} = 1; #${ticks(wide)} ${say('out')} = 0; end`
						: `  initial begin ${say('out')} = 0; forever #${half} ${say('out')} = ~${say('out')}; end`,
				nets: [net('out')]
			});
			continue;
		}
		if (
			['logic', 'clock', 'port', 'junction', 'testpoint', 'ground', 'power', 'connector'].includes(
				kind
			)
		)
			continue;
		const ports = pins.get(part.id) ?? [];
		const gate = gateFor(part, ports);
		if (!gate || unusedPins(gate, ports, (pin) => net(pin) !== undefined).length) {
			gaps.push(part.id);
			continue;
		}
		const nets = [...gate.outputs, ...gate.inputs].map(net);
		const { op } = gate;
		if (gate.keeps) {
			const q = names.get(net('q') ?? '') ?? free(part.id + '_q');
			if (net('q')) stored.add(net('q')!);
			else bodies.push({ text: `  reg ${q};`, nets: [] });
			const set = net('preset') ? `if (${say('preset')}) ${q} <= #${ns} 1; else ` : '';
			const clear = net('clear') ? `if (${say('clear')}) ${q} <= #${ns} 0; else ` : '';
			const wake = ['clock', 'preset', 'clear']
				.filter((pin) => net(pin))
				.map((pin) => 'posedge ' + say(pin));
			const next =
				op === 't'
					? `${q} ^ ${say('t')}`
					: op === 'jk'
						? `(${say('j')} & ~${q}) | (~${say('k')} & ${q})`
						: say('d');
			/* A latch listens for as long as its input is high. A flip-flop listens at the edge only. */
			const text =
				op === 'sr-latch'
					? `  always @* if (${say('r')}) ${q} <= #${ns} 0; else if (${say('s')}) ${q} <= #${ns} 1;`
					: op === 'd-latch'
						? `  always @* ${set}${clear}if (${say('clock')}) ${q} <= #${ns} ${next};`
						: wake.length
							? `  always @(${wake.join(' or ')}) ${set}${clear}${net('clock') ? '' : 'if (0) '}${q} <= #${ns} ${next};`
							: `  // ${q} has no clock, so it keeps its first value`;
			bodies.push({ text: `${text} // ${part.id}`, nets });
			/* A clear that waited behind preset acts when preset ends. The data must not load then. */
			if (!op.endsWith('latch') && net('preset') && net('clear'))
				bodies.push({
					text: `  always @(negedge ${say('preset')}) if (${say('clear')}) ${q} <= #${ns} 0;`,
					nets
				});
			bodies.push({ text: `  initial ${q} = ${high.has(part.id) ? 1 : 0};`, nets: [net('q')] });
			if (net('nq'))
				bodies.push({ text: `  assign ${say('nq')} = ~${q};`, nets: [net('nq'), net('q')] });
		} else if (op === 'mux')
			bodies.push({
				text: `  assign #${ns} ${out('out1')} = ${say('select')} ? ${say('in2')} : ${say('in1')}; // ${part.id}`,
				nets
			});
		else if (op === 'adder')
			bodies.push({
				text: `  assign #${ns} {${out('out2')}, ${out('out1')}} = ${gate.inputs.map(say).join(' + ')}; // ${part.id}`,
				nets
			});
		else
			bodies.push({
				text: `  ${op === 'buffer' ? 'buf' : op} #${ns} ${free(part.id)}(${out('out1')}, ${gate.inputs.map(say).join(', ')});`,
				nets
			});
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
	if (spare.length) write(`  wire ${spare.join(', ')};`);
	for (const { text, nets } of bodies) write(text, nets);
	for (const part of gaps) write(`  // ${part} is missing: it has no equivalent here`);
	write('endmodule');
	return { name: 'Verilog', language: 'verilog', text: lines.join('\n'), lines: touched, gaps };
}
