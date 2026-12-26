/**
 * Run the examples in the package guides, and the Rust ones of the API references, against the
 * installed releases.
 *
 * A page is one folder: every fence that names a file is written there, and the code runs there in
 * page order. These directives stand directly before a fence:
 *
 *   <!-- schemd-file: circuit.cir -->   the fence is saved under this name before anything runs
 *   <!-- schemd-output -->              the fence is what the example above it prints
 *   <!-- schemd-run -->                 the shell fence is run, with the crates' own programs
 *   <!-- schemd-typecheck -->           the TypeScript fence is checked but not run
 *
 * TypeScript and Rust fences are whole programs and always run. The crates come from crates.io at
 * the versions the site names. A machine without cargo skips them, except in CI.
 *
 *   bun scripts/check-guides.ts [--update] [json …]   --update writes down what the examples print
 */
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import ts from 'typescript';
import converter from '../src/lib/convert/module.json';
import { CRATE_DOCS } from '../src/routes/packages/crates.server.ts';

const GUIDES = 'src/lib/content/packages';
const FENCE =
	/(?:<!-- schemd-(file|output|run|typecheck)(?:: ([^>]*?))? -->\s*)?^```(\w+)[^\n]*\n([\s\S]*?)^```$/gm;
const update = process.argv.includes('--update');
const only = process.argv.slice(2).filter((name) => !name.startsWith('--'));
/* Node.js strips types only outside node_modules, and packages resolve from any folder here. */
const root = resolve('.svelte-kit/guides');
const { crates } = converter;

interface Step {
	readonly id: string;
	readonly language: string;
	readonly code: string;
	readonly checkOnly: boolean;
	output?: string;
}
interface Page {
	readonly id: string;
	readonly file: string;
	readonly files: Record<string, string>;
	readonly steps: Step[];
}

/** Every page in English at the newest line of its package. Translations repeat its fences. */
const pages: Page[] = readdirSync(GUIDES)
	.filter((name) => !/^(?:\.|es$|de$|fr$)/.test(name) && (!only.length || only.includes(name)))
	.flatMap((library) => {
		const line = readdirSync(join(GUIDES, library))
			.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
			.at(-1)!;
		return readdirSync(join(GUIDES, library, line)).map((name) =>
			read(`${library}/${line}/${name.replace(/\.md$/, '')}`, join(GUIDES, library, line, name))
		);
	});

function read(id: string, file: string): Page {
	const page: Page = { id, file, files: {}, steps: [] };
	for (const [, directive, name, language, code] of readFileSync(file, 'utf8').matchAll(FENCE)) {
		if (directive === 'file') page.files[name!] = code!;
		else if (directive === 'output') {
			const last = page.steps.at(-1);
			if (!last || last.output !== undefined) throw new Error(`${id}: output with no example`);
			last.output = code!;
		} else if (language === 'ts' || language === 'rust' || directive === 'run')
			page.steps.push({
				id: `${id} ${page.steps.length + 1}`,
				language: language!,
				code: code!,
				checkOnly: directive === 'typecheck'
			});
	}
	return page;
}

/** What `lib.rs` declares or re-exports, with the contents of modules it re-exports whole. */
function exportedNames(sources: string): string[] {
	const own = (text: string) =>
		[...text.matchAll(/^pub (?:const )?(?:fn|struct|enum|const|trait|type) (\w+)/gm)].map(
			([, n]) => n!
		);
	const library = readFileSync(join(sources, 'lib.rs'), 'utf8');
	return [
		...own(library),
		...[...library.matchAll(/^pub use ([^;]+);/gm)].flatMap(([, path]) => {
			const [module, rest] = path!.split(/::([\s\S]*)/) as [string, string];
			const file = join(sources, module + '.rs');
			/* A type of schemd-core that another crate passes on is described with schemd-core. */
			if (!existsSync(file)) return [];
			return rest === '*' ? own(readFileSync(file, 'utf8')) : (rest.match(/\w+/g) ?? []);
		}),
		...[...library.matchAll(/^pub mod (\w+);/gm)].flatMap(([, module]) =>
			own(readFileSync(join(sources, module + '.rs'), 'utf8'))
		)
	];
}

