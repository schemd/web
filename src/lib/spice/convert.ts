export interface Conversion {
	text: string;
	pinMap: string;
	verified: boolean;
	warnings: string[];
}
export interface Settings {
	reverse: boolean;
	strict: boolean;
	models: boolean;
	lt: boolean;
}
export function adapter(module: WebAssembly.Module) {
	if (WebAssembly.Module.imports(module).length) throw Error('Unexpected SPICE imports');
	const api = new WebAssembly.Instance(module).exports as unknown as {
		input: (size: number) => number;
		run: (flags: number) => number;
		memory: WebAssembly.Memory;
		length: () => number;
	};
	const decode = new TextDecoder('utf-8', { fatal: true });
	return (source: string, { reverse, strict, models, lt }: Settings): Conversion => {
		const bytes = new TextEncoder().encode(source);
		if (!bytes.length || bytes.length > 65536 || source.split('\n').length > 1024)
			throw Error('Enter between 1 and 65,536 bytes in at most 1,024 lines.');
		const ptr = api.input(bytes.length);
		if (!ptr) throw Error('Enter between 1 and 65,536 bytes in at most 1,024 lines.');
		new Uint8Array(api.memory.buffer, ptr, bytes.length).set(bytes);
		const out = api.run(+reverse + 2 * +strict + 4 * +!models + 8 * +lt),
			size = api.length();
		if (!out || !size || size > 2_000_004) throw Error('Conversion exceeded the output limit.');
		const view = new DataView(api.memory.buffer, out, size);
		const fields: string[] = [];
		for (let i = 0; i < size;) {
			if (i + 4 > size) throw Error('Truncated result');
			const n = view.getUint32(i, true);
			i += 4;
			if (n > size - i) throw Error('Truncated result');
			fields.push(decode.decode(new Uint8Array(view.buffer, out + i, n)));
			i += n;
		}
		const [text, info, ...warnings] = fields;
		if (!text || info === undefined) throw Error(info || 'No conversion result.');
		return { text, pinMap: reverse ? '' : info, verified: reverse && info === 'true', warnings };
	};
}
