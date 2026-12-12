import { expect, it } from 'vitest';
import { compileSchematic, buildNetlist } from '@schemd/core';
import { readCircuitikz } from './circuitikz';
const tex = String.raw`\begin{circuitikz}
 \draw (0,0) to[V=5V] (0,2)
 to[R=10k] (3,2) to[C=1nF] (3,0) -- (0,0);
\end{circuitikz}`;
it('converts shared coordinates and wire paths and locates each source span', () => {
	const result = readCircuitikz(tex);
	const drawing = compileSchematic(result.source, { bounds: 'auto', title: result.fence.title });
	const netlist = buildNetlist(drawing.document);
	expect(netlist.nets).toHaveLength(3);
	expect(netlist.edges).toHaveLength(3);
	const row = result.sourceMap[1]!;
	expect(tex.split('\n')[row.line - 1]?.slice(row.column - 1, row.endColumn - 1)).toBe(
		'to[R=10k] (3,2)'
	);
	expect(result.source.split('\n')[row.schemdLine - 1]).toContain('resistor:R1');
});
it('rejects unknown circuit elements and trailing TeX', () => {
	expect(() => readCircuitikz(tex.replace('R=10k', 'unknown'))).toThrow(/line 3/);
	expect(() => readCircuitikz(tex + ' extra')).toThrow();
});
