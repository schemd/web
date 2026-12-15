import { resolve } from 'node:path';
import ts from 'typescript';
import { expect, test } from 'vitest';
import { guides } from './guides.server';

// Validate exactly what visitors copy. Each example is an isolated module so an
// undeclared variable in one example cannot be supplied by a different card.
test('package examples type-check independently against the installed public APIs', () => {
	const examples = new Map<string, string>();
	for (const [slug, guide] of guides) {
		if (slug === 'mcp') continue; // MCP examples are client configuration and shell commands.
		for (const entry of guide.apiDocs) {
			examples.set(resolve('guide-' + slug + '-' + entry.id + '.mts'), entry.example);
		}
		for (const layout of guide.layouts ?? []) {
			examples.set(resolve('guide-' + slug + '-' + layout.id + '.mts'), layout.code);
		}
	}
	expect(examples.size).toBeGreaterThan(0);
	const options: ts.CompilerOptions = {
		target: ts.ScriptTarget.ESNext,
		module: ts.ModuleKind.NodeNext,
		strict: true,
		skipLibCheck: true,
		noEmit: true,
		types: []
	};
	const host = ts.createCompilerHost(options);
	const read = host.readFile.bind(host);
	host.readFile = (path) => examples.get(path) ?? read(path);
	const program = ts.createProgram([...examples.keys()], options, host);
	expect(ts.formatDiagnostics(ts.getPreEmitDiagnostics(program), host)).toBe('');
});
