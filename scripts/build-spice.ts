import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { adapter } from '../src/lib/spice/convert';

const dir = 'integrations/spice';
execFileSync('cargo', ['build', '--offline', '--release', '--target', 'wasm32-unknown-unknown'], {
	cwd: dir,
	stdio: 'inherit',
	env: { ...process.env, RUSTFLAGS: '-C link-arg=--max-memory=67108864' }
});
const bytes = readFileSync(
	dir + '/target/wasm32-unknown-unknown/release/schemd_spice_browser.wasm'
);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const convert = adapter(new WebAssembly.Module(Uint8Array.from(bytes)));
const opts = { reverse: false, strict: true, lt: false, models: true };
const example = (id: string, title: string, part: string, value: string, second: string) => {
	const [kind, name] = part.split(':');
	const source = String.raw`source:V1 "5 V" at (90, 160) #blue [type=voltage-dc orientation=up label-pos=left]
resistor:R1 "${value}" at (250, 80) #amber
${kind}:${name} "${second}" at (410, 160) #cyan [orientation=down label-pos=right]
junction:J1 at (250, 248) #slate [labels=none]
ground:G1 at (250, 316) #slate [labels=none]

V1.positive -> R1.in #amber [ortho net=vin]
R1.out -> ${name}.in #cyan [ortho net=vout]
${name}.out -> J1.node #slate [ortho]
V1.negative -> J1.node #slate [ortho]
J1.node -> G1.in #slate`;
	const out = convert(source, opts);
	const imported = convert(out.text, { ...opts, reverse: true });
	if (!imported.verified) throw Error('Topology not verified');
	return {
		id,
		title,
		source,
		deck: out.text,
		pinMap: out.pinMap,
		imported: imported.text,
		verified: imported.verified
	};
};
const cases = [
	example('rc', 'RC low-pass filter', 'capacitor:C1', '10 k\\Omega', '100 nF'),
	example('divider', 'Voltage divider', 'resistor:R2', '4k7', '1 k\\Omega'),
	example('rl', 'RL network', 'inductor:L1', '220 \\Omega', '4.7 mH')
];
mkdirSync('static/compilers/local', { recursive: true });
writeFileSync('static/compilers/local/' + sha256 + '.wasm', bytes);
writeFileSync(
	'src/lib/spice/spice-local.json',
	JSON.stringify({ sha256, bytes: bytes.length }) + '\n'
);
if (process.argv.includes('--examples'))
	writeFileSync('src/lib/server/spice-examples.json', JSON.stringify(cases, null, '\t') + '\n');
console.log('Local SPICE module verified', bytes.length, sha256);
