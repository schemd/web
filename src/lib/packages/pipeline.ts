/** One circuit through several packages, each step taking what the last one returned. */
import type { Notation } from '../circuits.ts';
import type { SourceLanguage } from '../source-tokens.ts';
import {
	drawing,
	LAYOUT,
	prepare,
	view,
	type Drawing,
	type Fence,
	type NativeTools
} from './run.ts';

export interface PipelineRequest {
	readonly from: Notation;
	readonly text: string;
	readonly title: string;
	readonly arrange: boolean;
	/** Send schemd through JSON and back, to see that nothing is lost. */
	readonly throughJson: boolean;
	readonly standard: 'ieee' | 'iec';
}
export interface PipelineStep {
	readonly id: 'convert' | 'json' | 'layout' | 'core' | 'spice' | 'kicad';
	readonly name: string;
	/** Page of the package, when it has one. */
	readonly slug: string;
	readonly call: string;
	readonly text: string;
	readonly language: SourceLanguage;
	readonly ms: number;
	/** Set when this step refused. Later steps that need its result are not run. */
	readonly refused?: string;
	readonly drawing?: Drawing;
	/** What an import could not keep, in the words of the package. */
	readonly warnings?: readonly string[];
}
export interface PipelineResult {
	readonly steps: readonly PipelineStep[];
	readonly source?: string;
	readonly fence: Fence;
}

const READERS = {
	tex: ['@schemd/circuitikz', 'circuitikz', 'convertCircuitikz(tex)'],
	json: ['@schemd/json', 'json', 'jsonToSchemd(document)'],
	spice: ['schemd-spice', 'spice', 'import_spice(deck, &options)'],
	kicad: ['schemd-kicad', 'kicad', 'import_kicad_sch(sheet, &options)']
} as const;

export async function pipeline(
	{ from, text, title, arrange, throughJson, standard }: PipelineRequest,
	tools: NativeTools
): Promise<PipelineResult> {
	const steps: PipelineStep[] = [];
	let source = text;
	let fence: Fence = { title, bounds: 'auto', ...(standard === 'iec' ? { standard } : {}) };
	/** Returns false when the step refused. */
	async function step(
		head: Pick<PipelineStep, 'id' | 'name' | 'slug' | 'call'>,
		work: () => Promise<
			Pick<PipelineStep, 'text' | 'language' | 'drawing' | 'refused' | 'warnings'>
		>
	): Promise<boolean> {
		const start = performance.now();
		try {
			const made = await work();
			steps.push({ ...head, ...made, ms: performance.now() - start });
			return !made.refused;
		} catch (error) {
			steps.push({
				...head,
				text: '',
				language: 'text',
				ms: performance.now() - start,
				refused: error instanceof Error ? error.message : String(error)
			});
			return false;
		}
	}
	const schemd = (made: string) => ({ text: made.trim(), language: 'schemd' as const });

	if (from !== 'schemd') {
		const [name, slug, call] = READERS[from];
		const ok = await step({ id: 'convert', name, slug, call }, async () => {
			let warnings: readonly string[] = [];
			if (from === 'json') {
				const { jsonToSchemd } = await import('@schemd/json');
				const result = jsonToSchemd(JSON.parse(text));
				if (!result.ok)
					throw new Error(
						result.issues.map((issue) => issue.path + ' ' + issue.message).join('\n')
					);
				source = result.source;
				/* The document carries its own sheet settings. */
				fence = { ...fence, ...result.fence, title: result.fence.title ?? title };
			} else if (from === 'spice' || from === 'kicad')
				({ text: source, warnings } = await tools.convert(
					from === 'spice' ? 'from-spice' : 'from-kicad',
					text
				));
			else source = (await prepare({ id: 'pipeline', from, title, text }, tools)).source;
			return { ...schemd(source), warnings };
		});
		if (!ok) return { steps, fence };
	}
	if (throughJson && from !== 'json') {
		const call = 'jsonToSchemd(schemdToJson(source, fence))';
		const ok = await step({ id: 'json', name: '@schemd/json', slug: 'json', call }, async () => {
			const { jsonToSchemd, schemdToJson } = await import('@schemd/json');
			const document = schemdToJson(source, fence);
			const result = jsonToSchemd(document);
			if (!result.ok) throw new Error(result.issues[0]?.message);
			source = result.source;
			return { text: JSON.stringify(document, null, 2), language: 'json' };
		});
		if (!ok) return { steps, fence };
	}
	/* A netlist arrives without positions, so this step cannot be left out for one. */
	if (arrange || from === 'spice') {
		const call = 'layoutSchematic(source, { fence })';
		const ok = await step(
			{ id: 'layout', name: '@schemd/layout', slug: 'layout', call },
			async () => {
				const { layoutSchematic } = await import('@schemd/layout');
				const result = layoutSchematic(source, { fence, ...LAYOUT });
				if (!result.ok) throw new Error(result.diagnostics[0]?.message);
				source = result.source;
				return schemd(source);
			}
		);
		if (!ok) return { steps, fence };
	}
	let drawn: Drawing | undefined;
	const ok = await step(
		{ id: 'core', name: '@schemd/core', slug: 'core', call: 'compileSchematic(source, fence)' },
		async () => {
			const { compileSchematic } = await import('@schemd/core');
			const { metrics, sheet } = compileSchematic(source, fence);
			drawn = await drawing({ source, fence }, 'pipeline');
			return {
				text: JSON.stringify({ sheet, metrics }, null, 2),
				language: 'json',
				drawing: drawn
			};
		}
	);
	if (!ok || !drawn) return { steps, fence };
	const { nets } = drawn;
	await step(
		{
			id: 'spice',
			name: 'schemd-spice',
			slug: 'spice',
			call: 'export_source(source, &options)'
		},
		() => view('spice', { source, fence }, nets, tools)
	);
	await step(
		{ id: 'kicad', name: 'schemd-kicad', slug: 'kicad', call: 'export_kicad_netlist(source)' },
		() => view('kicad', { source, fence }, nets, tools)
	);
	return { steps, source, fence };
}
