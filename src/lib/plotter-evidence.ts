/**
 * What the compiler did, in the shape the exploded plates draw.
 *
 * Every plate in the Explode stack used to be the finished SVG with some
 * classes hidden, plus a lattice and a sheet frame the page made up. This
 * module reads the compiler's own record instead: the sheet it measured, the
 * keep-out rectangle the router steered around for each part, the order in
 * which parts were drafted, the congestion each routing cell carried, and the
 * pins each wire joins. Nothing here guesses from pixels.
 *
 * Only types are imported from `@schemd/core`. The compiler is a lazy chunk,
 * so callers that already hold it (the browser worker, the server's landing
 * and docs builds) pass in the few functions this needs.
 */
import type {
	SchematicCompilation,
	SchematicComponent,
	SchematicFence,
	SchematicPlacementKind,
	SchematicPoint,
	SchematicRectangle,
	SchematicSheet
} from '@schemd/core';

/** The parts of the compiler this module calls. */
export interface EvidenceCore {
	readonly componentObstacleRectangle: (component: SchematicComponent) => SchematicRectangle;
	readonly resolvePortPoint: (component: SchematicComponent, port: string) => SchematicPoint;
	readonly validateSchematicGeometry: (
		document: SchematicCompilation['document'],
		fence: SchematicFence
	) => { readonly routes: readonly { readonly d: string }[] };
	readonly SCHEMATIC_SHEET_MARGIN: number;
	readonly SCHEMATIC_OBSTACLE_CLEARANCE: number;
	readonly SCHEMATIC_CONGESTION_CELL_SIZE: number;
}

export interface EvidenceRect {
	readonly x: number;
	readonly y: number;
	readonly width: number;
	readonly height: number;
}

export interface EvidencePart {
	readonly id: string;
	readonly line: number;
	/** The part's anchor, where its declaration (or the drafter) put it. */
	readonly x: number;
	readonly y: number;
	/** The rectangle the router keeps wires out of: body plus clearance. */
	readonly keepOut: EvidenceRect;
	/** Written `at (x, y)`, placed relative to another part, or drafted from its wires. */
	readonly placed: 'explicit' | 'relative' | 'drafted';
	/** 1-based position in the compiler's placement pass; absent for explicit parts. */
	readonly order?: number;
	readonly relations: readonly {
		readonly kind: SchematicPlacementKind;
		readonly ref: string;
		readonly gap?: number;
	}[];
}

export interface EvidenceWire {
	readonly line: number;
	readonly netId?: string;
	/** The routed path, exactly as the router emitted it. */
	readonly d: string;
	readonly from: { readonly id: string; readonly x: number; readonly y: number };
	readonly to: { readonly id: string; readonly x: number; readonly y: number };
	/** The router tore this wire up at least once and routed it again. */
	readonly ripped: boolean;
}

export interface PlotterEvidence {
	readonly bounds: 'auto' | 'fixed';
	readonly sheet: EvidenceRect;
	readonly margin: number;
	readonly clearance: number;
	readonly cell: number;
	readonly parts: readonly EvidencePart[];
	readonly wires: readonly EvidenceWire[];
	readonly congestion: readonly { readonly x: number; readonly y: number; readonly load: number }[];
	readonly attempts: number;
	/** Connection indices the router tore up and routed again. */
	readonly rippedUp: readonly number[];
}

/* One decimal is finer than any stroke; it keeps the payload small. */
const round = (value: number): number => Math.round(value * 10) / 10;

function rect(r: SchematicRectangle | SchematicSheet): EvidenceRect {
	if ('minX' in r) {
		return {
			x: round(r.minX),
			y: round(r.minY),
			width: round(r.maxX - r.minX),
			height: round(r.maxY - r.minY)
		};
	}
	return { x: round(r.x), y: round(r.y), width: round(r.width), height: round(r.height) };
}

/**
 * Collect the plate evidence for one compilation.
 *
 * @param fence - The same bounds and title the compilation used; the routes
 *   are read back through the compiler's geometry check under that fence.
 */
export function plotterEvidence(
	core: EvidenceCore,
	compiled: SchematicCompilation,
	fence: SchematicFence
): PlotterEvidence {
	const { document, sourceMap, placements, routing, sheet } = compiled;
	const lineOf = new Map(sourceMap.nodes.map((node) => [node.id, node.line]));
	const placedAt = new Map(placements.map((entry, index) => [entry.id, { entry, index }]));
	const byId = new Map(document.components.map((component) => [component.id, component]));
	const routes = core.validateSchematicGeometry(document, fence).routes;
	const ripped = new Set(routing.rippedUp.map((entry) => entry.connectionIndex));

	const parts: EvidencePart[] = document.components.map((component) => {
		const placement = placedAt.get(component.id);
		const relations =
			placement?.entry.relations.map((relation) => ({
				kind: relation.kind,
				ref: relation.ref,
				...(relation.gap === undefined ? {} : { gap: relation.gap })
			})) ?? [];
		return {
			id: component.id,
			line: lineOf.get(component.id) ?? 0,
			x: round(component.x),
			y: round(component.y),
			keepOut: rect(core.componentObstacleRectangle(component)),
			placed: placement ? (relations.length > 0 ? 'relative' : 'drafted') : 'explicit',
			...(placement ? { order: placement.index + 1 } : {}),
			relations
		};
	});

	const wires: EvidenceWire[] = [];
	document.connections.forEach((connection, index) => {
		const from = byId.get(connection.from.componentId);
		const to = byId.get(connection.to.componentId);
		const route = routes[index];
		if (!from || !to || !route) return;
		const start = core.resolvePortPoint(from, connection.from.port);
		const end = core.resolvePortPoint(to, connection.to.port);
		wires.push({
			line: connection.line,
			...(connection.netId === undefined ? {} : { netId: connection.netId }),
			d: route.d,
			from: { id: from.id, x: round(start.x), y: round(start.y) },
			to: { id: to.id, x: round(end.x), y: round(end.y) },
			ripped: ripped.has(index)
		});
	});

	return {
		bounds: fence.bounds === 'auto' || fence.bounds === undefined ? 'auto' : 'fixed',
		sheet: rect(sheet),
		margin: core.SCHEMATIC_SHEET_MARGIN,
		clearance: core.SCHEMATIC_OBSTACLE_CLEARANCE,
		cell: core.SCHEMATIC_CONGESTION_CELL_SIZE,
		parts,
		wires,
		congestion: routing.congestion.map((cell) => ({ x: cell.x, y: cell.y, load: cell.load })),
		attempts: routing.attempts,
		rippedUp: [...ripped]
	};
}
