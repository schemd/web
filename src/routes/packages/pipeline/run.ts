import { exportSvg } from '#lib/export-svg.ts';
import { compileInBrowser, exportCspSvgInBrowser } from '#lib/compile-client.ts';
import { readCircuitikz } from '#lib/circuitikz.ts';
import type { WorkspaceLabelMode, WorkspaceStandard } from '#lib/state-uri.ts';

export type Format = 'tex' | 'json' | 'schemd';
export type Stage = 'circuitikz' | 'json' | 'layout' | 'core' | 'svg';
interface Fence {
	title: string;
	labels?: WorkspaceLabelMode;
	standard?: WorkspaceStandard;
	bounds: 'auto' | { width: number; height: number };
}
interface Result {
	ok: boolean;
	source?: string;
	document?: unknown;
	fence?: Partial<Fence>;
	message?: string;
	diagnostics?: { line: number; column: number; message: string }[];
	issues?: { path: string; message: string }[];
}
export interface Step {
	id: Stage;
	text: string;
	ms: number;
	source: string;
	fence: Fence;
	rawSvg?: string;
	cspSvg?: string;
	summary?: string;
}
interface Options {
	format: Format;
	input: string;
	direction: 'down' | 'right' | 'keep';
	standard?: WorkspaceStandard;
	palette?: 'light' | 'dark';
	converter: boolean;
	colors: readonly string[];
	roundTripJson?: boolean;
}
export async function run(
	options: Options,
	signal: AbortSignal,
	start: (id: Stage) => void,
	finish: (step: Step) => void
) {
	const { input, format, converter, direction } = options;
	const runJson = format !== 'schemd' || options.roundTripJson === true;
	let source = input;
	let fence: Fence = {
		title: 'schemd',
		bounds: 'auto',
		...(options.standard && options.standard !== 'ieee' ? { standard: options.standard } : {})
	};
	let before = performance.now();
	function begin(id: Stage) {
		signal.throwIfAborted();
		start(id);
		before = performance.now();
	}
	function done(id: Stage, text: string, extra?: Pick<Step, 'rawSvg' | 'cspSvg' | 'summary'>) {
		signal.throwIfAborted();
		finish({ id, text, ms: performance.now() - before, source, fence, ...extra });
	}
	async function post(path: string, body: object): Promise<Result> {
		const res = await fetch('/api/' + path, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			signal
		});
		const result: Result = await res.json();
		if (!res.ok || !result.ok)
			throw Error(
				result.message ||
					result.diagnostics?.map((d) => d.line + ':' + d.column + ' ' + d.message).join('\n') ||
					result.issues?.map((i) => i.path + ' ' + i.message).join('\n') ||
					res.statusText
			);
		return result;
	}
	function accept(result: Result) {
		if (!result.source) throw Error('Missing schematic source');
		source = result.source;
		fence = { ...fence, ...result.fence };
	}
	if (format === 'tex') {
		begin('circuitikz');
		if (converter) accept(await post('circuitikz', { tex: input }));
		else source = readCircuitikz(input).source;
		done('circuitikz', source);
	}
	if (runJson) {
		begin('json');
		const document: unknown =
			format === 'json'
				? JSON.parse(input)
				: (await post('json', { direction: 'to-json', source, ...fence })).document;
		accept(await post('json', { direction: 'to-schemd', document }));
		done('json', JSON.stringify(document, null, 2));
	}
	if (direction !== 'keep') {
		begin('layout');
		accept(
			await post('layout', {
				source,
				direction,
				title: fence.title,
				labels: fence.labels,
				...(fence.standard ? { standard: fence.standard } : {}),
				...(fence.bounds === 'auto' ? { bounds: 'auto' } : fence.bounds)
			})
		);
		done('layout', source);
	}
	begin('core');
	const compileReq = {
		source,
		width: fence.bounds === 'auto' ? 760 : fence.bounds.width,
		height: fence.bounds === 'auto' ? 440 : fence.bounds.height,
		autoBounds: fence.bounds === 'auto',
		title: fence.title,
		labels: fence.labels,
		standard: fence.standard,
		mode: 'embedded-css' as const
	};
	const result = await compileInBrowser(compileReq, signal);
	if (!result?.ok) throw Error(result?.message ?? 'Compilation interrupted');
	done(
		'core',
		JSON.stringify(
			{
				sheet: result.sheet,
				metrics: result.metrics,
				ports: result.ports,
				placements: result.placements
			},
			null,
			2
		),
		{
			summary: `${result.sheet ? `${result.sheet.width}×${result.sheet.height} · ` : ''}${result.metrics.components} parts · ${result.metrics.connections} wires · ${(result.metrics.svgBytes / 1024).toFixed(1)} KiB`
		}
	);
	begin('svg');
	const svg = exportSvg(result.svg, options.colors);
	if (!svg) throw Error('Missing SVG');
	const csp = await exportCspSvgInBrowser(compileReq, { palette: options.palette ?? 'light' });
	done('svg', svg, { rawSvg: result.svg, cspSvg: csp?.ok ? csp.svg : undefined });
}
