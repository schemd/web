import type { WorkspaceQueryState } from '../state-uri';
import type { SchematicDocument, SchematicColor } from '@schemd/core';
export type Diagram = Pick<WorkspaceQueryState, 'source' | 'title' | 'labels' | 'standard'> & {
	bounds?: 'auto' | { width: number; height: number };
};
export type Project = Record<string, string>;
const literal = (s: string, multiline = false) =>
	'"' +
	Array.from(s, (c) =>
		c === '\n' && multiline
			? c
			: c < ' '
				? '\\u{' + c.codePointAt(0)!.toString(16) + '}'
				: c === '"' || c === '\\'
					? '\\' + c
					: c
	).join('') +
	'"';
const decimal = (n: number) => (Number.isInteger(n) ? n + '.0' : String(n));
const color = (c: SchematicColor) =>
	'Color::parse_dsl(' +
	literal((c.kind === 'css' ? '' : '#') + c.value) +
	').expect("validated color")';
export function rustProject(d: Diagram, version: string, inline = false): Project {
	const dimensions =
		d.bounds && d.bounds !== 'auto'
			? 'Some((' + d.bounds.width + ', ' + d.bounds.height + '))'
			: 'None';
	return {
		'diagram.schemd': d.source,
		'src/main.rs': `use schemd_core::{Compiler, Options, Palette};

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let source = ${inline ? literal(d.source, true) : 'include_str!("../diagram.schemd")'};
    let options = Options {
        title: ${literal(d.title)},
        bounds: ${dimensions},
        standard: "${d.standard ?? 'ieee'}".parse()?,
        labels: "${d.labels ?? 'both'}".parse()?,
        ..Options::default()
    };
    let mut compiler = Compiler::default();
    let doc = compiler.compile_with(source, options)?;
    let svg = doc.to_resvg_svg(Palette::Light)?;
    std::fs::write("diagram.svg", svg)?;
    Ok(())
}
`,
		'Cargo.toml': `[package]
name = "schemd-example"
version = "0.1.0"
edition = "2024"

[dependencies]
schemd-core = "=${version}"
`
	};
}

// Only consume canonical declarations emitted by the compiler. Resolved
// coordinates deliberately freeze placements and flatten reusable blocks.
export function builderSource(d: Diagram, doc: SchematicDocument, formatted: string) {
	const original = d.source.split('\n');
	const lines = formatted.split('\n');
	const style = d.standard ?? 'ieee';
	const out = [
		'use schemd_core::{Color, Palette, SchematicBuilder};',
		'',
		'fn main() -> Result<(), Box<dyn std::error::Error>> {',
		'    let circuit = SchematicBuilder::new()',
		'        .title(' + literal(d.title) + ')',
		'        .standard("' + style + '".parse()?)',
		'        .labels("' + (d.labels ?? 'both') + '".parse()?)'
	];
	if (d.bounds && d.bounds !== 'auto')
		out.push('        .bounds(' + d.bounds.width + ', ' + d.bounds.height + ')');
	doc.components.forEach((part, i) => {
		let chain =
			'c.label(' +
			literal(part.label) +
			').at(' +
			decimal(part.x) +
			', ' +
			decimal(part.y) +
			')\n                .color(' +
			color(part.color) +
			')';
		if (part.labels === 'both' && d.labels && d.labels !== 'both')
			chain += '\n                .option("labels", "both")';
		// Explicit fan-in selects the configurable gate glyph even at the default count.
		if (
			'inputs' in part &&
			'standard' in part &&
			part.inputs === 2 &&
			part.standard &&
			/\[[^\]]*\binputs=2\b/.test(original[part.line - 1] ?? '')
		)
			chain += '\n                .inputs(2)';
		const attrs =
			lines[i]
				?.split(') ')
				.slice(1)
				.join(') ')
				.match(/ \[(.*)\]$/)?.[1] ?? '';
		for (const [, key, quoted, plain] of attrs.matchAll(/([\w-]+)=(?:"([^"]*)"|(\S+))/g)) {
			chain +=
				'\n                .option(' + literal(key!) + ', ' + literal(quoted ?? plain!) + ')';
		}
		out.push(
			'        .component(' + literal(part.kind) + '.parse()?, ' + literal(part.id) + ', |c| {',
			'            ' + chain,
			'        })'
		);
	});
	const ep = (e: { componentId: string; port: string }) =>
		'(' + literal(e.componentId) + ', ' + literal(e.port) + ')';
	for (const w of doc.connections) {
		let chain = 'w.' + w.curve + '().color(' + color(w.color) + ')';
		const item = (k: string, s: string) => {
			chain += '\n                .' + k + '(' + s + ')';
		};
		const typed = (k: string, v?: string) => {
			if (v && v !== 'none') item(k, literal(v) + '.parse().expect("validated option")');
		};
		if (w.relation !== 'signal') typed('relation', w.relation);
		typed('signal', w.signalKind);
		typed('marker_start', w.markerStart);
		typed('marker_end', w.markerEnd);
		if (w.width) item('width', String(w.width));
		if (w.net) item('net', literal(w.net));
		if (w.trunk) item('trunk', '');
		if (w.label) item('label', literal(w.label));
		if (w.dashed) chain += '.dashed()';
		else if (w.relation !== 'signal') chain += '.solid()';
		out.push(
			'        .wire(' + ep(w.from) + ', ' + ep(w.to) + ', |w| {',
			'            ' + chain,
			'        })'
		);
	}
	for (const a of doc.annotations ?? []) {
		let chain = 'r.color(' + color(a.color) + ')';
		const item = (k: string, s: string) => {
			chain += '\n                .' + k + '(' + s + ')';
		};
		const typed = (k: string, v: string) =>
			item(k, literal(v) + '.parse().expect("validated option")');
		if (a.label) item('label', literal(a.label));
		if (a.side !== 'auto') typed('side', a.side);
		if (a.quantity === 'voltage' && a.style !== 'arrow') typed('style', a.style);
		if (a.quantity === 'current' && a.pos !== 'mid') typed('position', a.pos);
		out.push(
			'        .' + a.quantity + '(' + ep(a.from) + ', ' + ep(a.to) + ', |r| {',
			'            ' + chain,
			'        })'
		);
	}
	return (
		out.join('\n') +
		';\n    let svg = circuit.to_resvg_svg(Palette::Light)?;\n    std::fs::write("diagram.svg", svg)?;\n    Ok(())\n}\n'
	);
}
