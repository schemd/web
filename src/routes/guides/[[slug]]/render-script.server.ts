import type { Notation } from '#lib/circuits.ts';
export function renderScript(from: Notation, title: string) {
	const options =
		from === 'tex' ? '...result.fence,' : `title: ${JSON.stringify(title)},\n  bounds: 'auto',`;
	const read =
		from === 'tex'
			? `import { convertCircuitikz } from '@schemd/circuitikz';
const result = convertCircuitikz(readFileSync('diagram.tex', 'utf8'), { title: ${JSON.stringify(title)} });
if (!result.ok || !result.source || !result.fence) throw new Error(JSON.stringify(result.diagnostics));
const source = result.source;`
			: from === 'json'
				? `import { jsonToSchemd } from '@schemd/json';
const result = jsonToSchemd(JSON.parse(readFileSync('diagram.json', 'utf8')));
if (!result.ok) throw new Error(JSON.stringify(result.issues));
const source = result.source;`
				: "const source = readFileSync('diagram.schemd', 'utf8');";
	return `import { readFileSync, writeFileSync } from 'node:fs';
import { compileSchematic } from '@schemd/core';
${read}

const { svg } = compileSchematic(source, {
  ${options}
  mode: 'embedded-css',
  standalone: true
});
writeFileSync('diagram.svg', svg);`;
}
