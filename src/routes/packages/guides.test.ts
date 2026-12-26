import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';
import { describedNames } from '../../../scripts/rust-api';
import { CRATE_DOCS } from './crates.server';
import { guides } from './guides.server';

// Validate exactly what visitors copy. Each example is an isolated module so an
// undeclared variable in one example cannot be supplied by a different card.
test('package examples type-check independently against the installed public APIs', () => {
	const examples = new Map<string, string>();
	for (const [slug, guide] of guides)
		for (const entry of guide.apiDocs)
			if (entry.example && (entry.exampleLanguage ?? entry.language ?? 'ts') === 'ts')
				examples.set(resolve('guide-' + slug + '-' + entry.id + '.mts'), entry.example);
	expect(examples.size).toBeGreaterThan(0);
	const options: ts.CompilerOptions = {
		target: ts.ScriptTarget.ESNext,
		module: ts.ModuleKind.NodeNext,
		strict: true,
		skipLibCheck: true,
		noEmit: true,
		types: ['node']
	};
	const host = ts.createCompilerHost(options);
	const read = host.readFile.bind(host);
	host.readFile = (path) => examples.get(path) ?? read(path);
	const program = ts.createProgram([...examples.keys()], options, host);
	expect(ts.formatDiagnostics(ts.getPreEmitDiagnostics(program), host)).toBe('');
});

/** What a package exports from its entry points, with re-exports followed to their declarations. */
function exported(slug: string): Map<string, ts.Declaration> {
	const folder = `node_modules/@schemd/${slug}/`;
	const manifest = JSON.parse(readFileSync(folder + 'package.json', 'utf8')) as {
		exports: Record<string, { types: string }>;
	};
	const entries = Object.values(manifest.exports).map(({ types }) => resolve(folder, types));
	const program = ts.createProgram(entries, {
		module: ts.ModuleKind.NodeNext,
		skipLibCheck: true,
		noEmit: true
	});
	const checker = program.getTypeChecker();
	return new Map(
		entries
			.map((entry) => checker.getSymbolAtLocation(program.getSourceFile(entry)!)!)
			.flatMap((module) => checker.getExportsOfModule(module))
			.map((symbol) => [
				symbol.name,
				(symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol)
					.declarations![0]!
			])
	);
}

/** What the signatures declare. A name that only stands in another signature is not described. */
function described(entries: readonly { readonly signature: string }[]) {
	const file = ts.createSourceFile(
		'reference.ts',
		entries.map(({ signature }) => signature).join('\n'),
		ts.ScriptTarget.Latest,
		true
	);
	return new Map(
		file.statements.flatMap((node): [string, ts.Node][] =>
			ts.isVariableStatement(node)
				? node.declarationList.declarations.map((item) => [item.name.getText(), item])
				: 'name' in node
					? [[(node as ts.DeclarationStatement).name!.getText(), node]]
					: []
		)
	);
}
const missing = (slug: string, entries: readonly { readonly signature: string }[]) => {
	const names = described(entries);
	return [...exported(slug).keys()].filter((name) => !names.has(name));
};
const printer = ts.createPrinter({ removeComments: true });
const plain = (node: ts.Node) =>
	printer
		.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile())
		.replace(/^(?:export |declare )+/, '')
		.replaceAll('"', "'")
		.replace(/[\s;]+/g, ' ');

// The declared members of each interface are compared as text, so a changed field fails here too.
test('the API reference describes every export of the installed packages', () => {
	for (const [slug, guide] of guides) {
		expect(missing(slug, guide.apiDocs), slug).toEqual([]);
		const names = described(guide.apiDocs);
		for (const [name, node] of exported(slug))
			if (ts.isInterfaceDeclaration(node))
				expect(plain(names.get(name)!), `${slug}: ${name}`).toBe(plain(node));
	}
});

test('the API reference check notices a re-exported function and a type that is only used', () => {
	const entries = guides.get('circuitikz')!.apiDocs;
	expect(
		missing(
			'circuitikz',
			entries.filter(({ name }) => name !== 'convertCircuitikz')
		)
	).toContain('convertCircuitikz');
	const used = entries.map(({ signature }) => ({
		signature: signature.replace('interface CircuitikzMapping', 'interface Renamed')
	}));
	expect(used.some(({ signature }) => /\bCircuitikzMapping\b/.test(signature))).toBe(true);
	expect(missing('circuitikz', used)).toContain('CircuitikzMapping');
});

// `scripts/check-guides.ts` compares these names with the crates, which needs cargo.
test('the names of a Rust reference come from its declarations, with the type of each method', () => {
	const entries = CRATE_DOCS['core-rs']!;
	const names = describedNames(entries);
	for (const name of [
		'compile',
		'Point',
		'Point::rotate',
		'Document::audit',
		'Component::typed_kind',
		'ComponentBuilder::aligned_x',
		'ComponentKind::ALL'
	])
		expect(names).toContain(name);
	expect(names).not.toContain('SchematicBuilder::aligned_x');
	/* The summary of the builder still names the method. */
	const without = entries.map((entry) => ({
		...entry,
		signature: entry.signature.replace('fn aligned_x', 'fn renamed')
	}));
	expect(describedNames(without)).not.toContain('ComponentBuilder::aligned_x');
});
