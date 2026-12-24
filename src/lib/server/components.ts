/**
 * Component datasheets, generated from the compiler.
 *
 * Every fact on a datasheet page comes from `@schemd/core` itself: the options
 * and their ranges from `SCHEMATIC_COMPONENT_SCHEMAS`, the pins from
 * `describeComponentPorts`, and each pin's side from the geometry of a real
 * compiled specimen. Nothing here lists a kind by hand, so a release that adds
 * a kind or an option adds a page or a table row without an edit to this site.
 */
import {
	COMPONENT_KINDS,
	componentObstacleRectangle,
	componentTextAnchors,
	parseSchematic
} from '@schemd/core';
import {
	describeComponentPorts,
	SCHEMATIC_COMPONENT_SCHEMAS,
	type SchematicComponentFamily,
	type SchematicComponentSchema,
	type SchematicOptionSchema
} from '@schemd/core/schema';
import {
	baseOptions,
	CENTRE,
	declaration,
	FAMILY_COLOR,
	fence,
	pins,
	specimen,
	type PinRow,
	type Specimen
} from '../specimen.ts';

export const FAMILY_ORDER: readonly SchematicComponentFamily[] = [
	'electrical',
	'digital',
	'quantum',
	'uml'
];

export const FAMILY_LABEL: Readonly<Record<SchematicComponentFamily, string>> = {
	electrical: 'Electrical',
	digital: 'Digital',
	quantum: 'Quantum',
	uml: 'UML'
};

export interface OptionRow {
	readonly name: string;
	readonly type: SchematicOptionSchema['type'];
	/** Plain-language statement of what the option accepts. */
	readonly accepts: string;
	/** Exact values, for an enum; printed as code. */
	readonly values: readonly string[];
	readonly defaultValue: string | undefined;
	/** Defaults that depend on the kind's `type`, as `type = value` pairs. */
	readonly defaultsByType: readonly string[];
	/** Allowed enum subsets that depend on the kind's `type`. */
	readonly valuesByType: readonly string[];
}

export interface ComponentSheet {
	readonly kind: string;
	readonly family: SchematicComponentFamily;
	readonly familyLabel: string;
	readonly specimen: Specimen;
	readonly pins: readonly PinRow[];
	readonly options: readonly OptionRow[];
	/** The option that selects the symbol (`type`, or `style` for ground), with one specimen per value. */
	readonly variants:
		| {
				readonly option: string;
				readonly specimens: readonly (Specimen & {
					readonly value: string;
					readonly pins: readonly PinRow[];
				})[];
		  }
		| undefined;
	readonly requiresOneOf: readonly string[];
	readonly conflicts: readonly (readonly [string, string])[];
}

export interface ComponentSummary {
	readonly kind: string;
	readonly family: SchematicComponentFamily;
	readonly options: number;
	readonly variants: number;
	readonly pins: number;
	readonly pinNames: readonly string[];
	/** Values its options accept, so a search for `npn` finds the transistor. */
	readonly words: string;
	readonly svg: string;
}

function accepts(option: SchematicOptionSchema): string {
	switch (option.type) {
		case 'enum':
			return option.values.length === 1 ? 'Only' : `One of ${option.values.length} values`;
		case 'integer':
			return option.min === option.max
				? `Exactly ${option.min}`
				: `Whole number from ${option.min} to ${option.max}`;
		case 'number':
			return `Number from ${option.min} to ${option.max}`;
		case 'text':
			return option.maxLength === undefined
				? option.minLength === 0
					? 'Any text, or empty'
					: 'Any text'
				: `Text of ${option.minLength} to ${option.maxLength} characters`;
		case 'pins':
			return `Comma-separated pin names, at most ${option.maxItems}; each starts with a letter, and ${option.reserved.join(' and ')} are reserved`;
		case 'rows':
			return `Semicolon-separated rows, at most ${option.maxItems}, each up to ${option.maxLength} characters`;
	}
}

function optionRow(option: SchematicOptionSchema): OptionRow {
	const isNumeric = option.type === 'integer' || option.type === 'number';
	return {
		name: option.name,
		type: option.type,
		accepts: accepts(option),
		values: option.type === 'enum' ? option.values : [],
		defaultValue:
			option.type === 'enum' || isNumeric
				? option.default === undefined
					? undefined
					: String(option.default)
				: undefined,
		defaultsByType:
			isNumeric && option.defaultsByType !== undefined
				? Object.entries(option.defaultsByType).map(([type, value]) => `${value} when type=${type}`)
				: [],
		valuesByType:
			option.type === 'enum' && option.valuesByType !== undefined
				? Object.entries(option.valuesByType).map(
						([type, values]) => `${values.join(', ')} when type=${type}`
					)
				: []
	};
}

