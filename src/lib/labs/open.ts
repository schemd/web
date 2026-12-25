/**
 * Compile a lab's source and run it.
 *
 * The page's worker and the server both call this, so the drawing and the tables a reader gets
 * before any script runs are the ones the worker would make. The compiler is passed in, because it
 * is a lazy chunk in the browser.
 */
import type { SchematicComponent, SchematicNetlist } from '@schemd/core';
import { HOST_COMPILER_LIMITS } from '../compile-contract.ts';
import { readBench, type Section } from './bench.ts';
import { runLab } from './engine/index.ts';
import { blank, variantOf, type Run } from './engine/run.ts';

export interface Box {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}
export interface LabPart {
	readonly id: string;
	readonly kind: string;
	/** The `type=` of the part, such as the level of an input. */
	readonly variant: string;
	readonly line: number;
	readonly box: Box;
	/** The part together with its name and value. */
	readonly around: Box;
}
export interface OpenLab {
	readonly svg: string;
	readonly sheet: Box;
	readonly parts: readonly LabPart[];
	readonly wires: readonly { readonly line: number; readonly d: string }[];
	readonly netlist: SchematicNetlist;
	readonly sections: readonly Section[];
	/** Named groups of nets, most significant first. */
	readonly buses: readonly { readonly name: string; readonly nets: readonly string[] }[];
	readonly run: Run;
}
export type LabOutcome =
	| ({ readonly ok: true } & OpenLab)
	| { readonly ok: false; readonly message: string; readonly line?: number };

type Core = typeof import('@schemd/core');

const round = (value: number) => Math.round(value * 10) / 10;

/** The box of a part, widened by its name and value where the compiler writes them. */
function withText(
	core: Core,
	part: SchematicComponent,
	{ minX, minY, maxX, maxY }: ReturnType<Core['componentObstacleRectangle']>
): Box {
	const { designatorWidth, labelWidth, designatorY, labelY, textX } =
		core.componentTextAnchors(part);
	let box = [minX, minY, maxX, maxY] as [number, number, number, number];
	for (const [width, y] of [
		[designatorWidth, designatorY],
		[labelWidth, labelY]
	] as const) {
		if (!width) continue;
		const left = part.x + (textX === undefined ? -width / 2 : textX < 0 ? textX - width : textX);
		box = [
			Math.min(box[0], left),
			Math.min(box[1], part.y + y - 12),
			Math.max(box[2], left + width),
			Math.max(box[3], part.y + y + 4)
		];
	}
	return {
		x: round(box[0]),
		y: round(box[1]),
		width: round(box[2] - box[0]),
		height: round(box[3] - box[1])
	};
}

/** A lab that has not run yet, for a source that only the reader's browser may run. */
export const unopened: OpenLab = {
	svg: '',
	sheet: { x: 0, y: 0, width: 600, height: 300 },
	parts: [],
	wires: [],
	netlist: { nodes: [], nets: [], edges: [] },
	sections: [],
	buses: [],
	run: blank({
		engine: 'circuit',
		unit: 's',
		tracks: [],
		models: [],
		problems: [],
		form: { name: 'SPICE', language: 'spice', text: '', lines: {}, gaps: [] }
	} as unknown as Run)
};

export function openLab(core: Core, source: string, title: string): LabOutcome {
	try {
		const fence = { bounds: 'auto' as const, title, limits: HOST_COMPILER_LIMITS };
		const compiled = core.compileSchematic(source, { ...fence, mode: 'full', idPrefix: 'lab' });
		const { document, sheet } = compiled;
		const netlist = core.buildNetlist(document);
		const bench = readBench(source);
		const routes = core.validateSchematicGeometry(document, fence).routes;
		return {
			ok: true,
			/* Hundreds of wires would be as many tab stops. The net strip does their work. */
			svg: compiled.svg.replaceAll(' tabindex="0"', ''),
			sheet: { x: sheet.x, y: sheet.y, width: sheet.width, height: sheet.height },
			parts: document.components.map((part) => {
				const box = core.componentObstacleRectangle(part);
				const written = withText(core, part, box);
				return {
					id: part.id,
					kind: part.kind,
					variant: variantOf(part),
					line: part.line,
					box: {
						x: round(box.minX),
						y: round(box.minY),
						width: round(box.maxX - box.minX),
						height: round(box.maxY - box.minY)
					},
					around: written
				};
			}),
			wires: document.connections.map((wire, index) => ({
				line: wire.line,
				d: routes[index]!.d
			})),
			netlist,
			sections: bench.sections,
			buses: [...bench.settings].flatMap(([word, { text }]) => {
				if (!word.startsWith('bus ')) return [];
				const nets = text.split(/\s+/).filter(Boolean);
				return nets.length ? [{ name: word.slice(4), nets }] : [];
			}),
			run: runLab(source, document, netlist)
		};
	} catch (failure) {
		if (failure instanceof core.SchematicSyntaxError)
			/* The page writes the line in the reader's language, before the message. */
			return {
				ok: false,
				message: failure.message.replace(/^Line \d+: /, ''),
				line: failure.line
			};
		throw failure;
	}
}
