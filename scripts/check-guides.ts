/**
 * Run the examples in the package guides, and the Rust ones of the API references, against the
 * installed releases.
 *
 * A page is one folder: every fence that names a file is written there, and the code runs there in
 * page order. These directives stand directly before a fence:
 *
 *   <!-- schemd-file: circuit.cir -->   the fence is saved under this name before anything runs
 *   <!-- schemd-output -->              the fence is what the example above it prints
 *   <!-- schemd-run -->                 run the shell fence with the installed tools
 *   <!-- schemd-run: schemd-spice -->   install this crate's CLI before running the shell fence
 *   <!-- schemd-typecheck -->           the TypeScript fence is checked but not run
 *
 * TypeScript and Rust fences are whole programs and always run. A program can use only the packages
 * that its page, or the first page of its package, tells the reader to install. The crates come from
 * crates.io. A machine without cargo skips them, except in CI.
 *
 *   bun scripts/check-guides.ts [--update] [json …]   --update writes down what the examples print
 */
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join, resolve } from 'node:path';
import ts from 'typescript';
import engines from '../src/lib/compilers/browser-snapshot.json';
import converter from '../src/lib/convert/module.json';
import { CRATE_DOCS } from '../src/routes/packages/crates.server.ts';
import { describedNames, publicNames } from './rust-api.ts';

const GUIDES = 'src/lib/content/packages';
const FENCE =
	/(?:<!-- schemd-(file|output|run|typecheck)(?:: ([^>]*?))? -->\s*)?^```(\w+)[^\n]*\n([\s\S]*?)^```$/gm;
const update = process.argv.includes('--update');
const only = process.argv.slice(2).filter((name) => !name.startsWith('--'));
/* Node.js strips types only outside node_modules, and packages resolve from any folder here. */
const root = resolve('.svelte-kit/guides');
/* The converter is built with the schemd-core that its two crates require, which can be older. */
const crates = {
	...converter.crates,
	'schemd-core': engines.find(({ language }) => language === 'Rust')!.version
};

interface Step {
	readonly id: string;
	readonly language: string;
	readonly code: string;
	readonly checkOnly: boolean;
	readonly cli?: string;
	output?: string;
}
interface Page {
	readonly id: string;
	readonly file: string;
	readonly files: Record<string, string>;
	readonly steps: Step[];
	/** What the page tells the reader to install, such as `schemd-spice@0.2.0`. */
	readonly installs: string[];
}

/** Every page in English at the newest line of its package. Translations repeat its fences. */
const pages: Page[] = readdirSync(GUIDES)
	.filter((name) => !/^(?:\.|es$|de$|fr$)/.test(name) && (!only.length || only.includes(name)))
	.flatMap((library) => {
		const line = readdirSync(join(GUIDES, library))
			.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
			.at(-1)!;
		const guides = readdirSync(join(GUIDES, library, line)).map((name) =>
			read(`${library}/${line}/${name.replace(/\.md$/, '')}`, join(GUIDES, library, line, name))
		);
		const first = guides.find(({ id }) => /\/(?:getting-started|setup)$/.test(id))!;
		for (const page of guides) if (page !== first) page.installs.push(...first.installs);
		return guides;
	});

function read(id: string, file: string): Page {
	const text = readFileSync(file, 'utf8');
	const installs = [...text.matchAll(/^(?:cargo add|npm install) (.+)$/gm)].flatMap(([, names]) =>
		names!.split(' ').filter((name) => !name.startsWith('--'))
	);
	const page: Page = { id, file, files: {}, steps: [], installs };
	for (const [, directive, name, language, code] of text.matchAll(FENCE)) {
		if (directive === 'file') page.files[name!] = code!;
		else if (directive === 'output') {
			const last = page.steps.at(-1);
			if (!last || last.output !== undefined) throw new Error(`${id}: output with no example`);
			last.output = code!;
		} else if (language === 'ts' || language === 'rust' || directive === 'run') {
			const cli = directive === 'run' ? name : undefined;
			if (cli && !Object.hasOwn(crates, cli)) throw new Error(`${id}: unknown CLI crate ${cli}`);
			page.steps.push({
				id: `${id} ${page.steps.length + 1}`,
				language: language!,
				code: code!,
				cli,
				checkOnly: directive === 'typecheck'
			});
		}
	}
	return page;
}

