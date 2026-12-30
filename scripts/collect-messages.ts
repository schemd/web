/** Rebuild the English message inventory and its route sections after editing interface copy. */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import ts from 'typescript';
import { format } from 'prettier';
import prettierConfig from '../prettier.config.js';
import { SCHEMATIC_RULES } from '@schemd/core';
import { messageKey } from '../src/lib/i18n/message-key.ts';

const inventory = new Map<string, Set<string>>();
function group(file: string): string {
	const route = /^src\/routes\/([^/]+)/.exec(file)?.[1];
	if (route) return route.startsWith('+') ? 'home' : route;
	// Lessons are translated on the server, so the browser never receives their messages.
	if (file.includes('/server/labs/')) return 'lab-text';
	// So are the sentences about a circuit's nets and findings.
	if (file.endsWith('/server/netlist-text.ts')) return 'netlist-text';
	if (/\/labs\/|curriculum-map/.test(file)) return 'simulations';
	// Repairs such as "Use {0}" would match other sentences on every page.
	if (/\/playground-(?:actions|analysis)\.ts$/.test(file)) return 'playground';
	if (file.endsWith('/server/package-tasks.ts') || file.endsWith('/compilers/Workflow.svelte'))
		return 'packages';
	if (file.endsWith('/server/recipes.ts')) return 'guides';
	if (/\/server\/components\.ts$/.test(file)) return 'components';
	if (/\/server\/templates\.ts$/.test(file)) return 'templates';
	return 'global';
}
function add(value: string, file: string, required = false): void {
	const source = value.replace(/\s+/g, ' ').trim();
	if (
		!required &&
		(!source ||
			!/[A-Za-z]/.test(source) ||
			source.length > 2000 ||
			// A package name on its own is code. A sentence may begin with one.
			/^(?:https?:|\/|[.#]|--|@(?!schemd\/[a-z]+ [a-z]+ ))/.test(source))
	)
		return;
	// Files and markup that code writes, and lists of words a scanner looks for, are not copy.
	// "M1 3 " begins a path or a SPICE card. "M1 reads 1" is a sentence about a part.
	if (
		!required &&
		/^(?:\(kicad|<|\* |\[package|use |viewBox|function |import |M\d+ [-\d{]|PULSE\(|PWL\(|SIN\(|LearningResource|\{0\}\{1\})/.test(
			source
		)
	)
		return;
	if (!required && !source.includes(' ') && !/^[A-Z][a-zA-Z]+[.!?:]?$/.test(source)) return;
	const groups = inventory.get(source) ?? new Set<string>();
	groups.add(
		file.startsWith('src/routes/+layout.') || file.includes('/+error.svelte')
			? 'global'
			: group(file)
	);
	if (file.endsWith('/server/components.ts')) groups.add('playground');
	if (file.endsWith('/packages/catalog.ts')) {
		// Long descriptions that most pages never show; the menu's short task is added on its own.
		groups.delete('global');
		for (const page of ['packages', 'showcase', 'playground', 'home']) groups.add(page);
	}
	inventory.set(source, groups);
}
function javascript(source: string, file: string): void {
	const ast = ts.createSourceFile(file + '.ts', source, ts.ScriptTarget.Latest, true);
	function visit(node: ts.Node): void {
		// Package pages link to the guides by title, but never display the full instructions.
		if (
			file.endsWith('/server/recipes.ts') &&
			ts.isPropertyAssignment(node) &&
			node.name.getText(ast) === 'title' &&
			ts.isStringLiteral(node.initializer)
		) {
			add(node.initializer.text, 'src/routes/packages/+page.svelte');
		}
		// Raw text is example input: TeX, netlists and code. Treating it as translated copy
		// also decodes the backslash in the environment name as a backspace.
		if (ts.isTaggedTemplateExpression(node) && /^(?:String\.raw|code)$/.test(node.tag.getText(ast)))
			return;
		// In a lesson these hold source, names of nets and other things that no language changes.
		if (
			file.includes('/server/labs/') &&
			ts.isPropertyAssignment(node) &&
			/^(?:find|put|of|to|take|part|unit|scale|follow|lanes|views?|along|spectrum|after)$/.test(
				node.name.getText(ast)
			)
		)
			return;
		// Types and default values in the API references are code.
		if (
			/\/packages\/(?:guides|crates)\.server\.ts$/.test(file) &&
			ts.isPropertyAssignment(node) &&
			/^(?:type|defaultValue|signature|importFrom|name)$/.test(node.name.getText(ast))
		)
			return;
		if (
			ts.isPropertyAssignment(node) &&
			node.name.getText(ast) === 'task' &&
			ts.isStringLiteral(node.initializer)
		)
			add(node.initializer.text, 'src/routes/+layout.ts');
		if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
			for (const paragraph of file.includes('/server/labs/')
				? node.text.split('\n\n')
				: [node.text])
				add(paragraph, file);
		else if (ts.isTemplateExpression(node))
			add(
				node.head.text +
					node.templateSpans.map((span, index) => `{${index}}${span.literal.text}`).join(''),
				file
			);
		ts.forEachChild(node, visit);
	}
	visit(ast);
}
function scan(directory: string): void {
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const file = join(directory, entry.name);
		if (entry.isDirectory() && !['assets', 'content', 'i18n'].includes(entry.name)) scan(file);
		else if (
			entry.isFile() &&
			/\.(?:svelte|ts)$/.test(file) &&
			!/(?:test|\.d)\.ts$/.test(file) &&
			!file.includes('/message-catalog.ts') &&
			// Only machine-readable XML and HTTP metadata live here.
			!file.endsWith('/server/sitemap.ts') &&
			// These contain source templates and separately versioned guide content.
			!file.endsWith('/guides/[[slug]]/+page.server.ts') &&
			!file.endsWith('/render-script.server.ts') &&
			!file.endsWith('/compilers/rust.ts') &&
			!file.endsWith('/server/rust-guide.ts') &&
			!file.endsWith('/server/companion-guide.ts') &&
			!/\/(?:source|script)-tokens\.ts$/.test(file) &&
			!/\/packages\/(?:run|runnable|pipeline)\.ts$/.test(file) &&
			// These write SPICE, Verilog and OpenQASM.
			!/\/labs\/engine\/(?:spice|verilog|qasm)\.ts$/.test(file)
		) {
			const source = readFileSync(file, 'utf8');
			if (file.endsWith('.svelte')) {
				// Parse validates the source; TypeScript's scanner also finds messages inside markup expressions.
				const ast = parse(source, { modern: true });
				function literals(value: unknown): void {
					if (!value || typeof value !== 'object') return;
					if (Array.isArray(value)) return value.forEach(literals);
					const node = value as { type?: string; value?: unknown };
					if (node.type === 'Literal' && typeof node.value === 'string') add(node.value, file);
					for (const [key, child] of Object.entries(value))
						if (!['loc', 'metadata', 'callee'].includes(key)) literals(child);
				}
				function visit(value: unknown): void {
					if (!value || typeof value !== 'object') return;
					if (Array.isArray(value)) {
						value.forEach(visit);
						return;
					}
					const node = value as {
						type?: string;
						callee?: { name?: string };
						arguments?: { type?: string; value?: unknown }[];
						attributes?: { name?: string; value?: { type?: string; data?: string }[] }[];
					};
					// A loop over literal labels, such as the choices in a row of buttons.
					if (node.type === 'EachBlock') literals((value as { expression?: unknown }).expression);
					// Components translate the copy they are given, so a plain attribute is a message too.
					if (node.type === 'Component')
						for (const item of node.attributes ?? [])
							if (
								/^(?:ariaLabel|label|title|description|lead)$/.test(item.name ?? '') &&
								Array.isArray(item.value) &&
								item.value.length === 1 &&
								item.value[0].type === 'Text'
							)
								add(item.value[0].data ?? '', file);
					if (
						node.type === 'CallExpression' &&
						node.callee?.name === 't' &&
						typeof node.arguments?.[0]?.value === 'string'
					)
						add(node.arguments[0].value, file, true);
					for (const [key, child] of Object.entries(value))
						if (!['loc', 'metadata'].includes(key)) visit(child);
				}
				visit(ast);
				if (ast.instance) {
					const content = ast.instance.content;
					if (
						!('start' in content) ||
						typeof content.start !== 'number' ||
						!('end' in content) ||
						typeof content.end !== 'number'
					)
						throw new Error(`Missing script source range: ${file}`);
					javascript(source.slice(content.start, content.end), file);
				}
			} else javascript(source, file);
		}
	}
}
export async function collectMessages(): Promise<void> {
	inventory.clear();
	scan('src');
	for (const label of ['left', 'right', 'top', 'bottom', 'electrical', 'digital', 'quantum', 'uml'])
		add(label, 'src/lib/shared.ts', true);
	// Example titles live in code fences that every language shares, so a page translates the name.
	const docs = 'src/lib/content/schemd';
	const newest = readdirSync(docs)
		.filter((line) => /^\d+\.\d+$/.test(line))
		.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
		.at(-1)!;
	for (const file of readdirSync(join(docs, newest)))
		for (const [, title] of readFileSync(join(docs, newest, file), 'utf8').matchAll(
			/^```schemd.*?title="([^"]+)"/gm
		))
			for (const page of ['examples', 'docs', 'components'])
				add(title, `src/routes/${page}/+page.svelte`, true);
	const packages = 'src/lib/content/packages';
	for (const library of readdirSync(packages).filter((name) => !/^(?:es|de|fr|\..*)$/.test(name)))
		for (const line of readdirSync(join(packages, library)))
			for (const file of readdirSync(join(packages, library, line)))
				for (const [, title] of readFileSync(join(packages, library, line, file), 'utf8').matchAll(
					/^```schemd.*?title="([^"]+)"/gm
				))
					add(title!, 'src/routes/docs/+page.svelte', true);
	// The sections of a lab are comments in its source, and the page translates them.
	const labs = 'src/lib/labs/sources';
	for (const file of readdirSync(labs))
		for (const [, name] of readFileSync(join(labs, file), 'utf8').matchAll(/^\/\/# (.+)$/gm))
			add(name!, 'src/lib/server/labs/index.ts', true);
	// The compiler writes these, and the pages pass them on.
	const inspector = 'src/routes/inspector/[version]/+page.svelte';
	const conformance = 'src/routes/conformance/+page.svelte';
	const playground = 'src/routes/playground/[version]/+page.svelte';
	for (const { summary } of Object.values(SCHEMATIC_RULES))
		for (const page of [inspector, conformance]) add(summary, page, true);
	for (const severity of ['warning', 'info'])
		for (const page of [inspector, conformance, playground]) add(severity, page, true);
	add('warn', conformance, true);
	add('classical', 'src/lib/server/netlist-text.ts', true);
	// What the lexer calls a line, and what it calls a word.
	for (const word of [
		...['component', 'connection', 'reference', 'comment', 'blank', 'other'],
		...['kind', 'id', 'string', 'keyword', 'number', 'color', 'option', 'punct', 'arrow', 'text']
	])
		add(word, inspector, true);
	// The error page shows these. SvelteKit writes the first, and the guides' own file is not read.
	add('Not Found', 'src/lib/shared.ts', true);
	add('Unknown guide', 'src/routes/guides/[[slug]]/+page.svelte', true);
	// These labels of the lab map are hyphenated, which the single-word filter skips.
	for (const label of ['Class-D', 'Sigma-delta'])
		add(label, 'src/lib/server/curriculum-map.ts', true);
	// A collision must fail the build, never silently display an unrelated message.
	const keys = new Map<string, string>();
	for (const source of inventory.keys()) {
		const key = messageKey(source);
		if (keys.has(key) && keys.get(key) !== source)
			throw new Error(`Message key collision: ${source}`);
		keys.set(key, source);
	}
	const output = Object.fromEntries(
		[...inventory]
			.sort(([a], [b]) => a.localeCompare(b))
			.map(([key, groups]) => [key, [...groups].sort()])
	);
	writeFileSync(
		'src/lib/server/messages.en.json',
		await format(JSON.stringify(output), { ...prettierConfig, parser: 'json' })
	);
	console.info(`Collected ${inventory.size} interface messages.`);
}
if (import.meta.main) await collectMessages();
