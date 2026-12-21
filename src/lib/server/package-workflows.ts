import { compileSchematic } from '@schemd/core';
import { schemdToJson } from '@schemd/json';
import { layoutSchematic } from '@schemd/layout';
import { convertCircuitikz } from '@schemd/circuitikz';
import { playgroundHref, playgroundJsonHref, playgroundTexHref } from '../state-uri';
import { rustProject } from '../compilers/rust';
import type { SourceLanguage } from '../source-tokens';
import { highlightCodeHtml } from './code-highlight';
import samples from './spice-examples.json';
import { rust } from './rust-guide';

import { routes } from './package-tasks';

export function spiceSnippets(reverse: boolean) {
	const snippet = reverse
		? 'let result = schemd_spice::import_spice(deck, &Default::default())?;\nassert!(result.verified);\nstd::fs::write("circuit.schemd", result.dsl)?;'
		: 'let options = schemd_spice::ExportOptions {\n    strict: true,\n    ..Default::default()\n};\nlet result = schemd_spice::export_source(source, &options)?;\nstd::fs::write("circuit.cir", result.netlist)?;';
	const command =
		'cargo run --features cli -- ' +
		(reverse
			? 'import circuit.cir --strict -o circuit.schemd'
			: 'export circuit.schemd --strict -o circuit.cir');

	return { snippet, command };
}

export function layoutScript(input: string) {
	return (
		"import { layoutSchematic } from '@schemd/layout';\n\nconst result = layoutSchematic(String.raw`" +
		input +
		'`);'
	);
}
export function workflow(id: string | null, version: string, example?: string | null) {
	const task = routes.find((item) => item[0] === id) ?? routes[0];
	const sample = samples.find((s) => s.id === example) ?? samples[0]!;
	const guide =
		task[3] +
		(['core', 'mcp'].includes(task[0])
			? ''
			: '?example=' + (task[0] === 'core-rs' ? 'spice-' : '') + sample.id);
	let source = sample.source;
	const fence = { title: sample.title, bounds: 'auto' as const };
	let code: string,
		language: SourceLanguage = 'schemd',
		file: string,
		play: string | undefined;
	switch (task[0]) {
		case 'core':
			language = 'ts';
			file = 'render.ts';
			code =
				"import { compileSchematic } from '@schemd/core';\n\nconst source = String.raw`" +
				source +
				"`;\n\nconst { svg } = compileSchematic(source, {\n  title: '" +
				sample.title +
				"',\n  bounds: 'auto'\n});";
			break;
		case 'core-rs':
			language = 'rust';
			file = 'src/main.rs';
			code = rustProject({ source, ...fence }, rust.version, true)[file]!;
			break;
		case 'spice':
			language = 'spice';
			file = 'circuit.cir';
			code = sample.deck;
			break;
		case 'json':
			language = 'json';
			file = 'circuit.json';
			code = JSON.stringify(schemdToJson(source, fence), null, 2);
			play = playgroundJsonHref(version, code);
			break;
		case 'layout':
			file = 'unplaced.schemd';
			code = source.replace(/ at \([\d, ]+\)/g, '');
			{
				const result = layoutSchematic(code, { fence });
				if (!result.ok) throw Error('Example layout failed');
				source = result.source;
			}
			break;
		case 'circuitikz': {
			language = 'tex';
			file = 'circuit.tex';
			const [top, bottom] = sample.deck.split('\n').filter((row) => /^[RCL]/.test(row));
			code = String.raw`\begin{circuitikz}
\draw (0,0) to[V, invert, l=5V] (0,2) % V1
  to[R, l=${top!.split(' ').at(-1)}] (3,2) % R1
  to[${bottom![0]}, l=${bottom!.split(' ').at(-1)}] (3,0) % ${bottom!.split(' ')[0]}
  -- (1.5,0) node[ground]{} -- (0,0);
\end{circuitikz}`;
			{
				const converted = convertCircuitikz(code);
				if (!converted.ok || !converted.source) throw Error('Example conversion failed');
				source = converted.source;
				play = playgroundTexHref(version, { tex: code, title: fence.title });
			}
			break;
		}
		case 'mcp':
			file = 'request.json';
			language = 'json';
			code = JSON.stringify(
				{
					jsonrpc: '2.0',
					id: 1,
					method: 'tools/call',
					params: { name: 'schemd_compile', arguments: { source } }
				},
				null,
				2
			);
			break;
	}
	const svg = compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'directory' }).svg;
	play ??=
		playgroundHref(version, { source, ...fence, mode: 'full' }) +
		(task[0] === 'core-rs' ? '&engine=rust' : '');
	return {
		routes,
		task,
		source,
		code,
		language,
		file,
		svg,
		play,
		guide,
		title: sample.title,
		id: sample.id,
		examples: samples.map(({ id, title }) => ({ id, title })),
		highlighted: language === 'ts' ? highlightCodeHtml(code, language) : undefined
	};
}