const sheets = new Map<string, ComponentSheet>();

/** The datasheet of one kind, or `undefined` for a kind the compiler does not know. */
export function componentSheet(kind: string): ComponentSheet | undefined {
	const cached = sheets.get(kind);
	if (cached !== undefined) return cached;
	const schema = (
		SCHEMATIC_COMPONENT_SCHEMAS as Readonly<Record<string, SchematicComponentSchema>>
	)[kind];
	if (!Object.hasOwn(SCHEMATIC_COMPONENT_SCHEMAS, kind) || schema === undefined) return undefined;
	const variantOption = schema.options.find(
		(option) =>
			option.type === 'enum' &&
			(option.name === 'type' || option.name === 'style' || option.name === 'core')
	);
	const sheet: ComponentSheet = {
		kind,
		family: schema.family,
		familyLabel: FAMILY_LABEL[schema.family],
		specimen: specimen(schema, {}, `spec-${kind}`, { scale: 1.6, pinLabels: true }),
		pins: pins(schema),
		options: schema.options.map(optionRow),
		variants:
			variantOption === undefined || variantOption.type !== 'enum'
				? undefined
				: {
						option: variantOption.name,
						specimens: variantOption.values.map((value) => ({
							value,
							pins: pins(schema, { [variantOption.name]: value }),
							...specimen(schema, { [variantOption.name]: value }, `spec-${kind}-${value}`, {
								scale: 0.95,
								bare: true
							})
						}))
					},
		requiresOneOf: schema.requiresOneOf ?? [],
		conflicts: schema.conflicts ?? []
	};
	sheets.set(kind, sheet);
	return sheet;
}

let indexCache: readonly ComponentSummary[] | undefined;

/** Every kind, in the compiler's order, with counts and miniature stencil glyphs. */
export function componentIndex(): readonly ComponentSummary[] {
	indexCache ??= COMPONENT_KINDS.map((kind) => {
		const schema = SCHEMATIC_COMPONENT_SCHEMAS[kind];
		const variant = schema.options.find(
			(option) =>
				option.type === 'enum' &&
				(option.name === 'type' || option.name === 'style' || option.name === 'core')
		);
		const pinNames = describeComponentPorts(kind, baseOptions(schema));
		return {
			kind,
			family: schema.family,
			options: schema.options.length,
			variants: variant?.type === 'enum' ? variant.values.length : 0,
			pins: pinNames.length,
			pinNames,
			words: schema.options.flatMap((o) => (o.type === 'enum' ? o.values : [])).join(' '),
			svg: specimen(schema, {}, `atlas-${kind}`, { scale: 0.8, bare: true }).svg
		};
	});
	return indexCache;
}

export interface ComponentReferenceEntry {
	readonly kind: string;
	readonly family: SchematicComponentFamily;
	readonly options: readonly OptionRow[];
	readonly pins: readonly string[];
	/** A declaration that compiles as written, for the playground to insert. */
	readonly template: string;
	readonly inset: { readonly x: number; readonly y: number };
}

let reference: readonly ComponentReferenceEntry[] | undefined;

/**
 * Every kind's options and default pins, without drawings: what the
 * playground's parts panel and its completion need, small enough to send
 * with the page.
 */
export function componentReference(): readonly ComponentReferenceEntry[] {
	reference ??= COMPONENT_KINDS.map((kind) => {
		const schema = SCHEMATIC_COMPONENT_SCHEMAS[kind];
		const options = baseOptions(schema);
		const component = parseSchematic(
			declaration(kind, FAMILY_COLOR[schema.family], options),
			fence('placement')
		).components[0]!;
		const bounds = componentObstacleRectangle(component, 0);
		const text = componentTextAnchors(component);
		return {
			inset: {
				x: Math.ceil(CENTRE.x - bounds.minX + 24),
				y: Math.ceil(CENTRE.y - Math.min(bounds.minY, component.y + text.designatorY - 14) + 24)
			},
			kind,
			family: schema.family,
			options: schema.options.map(optionRow),
			pins: describeComponentPorts(kind, options),
			template: declaration(kind, FAMILY_COLOR[schema.family], options, { x: 0, y: 0 }).replace(
				' at (0, 0)',
				' at (X, Y)'
			)
		};
	});
	return reference;
}
