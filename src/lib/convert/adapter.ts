/** Calls into the module built from `integrations/convert`: schemd-spice and schemd-kicad. */

export const OPERATIONS = ['to-spice', 'from-spice', 'from-kicad', 'to-kicad'] as const;
export type Operation = (typeof OPERATIONS)[number];

export interface ConversionOptions {
	/** Refuse anything the crate would otherwise drop or approximate. */
	readonly strict?: boolean;
	/** SPICE export: include the model cards a simulator needs. On unless set to false. */
	readonly models?: boolean;
	/** SPICE export: write for LTspice instead of ngspice. */
	readonly ltspice?: boolean;
	/** KiCad import: place the parts afresh instead of keeping the sheet's positions. */
	readonly arrange?: boolean;
}

export interface Conversion {
	readonly text: string;
	/** SPICE export: one `node PART.pin` pair per line. */
	readonly pins: string;
	/** Imports only: the crate compiled its result and found the same connections. */
	readonly verified: boolean;
	readonly warnings: readonly string[];
}

export type Convert = (
	operation: Operation,
	source: string,
	options?: ConversionOptions
) => Conversion;

export const MAX_INPUT_BYTES = 262_144;
const MAX_OUTPUT_BYTES = 2_000_000;

interface Exports {
	readonly memory: WebAssembly.Memory;
	input(size: number): number;
	run(operation: number, flags: number): number;
	length(): number;
}

/**
 * These releases of the crates stop at a voltage or current reference. A netlist has no place for one,
 * so its line is left blank and the numbers of the other lines stay the same.
 */
const withoutReferences = (source: string) => {
	const stripped = source.replace(
		/^[ \t]*(?:voltage[ \t]+(?:"[^"\r\n]*"[ \t]+)?across|current[ \t]+(?:"[^"\r\n]*"[ \t]+)?along)[ \t]+[^\r\n]*/gm,
		''
	);
	return stripped.length || !source.length ? stripped : '\n';
};

export function adapter(module: WebAssembly.Module): Convert {
	if (WebAssembly.Module.imports(module).length) throw new Error('Unexpected converter imports');
	const api = new WebAssembly.Instance(module).exports as unknown as Exports;
	const decoder = new TextDecoder('utf-8', { fatal: true });
	return (operation, source, { strict, models = true, ltspice, arrange } = {}) => {
		const bytes = new TextEncoder().encode(
			operation.startsWith('to-') ? withoutReferences(source) : source
		);
		const at =
			bytes.length && bytes.length <= MAX_INPUT_BYTES ? api.input(bytes.length) : undefined;
		if (!at) throw new Error('A file to convert must hold between 1 byte and 256 KB of text.');
		new Uint8Array(api.memory.buffer, at, bytes.length).set(bytes);
		const flags = Number(!!strict) | (models ? 0 : 2) | (ltspice ? 4 : 0) | (arrange ? 8 : 0);
		const out = api.run(OPERATIONS.indexOf(operation), flags);
		const size = api.length();
		if (!out || !size || size > MAX_OUTPUT_BYTES) throw new Error('The result is too large.');
		const view = new DataView(api.memory.buffer, out, size);
		const fields: string[] = [];
		for (let i = 0; i < size;) {
			const length = i + 4 > size ? size : view.getUint32(i, true);
			i += 4;
			if (length > size - i) throw new Error('The converter returned a damaged result.');
			fields.push(decoder.decode(new Uint8Array(view.buffer, out + i, length)));
			i += length;
		}
		const [text, details = '', ...warnings] = fields;
		if (!text) throw new Error(details || 'The converter returned nothing.');
		return {
			text,
			pins: operation === 'to-spice' ? details : '',
			verified: details === 'true',
			warnings
		};
	};
}
