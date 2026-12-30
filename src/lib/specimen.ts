/**
 * One part drawn alone, with its pins named: the figure on a part's page.
 *
 * The server draws every part this way for the first paint. The page's worker draws it again when
 * the reader changes an option, from the same code, so the two cannot differ.
 */
import {
	compileSchematic,
	componentObstacleRectangle,
	componentTextAnchors,
	parseSchematic,
	resolvePortGeometry,
	type SchematicFence,
	type SchematicPoint
} from '@schemd/core';
import {
	describeComponentPorts,
	SCHEMATIC_COMPONENT_SCHEMAS,
	type SchematicComponentFamily,
	type SchematicComponentSchema
} from '@schemd/core/schema';

/* Each family prints in one of the compiler's own colours. */
export const FAMILY_COLOR: Readonly<Record<SchematicComponentFamily, string>> = {
	electrical: 'amber',
	digital: 'purple',
	quantum: 'blue',
	uml: 'slate'
};

const CANVAS = { width: 1200, height: 900 } as const;
export const CENTRE = { x: 600, y: 450 } as const;

export interface Specimen {
	/** The cropped drawing. */
	readonly svg: string;
	/** The one line of schemd that draws it. */
	readonly source: string;
}

export interface PinRow {
	readonly name: string;
	readonly side: 'left' | 'right' | 'top' | 'bottom' | 'any side';
}

/** A designator a reader would expect: R1 for a resistor, U1 for most blocks. */
function designator(kind: string): string {
	const known: Readonly<Record<string, string>> = {
		resistor: 'R1',
		capacitor: 'C1',
		inductor: 'L1',
		transformer: 'T1',
		diode: 'D1',
		transistor: 'Q1',
		ground: 'G1',
		source: 'V1',
		switch: 'S1',
		junction: 'J1',
		port: 'P1'
	};
	return known[kind] ?? 'U1';
}

/** Options a specimen needs before it is valid at all: an IC needs pins. */
export function baseOptions(schema: SchematicComponentSchema): Record<string, string> {
	return schema.requiresOneOf === undefined ? {} : { left: 'IN1,IN2', right: 'OUT' };
}

export function declaration(
	kind: string,
	color: string,
	options: Readonly<Record<string, string>>,
	at: { readonly x: number; readonly y: number } = CENTRE
): string {
	const written = Object.entries(options).map(([name, value]) =>
		/^[A-Za-z0-9_.+-]+$/.test(value) ? `${name}=${value}` : `${name}="${value}"`
	);
	return `${kind}:${designator(kind)} at (${at.x}, ${at.y}) #${color}${written.length === 0 ? '' : ` [${written.join(' ')}]`}`;
}

export const fence = (title: string): SchematicFence => ({ bounds: { ...CANVAS }, title });