const fileName = (id: string) => id.replaceAll(/[^a-zA-Z0-9]+/g, '_').toLowerCase();
const failures: string[] = [];

/* ---------- Compile ---------- */
const modules = new Map(
	pages.flatMap(({ steps }) =>
		steps
			.filter(({ language }) => language === 'ts')
			.map(({ id, code }) => [resolve(`guide-${fileName(id)}.mts`), code] as const)
	)
);
const options: ts.CompilerOptions = {
	target: ts.ScriptTarget.ESNext,
	module: ts.ModuleKind.NodeNext,
	strict: true,
	skipLibCheck: true,
	noEmit: true,
	types: ['node']
};
const host = ts.createCompilerHost(options);
const [readFile, fileExists] = [host.readFile.bind(host), host.fileExists.bind(host)];
host.readFile = (path) => modules.get(path) ?? readFile(path);
host.fileExists = (path) => modules.has(path) || fileExists(path);
const problems = ts.getPreEmitDiagnostics(ts.createProgram([...modules.keys()], options, host));
if (problems.length) failures.push(ts.formatDiagnostics(problems, host));

const references = Object.entries(CRATE_DOCS)
	.filter(([slug]) => !only.length || only.includes(slug === 'core-rs' ? 'rust' : slug))
	.flatMap(([slug, docs]) =>
		docs.map(({ id, example }) => ({ id: `api ${slug} ${id}`, code: example }))
	);
const programs = [
	...references,
	...pages.flatMap(({ steps }) => steps.filter(({ language }) => language === 'rust'))
];
const native = programs.length || pages.some(({ steps }) => steps.some((s) => s.language === 'sh'));
const cargo = native && !spawnSync('cargo', ['--version']).error;
if (native && !cargo && process.env.CI) throw new Error('The Rust guides need cargo in CI.');
if (cargo) {
	const project = join(root, 'project');
	const target = { CARGO_TARGET_DIR: join(root, 'target') };
	rmSync(join(project, 'src'), { recursive: true, force: true });
	mkdirSync(join(project, 'src/bin'), { recursive: true });
	writeFileSync(
		join(project, 'Cargo.toml'),
		'[package]\nname = "schemd-guides"\nversion = "0.0.0"\nedition = "2024"\n\n[workspace]\n\n[dependencies]\n' +
			Object.entries(crates)
				.map(([crate, version]) => `${crate} = "=${version}"\n`)
				.join('')
	);
	for (const { id, code } of programs)
		writeFileSync(join(project, `src/bin/${fileName(id)}.rs`), code);
	if (programs.length)
		execFileSync('cargo', ['build', '--quiet', '--bins'], {
			cwd: project,
			stdio: 'inherit',
			env: { ...process.env, ...target, RUSTFLAGS: '-D warnings' }
		});
	/* Every name a crate exports stands in its API reference. */
	const metadata = JSON.parse(
		execFileSync('cargo', ['metadata', '--format-version', '1'], {
			cwd: project,
			encoding: 'utf8',
			maxBuffer: 1 << 26
		})
	) as { packages: { name: string; manifest_path: string }[] };
	for (const [slug, docs] of Object.entries(CRATE_DOCS)) {
		const crate = slug === 'core-rs' ? 'schemd-core' : 'schemd-' + slug;
		const sources = join(
			dirname(metadata.packages.find(({ name }) => name === crate)!.manifest_path),
			'src'
		);
		const said = docs.map(({ signature }) => signature).join('\n');
		for (const name of exportedNames(sources))
			if (!new RegExp(`\\b${name}\\b`).test(said))
				failures.push(`${crate} exports ${name}, and its API reference does not mention it.`);
	}
	/* The programs that the shell examples call. */
	for (const [crate, version] of Object.entries(crates)) {
		const tool = join(root, 'tools/bin', crate === 'schemd-core' ? 'schemd' : crate);
		if (
			spawnSync(tool, ['--version'], { encoding: 'utf8' })
				.stdout?.trim()
				.endsWith(' ' + version)
		)
			continue;
		const from = ['--version', '=' + version, '--features', 'cli', '--root', join(root, 'tools')];
		execFileSync('cargo', ['install', '--quiet', '--locked', crate, ...from], {
			stdio: ['ignore', 'ignore', 'inherit'],
			env: { ...process.env, ...target }
		});
	}
}

