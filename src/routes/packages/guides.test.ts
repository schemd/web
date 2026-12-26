import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';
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

// The declared members of each type are compared as text, so a changed field fails here too.
test('the API reference describes every export of the installed packages', () => {
	for (const [slug, guide] of guides) {
		const folder = `node_modules/@schemd/${slug}/dist/`;
		const declared = ts.createSourceFile(
			slug,
			readFileSync(folder + (slug === 'circuitikz' ? 'types' : 'index') + '.d.ts', 'utf8'),
			ts.ScriptTarget.Latest,
			true
		);
		const printer = ts.createPrinter({ removeComments: true });
		const plain = (node: ts.Node, file: ts.SourceFile) =>
			printer
				.printNode(ts.EmitHint.Unspecified, node, file)
				.replace(/^(?:export |declare )+/, '')
				.replaceAll('"', "'")
				.replace(/[\s;]+/g, ' ');
		const signatures = guide.apiDocs.map(({ signature }) => signature).join('\n');
		const described = ts.createSourceFile(slug, signatures, ts.ScriptTarget.Latest, true);
		const interfaces = new Map(
			described.statements
				.filter(ts.isInterfaceDeclaration)
				.map((node) => [node.name.text, plain(node, described)])
		);
		for (const node of declared.statements) {
			if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.length) continue;
			const names = ts.isVariableStatement(node)
				? node.declarationList.declarations.map(({ name }) => name.getText(declared))
				: 'name' in node
					? [(node as ts.DeclarationStatement).name!.getText(declared)]
					: [];
			for (const name of names) {
				if (name === 'SCHEMATIC_STANDARDS') continue; // Declared, but not exported.
				expect(signatures, `${slug}: ${name}`).toMatch(new RegExp(`\\b${name}\\b`));
				if (ts.isInterfaceDeclaration(node) && interfaces.has(name))
					expect(interfaces.get(name), name).toBe(plain(node, declared));
			}
		}
	}
});
