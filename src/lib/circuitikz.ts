/** A deliberately small, non-executing reader for coordinate-based paths.
 * Reject the entire document on unknown syntax instead of dropping circuitry. */
const parts = {
	R: ['resistor', 'amber', 'in', 'out'],
	C: ['capacitor', 'cyan', 'in', 'out'],
	L: ['inductor', 'purple', 'in', 'out'],
	D: ['diode', 'rose', 'anode', 'cathode'],
	V: ['source', 'blue', 'negative', 'positive']
} as const;
export function readCircuitikz(tex: string) {
	if (tex.length > 131072) throw new Error('Input exceeds the playground limit.');
	const text = tex.replace(/%[^\r\n]*/g, (match) => ' '.repeat(match.length));
	let offset = 0;
	function take(pattern: RegExp) {
		pattern.lastIndex = offset;
		const match = pattern.exec(text);
		if (match) offset = pattern.lastIndex;
		return match;
	}
	function fail(): never {
		throw new Error(
			'Unsupported CircuiTikZ at line ' +
				text.slice(0, offset).split('\n').length +
				'. Use numeric coordinates, to[R], to[C], to[L], to[D], to[V] or short wires.'
		);
	}
	const nodes = new Map<string, { x: number; y: number; pins: string[] }>();
	function point() {
		const m = take(/\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/y);
		if (!m) fail();
		const x = Number(m[1]),
			y = Number(m[2]),
			key = x + ',' + y;
		if (!nodes.has(key)) nodes.set(key, { x, y, pins: [] });
		return nodes.get(key)!;
	}
	const declarations: string[] = [],
		connections: string[] = [];
	const sourceMap: { line: number; column: number; endColumn: number; schemdLine: number }[] = [];
	const counts = new Map<string, number>();
	function id(prefix: string) {
		const n = (counts.get(prefix) ?? 0) + 1;
		counts.set(prefix, n);
		return prefix + n;
	}
	function add(line: string, start: number) {
		if (declarations.length >= 1024) fail();
		declarations.push(line);
		const before = text.slice(0, start),
			column = start - before.lastIndexOf('\n');
		sourceMap.push({
			line: before.split('\n').length,
			column,
			endColumn: column + text.slice(start, offset).split('\n')[0]!.length,
			schemdLine: declarations.length
		});
	}
	if (!take(/\s*\\begin\s*\{circuitikz\}/y)) fail();
	let segments = 0;
	while (take(/\s*\\draw\b/y)) {
		let a = point();
		while (!take(/\s*;/y)) {
			if (++segments > 4096) fail();
			take(/\s*/y);
			const start = offset;
			if (take(/node\s*\[ground\]\s*\{\}/y)) {
				const name = id('G');
				add('ground:' + name + ' #slate', start);
				a.pins.push(name + '.in');
				continue;
			}
			const m = take(/(?:--|to\s*\[\s*(short|[RCLDV])\s*(?:=\s*([^\]"\r\n,]+))?\])/y);
			if (!m) fail();
			const b = point(),
				kind = m[1];
			if (a === b) fail();
			if (!kind || kind === 'short') {
				if (m[2]) fail();
				// Merge equipotential coordinates, including earlier branches.
				if (a.pins !== b.pins) {
					const prior = b.pins;
					a.pins.push(...prior);
					for (const node of nodes.values()) if (node.pins === prior) node.pins = a.pins;
				}
			} else {
				const [type, color, left, right] = parts[kind as keyof typeof parts];
				const name = id(kind),
					label = (m[2]?.trim() || name).replace(/^\$(.*)\$$/, '$1');
				const direction = a.x === b.x ? (a.y > b.y ? 'down' : 'up') : a.x < b.x ? 'right' : 'left';
				add(
					type +
						':' +
						name +
						' "' +
						label +
						'" #' +
						color +
						' [' +
						(kind === 'V' ? 'type=voltage-dc ' : '') +
						'orientation=' +
						direction +
						']',
					start
				);
				a.pins.push(name + '.' + left);
				b.pins.push(name + '.' + right);
			}
			a = b;
		}
	}
	if (!take(/\s*\\end\s*\{circuitikz\}\s*$/y) || !declarations.length) fail();
	for (const pins of new Set([...nodes.values()].map((n) => n.pins))) {
		if (!pins.length) fail();
		if (pins.length < 2) continue;
		const hub = pins[0]!;
		for (const pin of pins.slice(1)) connections.push(hub + ' -> ' + pin + ' #slate [ortho]');
	}
	return {
		ok: true,
		source: [...declarations, ...connections].join('\n'),
		sourceMap,
		fence: { bounds: 'auto', title: 'CircuiTikZ' }
	};
}