/** The types that `schemd-spice` and `schemd-kicad` re-export from `schemd-core`. */
const PASSED = /^(?:SchematicAst|Standard)\b/;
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
for (const { id, steps, installs } of pages)
	for (const { code } of steps.filter(({ language }) => language === 'ts'))
		for (const { fileName: name } of ts.preProcessFile(code).importedFiles)
			if (!name.startsWith('node:') && !installs.some((it) => (name + '/').startsWith(it + '/')))
				failures.push(`${id} imports ${name}, and the guides do not say to install it.`);

const crateOf = (slug: string) => (slug === 'core-rs' ? 'schemd-core' : 'schemd-' + slug);
const references = Object.entries(CRATE_DOCS)
	.filter(([slug]) => !only.length || only.includes(slug === 'core-rs' ? 'rust' : slug))
	.flatMap(([slug, docs]) =>
		docs.map(({ id, example }) => ({ id: `api ${slug} ${id}`, code: example }))
	);
/* One Cargo package for each page, and one for each API reference. */
const projects = [
	...Object.keys(CRATE_DOCS).map((slug) => ({
		id: `api ${slug}`,
		installs: [`${crateOf(slug)}@${crates[crateOf(slug) as keyof typeof crates]}`],
		programs: references.filter(({ id }) => id.startsWith(`api ${slug} `))
	})),
	...pages.map(({ id, installs, steps }) => ({
		id,
		installs,
		programs: steps.filter(({ language }) => language === 'rust')
	}))
].filter(({ programs }) => programs.length);
const tools = new Set(pages.flatMap(({ steps }) => steps.map(({ cli }) => cli).filter(Boolean)));
const native = projects.length > 0 || tools.size > 0;
const cargo = native && !spawnSync('cargo', ['--version']).error;
if (native && !cargo && process.env.CI) throw new Error('The Rust guides need cargo in CI.');
if (cargo) {
	const workspace = join(root, 'project');
	const target = { CARGO_TARGET_DIR: join(root, 'target') };
	const options = {
		cwd: workspace,
		stdio: 'inherit',
		env: { ...process.env, ...target, RUSTFLAGS: '-D warnings' }
	} as const;
	for (const name of ['src', 'members'])
		rmSync(join(workspace, name), { recursive: true, force: true });
	for (const { id, installs, programs } of projects) {
		const member = join(workspace, 'members', fileName(id));
		mkdirSync(join(member, 'src/bin'), { recursive: true });
		writeFileSync(
			join(member, 'Cargo.toml'),
			`[package]\nname = "${fileName(id)}"\nversion = "0.0.0"\nedition = "2024"\n\n[dependencies]\n` +
				[...new Set(installs)].map((it) => it.replace(/(.+)@(.+)/, '$1 = "=$2"\n')).join('')
		);
		for (const { id, code } of programs)
			writeFileSync(join(member, `src/bin/${fileName(id)}.rs`), code);
	}
	if (projects.length) {
		writeFileSync(
			join(workspace, 'Cargo.toml'),
			'[workspace]\nmembers = ["members/*"]\nresolver = "3"\n'
		);
		execFileSync('cargo', ['build', '--quiet', '--workspace', '--bins'], options);
	}
	/* The API reference of a crate and the crate declare the same names. */
	for (const [slug, docs] of Object.entries(CRATE_DOCS)) {
		const crate = crateOf(slug);
		if (!references.some(({ id }) => id.startsWith(`api ${slug} `))) continue;
		const spec = `${crate}@${crates[crate as keyof typeof crates]}`;
		execFileSync('cargo', ['doc', '--quiet', '--no-deps', '-p', spec], options);
		const exported = publicNames(join(root, 'target/doc', crate.replace('-', '_')));
		/* A type of schemd-core that another crate passes on is described with schemd-core. */
		const passed = slug === 'core-rs' ? [] : describedNames(CRATE_DOCS['core-rs']!);
		const described = describedNames(docs);
		for (const name of exported)
			if (!described.includes(name) && !(passed.includes(name) && PASSED.test(name)))
				failures.push(`${crate} makes ${name} public, and its API reference does not declare it.`);
		for (const name of described)
			if (!exported.includes(name))
				failures.push(`The API reference of ${crate} declares ${name}, which is not public.`);
	}
	/* The programs that the shell examples call. */
	for (const [crate, version] of Object.entries(crates)) {
		if (!tools.has(crate)) continue;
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
		const { id, language, code, output, checkOnly, cli } = step;
		if (checkOnly || (!cargo && (language === 'rust' || cli))) continue;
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
