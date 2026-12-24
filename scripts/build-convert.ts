/**
 * Build the browser module for schemd-spice and schemd-kicad from their crates.io releases.
 *
 * Needs a Rust toolchain with the `wasm32-unknown-unknown` target. The site itself does not: the
 * module is committed, and `src/lib/convert/convert.test.ts` runs it in every test run.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const dir = 'integrations/convert';
execFileSync('cargo', ['build', '--locked', '--release', '--target', 'wasm32-unknown-unknown'], {
	cwd: dir,
	stdio: 'inherit',
	env: { ...process.env, RUSTFLAGS: '-C link-arg=--max-memory=67108864' }
});
const built = dir + '/target/wasm32-unknown-unknown/release/schemd_convert_browser.wasm';
const bytes = readFileSync(built);
const lock = readFileSync(dir + '/Cargo.lock', 'utf8');
const crates = Object.fromEntries(
	['schemd-core', 'schemd-spice', 'schemd-kicad'].map((name) => {
		const found = new RegExp(`name = "${name}"\\nversion = "([^"]+)"\\nsource = "registry`).exec(
			lock
		);
		if (!found) throw new Error(name + ' must come from crates.io');
		return [name, found[1]];
	})
);
copyFileSync(built, 'src/lib/convert/convert.wasm');
writeFileSync(
	'src/lib/convert/module.json',
	JSON.stringify(
		{ crates, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') },
		null,
		'\t'
	) + '\n'
);
console.log(crates, bytes.length, 'bytes,', gzipSync(bytes).length, 'gzipped');
