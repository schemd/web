/** Record the hash of what the Rust browser module writes for each example circuit. */
import { writeFileSync } from 'node:fs';
import { CIRCUITS } from '../src/lib/circuits.ts';
import { nativeTools, sha256 } from '../src/lib/packages/native.ts';
import { prepare } from '../src/lib/packages/run.ts';

const tools = await nativeTools();
const hashes: Record<string, { svg: string; snapshot: string }> = {};
for (const circuit of CIRCUITS) {
	const { source, fence } = await prepare(circuit, tools);
	const { svg, snapshot } = tools.rust(source, fence);
	hashes[circuit.id] = { svg: sha256(svg), snapshot: sha256(snapshot) };
}
writeFileSync('src/lib/server/rust-hashes.json', JSON.stringify(hashes, null, '\t') + '\n');
console.log('Recorded', Object.keys(hashes).length, 'circuits');