/** Text that is safe inside SVG markup. */
function escape(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Compile one part alone and crop the drawing to it, its designator and its
 * label row. With `pinLabels`, each pin's name is printed beside its end, as a
 * datasheet's pin diagram does, at the position the compiler reports.
 */
export function specimen(
	schema: SchematicComponentSchema,
	options: Readonly<Record<string, string>>,
	idPrefix: string,
	{
		scale = 1,
		pinLabels = false,
		bare = false
	}: {
		readonly scale?: number;
		readonly pinLabels?: boolean;
		/** Only the symbol, for a small figure with its own caption. */
		readonly bare?: boolean;
	} = {}
): Specimen {
	const color = FAMILY_COLOR[schema.family];
	const line = declaration(schema.kind, color, { ...baseOptions(schema), ...options });
	const title = `${schema.kind} specimen`;
	const component = parseSchematic(line, fence(title)).components[0]!;
	const body = componentObstacleRectangle(component, 0);
	const text = componentTextAnchors(component);
	const halfText = bare ? 0 : Math.max(text.designatorWidth, text.labelWidth) / 2;
	/* An IC prints its pin names inside its body already. */
	const labelled = pinLabels && schema.kind !== 'ic';
	const pinNames = labelled
		? describeComponentPorts(schema.kind, { ...baseOptions(schema), ...options })
		: [];
	/* Room for the longest pin name beside its pin, at about 5.5 units a character. */
	const margin = bare ? 3 : 16 + Math.max(0, ...pinNames.map((name) => name.length * 5.5 + 8));
	const minX = Math.min(body.minX, component.x - halfText) - margin;
	const maxX = Math.max(body.maxX, component.x + halfText) + margin;
	const minY = Math.min(body.minY, bare ? body.minY : component.y + text.designatorY - 14) - margin;
	const maxY = Math.max(body.maxY, bare ? body.maxY : component.y + text.labelY) + margin;
	const width = Math.round(maxX - minX);
	const height = Math.round(maxY - minY);
	let labels = '';
	for (const name of pinNames) {
		const { point, normal } = resolvePortGeometry(component, name);
		/* Side pins are labelled past their end; top and bottom pins beside it,
		   clear of the designator and label rows above and below the part. */
		const across = normal.x !== 0;
		const end = central(component, point, pinNames.length) ? body.minX + 2 : point.x;
		const x = across ? end + normal.x * 6 : point.x + 5;
		const y = across ? point.y + 3.5 : point.y + (normal.y < 0 ? 8 : -2);
		const anchor = normal.x < 0 ? 'end' : 'start';
		labels += `<text class="pin-label" x="${x}" y="${y}" text-anchor="${anchor}" font-size="9" stroke="none">${escape(name)}</text>`;
	}
	const svg = compileSchematic(line, {
		...fence(title),
		...(bare ? { labels: 'none' as const } : {}),
		idPrefix
	})
		.svg.replace(
			`viewBox="0 0 ${CANVAS.width} ${CANVAS.height}" width="${CANVAS.width}" height="${CANVAS.height}"`,
			`viewBox="${Math.round(minX)} ${Math.round(minY)} ${width} ${height}" width="${Math.round(width * scale)}" height="${Math.round(height * scale)}"`
		)
		.replace('</svg>', `${labels}</svg>`);
	return {
		svg,
		source: declaration(
			schema.kind,
			color,
			{ ...baseOptions(schema), ...options },
			{ x: Math.max(120, Math.ceil(CENTRE.x - minX)), y: Math.max(80, Math.ceil(CENTRE.y - minY)) }
		)
	};
}

/**
 * A junction and a test point are one pin at the centre, and wires reach it from any side. The
 * centre pin of a quantum control is one of several, and its wires still come from the top.
 */
function central(part: SchematicPoint, pin: SchematicPoint, count: number): boolean {
	return count === 1 && pin.x === part.x && pin.y === part.y;
}

function side(normal: SchematicPoint): PinRow['side'] {
	if (normal.x < 0) return 'left';
	if (normal.x > 0) return 'right';
	return normal.y < 0 ? 'top' : 'bottom';
}

export function pins(
	schema: SchematicComponentSchema,
	variant: Readonly<Record<string, string>> = {}
): PinRow[] {
	const options = { ...baseOptions(schema), ...variant };
	const component = parseSchematic(declaration(schema.kind, 'slate', options), fence('pins'))
		.components[0]!;
	return describeComponentPorts(schema.kind, options).map((name, _index, names) => {
		const { point, normal } = resolvePortGeometry(component, name);
		return { name, side: central(component, point, names.length) ? 'any side' : side(normal) };
	});
}

export interface PartRequest {
	readonly kind: string;
	readonly options: Readonly<Record<string, string>>;
	readonly idPrefix: string;
}
export interface Part extends Specimen {
	readonly pins: readonly PinRow[];
}

/** Draw a part with the reader's options. Throws the compiler's own error when it refuses them. */
export function drawPart({ kind, options, idPrefix }: PartRequest): Part {
	const schema = (
		SCHEMATIC_COMPONENT_SCHEMAS as Readonly<Record<string, SchematicComponentSchema>>
	)[kind];
	if (!schema) throw new Error(`There is no part called ${kind}.`);
	return {
		...specimen(schema, options, idPrefix, { scale: 1.6, pinLabels: true }),
		pins: pins(schema, options)
	};
}
