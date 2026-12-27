/**
 * The short call beside a result leaves things out. This is the whole file: how to install it, the
 * imports, the circuit, the call and a print. `runnable.test.ts` runs every JavaScript one.
 */
import { runtimeFor } from '../compilers/abi.ts';
import converter from '../convert/module.json';
import { builderSource } from '../compilers/rust.ts';
import {
	LAYOUT,
	mcpArguments,
	misspelt,
	spiceDeck,
	withoutPositions,
	type LayoutChoices,
	type NativeTools,
	type Prepared
} from './run.ts';

export interface Runnable {
	readonly file: string;
	readonly text: string;
}

/** A readable literal when the text allows one. */
const raw = (text: string) =>
	/`|\$\{/.test(text) ? JSON.stringify(text.trim()) : 'String.raw`' + text.trim() + '`';
const print = (value: string) => `console.log(${value});`;
const printJson = (value: string) => print(`JSON.stringify(${value}, null, 2)`);

const js = (install: string, imports: string, body: string): Runnable => ({
	file: 'example.mjs',
	text: `// npm install ${install}\n// save as example.mjs, then: node example.mjs\n${imports}\n\n${body}\n`
});

function rustLiteral(text: string): string {
	let hashes = '#';
	while (text.includes('"' + hashes)) hashes += '#';
	return `r${hashes}"${text.trim()}"${hashes}`;
}
/** The releases that run in these pages. The converter holds an older schemd-core of its own. */
export const CRATES = { ...converter.crates, 'schemd-core': runtimeFor('rust')!.version };
const add = (crate: keyof typeof CRATES) =>
	`// cargo add ${crate}@=${CRATES[crate]}\n// save as src/main.rs, then: cargo run\n`;
const cargo = (crate: keyof typeof CRATES, uses: string, body: string): Runnable => ({
	file: 'main.rs',
	text:
		add(crate) +
		(uses ? uses + '\n\n' : '') +
		'fn main() -> Result<(), Box<dyn std::error::Error>> {\n' +
		body
			.trim()
			.split('\n')
			.map((line) => (line ? '    ' + line : line))
			.join('\n') +
		'\n    Ok(())\n}\n'
});