/* ---------- Run ---------- */
const PATH = join(root, 'tools/bin') + delimiter + process.env.PATH;
let ran = 0;
function execute(command: string, args: string[], cwd: string) {
	ran += 1;
	return new Promise<{ text: string; status: number }>((done) => {
		const options = { cwd, env: { ...process.env, PATH, NO_COLOR: '1' }, timeout: 60_000 };
		execFile(command, args, options, (error, stdout, stderr) =>
			done({ text: stdout + stderr, status: error ? 1 : 0 })
		);
	});
}
/** Pages are independent, so several run at once. The steps of one page keep their order. */
async function each<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
	const waiting = [...items];
	const workers = Math.max(1, Math.min(8, availableParallelism() - 2));
	await Promise.all(
		Array.from({ length: workers }, async () => {
			for (let item = waiting.shift(); item; item = waiting.shift()) await work(item);
		})
	);
}
await each(pages, async (page) => {
	const directory = join(root, 'pages', page.id);
	rmSync(directory, { recursive: true, force: true });
	mkdirSync(directory, { recursive: true });
	for (const [name, text] of Object.entries(page.files)) writeFileSync(join(directory, name), text);
	const printed = new Map<Step, string>();
	for (const step of page.steps) {
		const { id, language, code, output, checkOnly } = step;
		if (checkOnly || (language !== 'ts' && !cargo)) continue;
		const module = fileName(id) + '.mts';
		if (language === 'ts') writeFileSync(join(directory, module), code);
		const { text, status } = await (language === 'ts'
			? execute('node', [module], directory)
			: language === 'rust'
				? execute(join(root, 'target/debug', fileName(id)), [], directory)
				: execute('sh', ['-c', 'exec 2>&1\n' + code], directory));
		/* A shell example may show a refusal, and then its output says so. */
		if (status !== 0 && (language !== 'sh' || output === undefined))
			failures.push(`${id} failed:\n${text}`);
		else if (output !== undefined && text !== output) {
			printed.set(step, text);
			if (!update) failures.push(`${id} printed:\n${text}\nThe guide says:\n${output}`);
		}
	}
	if (update && printed.size) {
		let step = -1;
		const next = readFileSync(page.file, 'utf8').replace(
			FENCE,
			(whole, directive, _name, language) => {
				if (directive !== 'output') {
					if (directive !== 'file' && (/^(?:ts|rust)$/.test(language) || directive === 'run'))
						step += 1;
					return whole;
				}
				const text = printed.get(page.steps[step]!);
				if (text === undefined) return whole;
				return whole.replace(
					/(^```[^\n]*\n)[\s\S]*(^```$)/m,
					(_, open, close) => open + text + close
				);
			}
		);
		writeFileSync(page.file, next);
	}
});
if (cargo)
	await each(references, async ({ id }) => {
		const { text, status } = await execute(join(root, 'target/debug', fileName(id)), [], root);
		if (status !== 0) failures.push(`${id} failed:\n${text}`);
	});

if (failures.length) {
	console.error(failures.join('\n\n'));
	process.exit(1);
}
console.info(
	`${ran} examples in ${pages.length} package guides run${native && !cargo ? ', without the Rust ones: cargo is not installed' : ''}.`
);