export async function runnable(
	slug: string,
	id: string,
	circuit: Prepared,
	tools: Pick<NativeTools, 'convert'>,
	layout: Partial<LayoutChoices> = {}
): Promise<Runnable> {
	const { source, fence, text } = circuit;
	const given = `const source = ${raw(source)};\nconst fence = ${JSON.stringify(fence)};\n\n`;

	if (slug === 'core') {
		const c = '@schemd/core';
		const use = (names: string, path = '') => `import { ${names} } from '${c}${path}';`;
		const parsed = use('parseSchematic');
		switch (id) {
			case 'compile':
				return js(
					c,
					use('compileSchematic'),
					given +
						`const { svg, metrics } = compileSchematic(source, fence);\n${print('svg')}\nconsole.error(metrics);`
				);
			case 'diagnose':
				return js(
					c,
					use('diagnoseSchematicStructured', '/diagnostics'),
					`// one letter is missing from the first kind\nconst source = ${raw(misspelt(source))};\nconst fence = ${JSON.stringify(fence)};\n\n` +
						printJson('diagnoseSchematicStructured(source, fence)')
				);
			case 'audit':
				return js(
					c,
					use('auditSchematic', '/diagnostics'),
					given +
						`const { diagnostics, labelOverlaps } = auditSchematic(source, fence);\n${printJson('{ diagnostics, labelOverlaps }')}`
				);
			case 'netlist':
				return js(
					c,
					use('parseSchematic, buildNetlist'),
					given + printJson('buildNetlist(parseSchematic(source, fence)).edges')
				);
			case 'describe':
				return js(
					c,
					parsed + '\n' + use('describeSchematic', '/describe'),
					given + print('describeSchematic(parseSchematic(source, fence)).text')
				);
			case 'decompile':
				return js(
					c,
					use('compileSchematic') + '\n' + use('parseSchematicSvg', '/decompile'),
					given +
						`const { svg } = compileSchematic(source, { ...fence, mode: 'full' });\n${printJson('parseSchematicSvg(svg)')}`
				);
			default:
				return js(
					c,
					parsed + '\n' + use('formatSchematicDocument', '/format'),
					given + print('formatSchematicDocument(parseSchematic(source, fence))')
				);
		}
	}
	if (slug === 'layout')
		return js(
			'@schemd/layout @schemd/core',
			"import { layoutSchematic } from '@schemd/layout';",
			`// no positions: the layout supplies them\nconst source = ${raw(withoutPositions(source))};\nconst fence = ${JSON.stringify(fence)};\n\n` +
				`const result = layoutSchematic(source, { fence, ...${JSON.stringify({ ...LAYOUT, ...layout })} });\n` +
				'if (!result.ok) throw new Error(result.diagnostics[0].message);\n' +
				(id === 'layout'
					? print('result.source')
					: printJson(id === 'places' ? 'result.placements' : 'result.labelAdjustments'))
		);
	if (slug === 'json') {
		const use = (names: string) => `import { ${names} } from '@schemd/json';`;
		const install = '@schemd/json @schemd/core';
		if (id === 'to')
			return js(install, use('schemdToJson'), given + printJson('schemdToJson(source, fence)'));
		if (id === 'from')
			return js(
				install,
				use('schemdToJson, jsonToSchemd'),
				given +
					`const result = jsonToSchemd(schemdToJson(source, fence));\nif (!result.ok) throw new Error(result.issues[0].message);\n${print('result.source')}`
			);
		if (id === 'schema')
			return js(install, use('getSchemdJsonSchema'), printJson('getSchemdJsonSchema()'));
		return js(
			install,
			use('schemdToJson, validateSchemdJson'),
			given +
				`const document = structuredClone(schemdToJson(source, fence));\ndocument.components[0].kind += 'x';\n${printJson('validateSchemdJson(document)')}`
		);
	}
	if (slug === 'mcp') {
		const [{ schemdToJson }, { compileSchematic }] = await Promise.all([
			import('@schemd/json'),
			import('@schemd/core')
		]);
		const values = mcpArguments(id, circuit, {
			json: () => schemdToJson(source, fence),
			svg: () => compileSchematic(source, { ...fence, mode: 'full' }).svg
		});
		return js(
			'@schemd/mcp @schemd/core',
			"import { createSchemdMcpServer } from '@schemd/mcp';",
			`// the same call a client makes, without a client\nconst server = createSchemdMcpServer();\nconst answer = server.callTool('${id}', ${JSON.stringify(values, null, 2)});\n${printJson('answer.structuredContent ?? answer.content')}`
		);
	}
	if (slug === 'circuitikz') {
		const install = '@schemd/circuitikz @schemd/core';
		const tex = `const tex = ${raw(id === 'refuse' ? text.replace(/R=\w+/, 'memristor') : text)};\n\n`;
		if (id === 'connect')
			return js(
				install,
				"import { parseSchematic, buildNetlist } from '@schemd/core';\nimport { convertCircuitikz, connectivityOf } from '@schemd/circuitikz';",
				tex +
					`const { source } = convertCircuitikz(tex);\nconst netlist = buildNetlist(parseSchematic(source, ${JSON.stringify(fence)}));\n${printJson('connectivityOf(netlist)')}`
			);
		return js(
			install,
			"import { convertCircuitikz } from '@schemd/circuitikz';",
			tex +
				'const result = convertCircuitikz(tex);\n' +
				(id === 'convert'
					? `if (!result.ok) throw new Error(result.diagnostics[0].message);\n${print('result.source')}`
					: printJson(id === 'map' ? 'result.sourceMap' : 'result.diagnostics'))
		);
	}

	const literal = `let source = ${rustLiteral(source)};\n`;
	if (slug === 'core-rs') {
		if (id === 'builder') {
			const [{ compileSchematic, parseSchematic }, { formatSchematicDocument }] = await Promise.all(
				[import('@schemd/core'), import('@schemd/core/format')]
			);
			return {
				file: 'main.rs',
				text:
					add('schemd-core') +
					builderSource(
						{ source, ...fence },
						compileSchematic(source, fence).document,
						formatSchematicDocument(parseSchematic(source, fence), {
							standard: fence.standard ?? 'ieee'
						})
					)
			};
		}
		return cargo(
			'schemd-core',
			'',
			literal +
				'let mut compiler = schemd_core::Compiler::default();\nlet doc = compiler.compile(source)?;\n' +
				(id === 'snapshot' ? 'println!("{}", doc.snapshot());' : 'println!("{}", doc.to_svg()?);')
		);
	}
	if (slug === 'spice') {
		if (id === 'import')
			return cargo(
				'schemd-spice',
				'use schemd_spice::{import_spice, ImportOptions};',
				`let deck = ${rustLiteral(await spiceDeck(circuit, tools))};\nlet out = import_spice(deck, &ImportOptions::default())?;\nprintln!("verified: {}\\n\\n{}", out.verified, out.dsl);`
			);
		const dialect = id === 'ltspice';
		return cargo(
			'schemd-spice',
			`use schemd_spice::{export_source, ExportOptions${dialect ? ', SpiceDialect' : ''}};`,
			literal +
				`let options = ExportOptions { strict: true, ${dialect ? 'dialect: SpiceDialect::LtSpice, ' : ''}..Default::default() };\nlet out = export_source(source, &options)?;\n` +
				(id === 'nodes' ? 'println!("{:#?}", out.node_map);' : 'println!("{}", out.netlist);')
		);
	}
	if (id === 'netlist')
		return cargo(
			'schemd-kicad',
			'use schemd_kicad::export_kicad_netlist;',
			literal + 'println!("{}", export_kicad_netlist(source)?);'
		);
	const arrange = id === 'arrange';
	return cargo(
		'schemd-kicad',
		`use schemd_kicad::{import_kicad_sch, ImportOptions${arrange ? ', LayoutMode' : ''}};`,
		`let sheet = ${rustLiteral(text)};\nlet options = ImportOptions${arrange ? ' { layout: LayoutMode::Auto, ..Default::default() }' : '::default()'};\nlet out = import_kicad_sch(sheet, &options)?;\nprintln!("verified: {}\\n\\n{}", out.verified, out.dsl);`
	);
}
