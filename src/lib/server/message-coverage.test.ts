import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import spanish from './messages.es.json';
import german from './messages.de.json';
import french from './messages.fr.json';

const CATALOGS = [
	['Spanish', spanish],
	['German', german],
	['French', french]
] as const;

function messageLiterals(directory: string): string[] {
	const result: string[] = [];
	function walk(value: unknown): void {
		if (!value || typeof value !== 'object') return;
		if (Array.isArray(value)) {
			value.forEach(walk);
			return;
		}
		const node = value as {
			type?: string;
			callee?: { name?: string };
			arguments?: { value?: unknown }[];
			attributes?: { name?: string; value?: { type?: string; data?: string }[] }[];
		};
		// Copy handed to a component as a plain attribute is translated there.
		if (node.type === 'Component')
			for (const item of node.attributes ?? [])
				if (
					/^(?:ariaLabel|label|title|description|lead)$/.test(item.name ?? '') &&
					Array.isArray(item.value) &&
					item.value.length === 1 &&
					item.value[0].type === 'Text' &&
					item.value[0].data?.includes(' ')
				)
					result.push(item.value[0].data.replace(/\s+/g, ' ').trim());
		if (
			node.type === 'CallExpression' &&
			node.callee?.name === 't' &&
			typeof node.arguments?.[0]?.value === 'string'
		)
			result.push(node.arguments[0].value.replace(/\s+/g, ' ').trim());
		for (const [key, child] of Object.entries(value))
			if (!['loc', 'metadata'].includes(key)) walk(child);
	}
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const file = join(directory, entry.name);
		if (entry.isDirectory() && !['content', 'assets'].includes(entry.name))
			result.push(...messageLiterals(file));
		else if (file.endsWith('.svelte')) walk(parse(readFileSync(file, 'utf8'), { modern: true }));
	}
	return result;
}

describe('interface translation coverage', () => {
	const literals = [...new Set(messageLiterals('src'))].filter((message) =>
		/[A-Za-z]/.test(message)
	);
	const parameters = (message: string) =>
		[...message.matchAll(/\{\d+\}/g)].map((match) => match[0]).sort();

	for (const [language, catalog] of CATALOGS) {
		it(`has a ${language} entry for every literal interface message`, () => {
			const missing = literals.filter((message) => !Object.hasOwn(catalog, message));
			expect(missing).toEqual([]);
		});
		it(`preserves message parameters and numeric TeX braces in ${language}`, () => {
			for (const [english, translation] of Object.entries(catalog))
				expect(parameters(translation), `${language}: ${english}`).toEqual(parameters(english));
		});
	}
	it('keeps identical key sets across Spanish, German, and French catalogs', () => {
		const expected = Object.keys(spanish).sort();
		expect(Object.keys(german).sort()).toEqual(expected);
		expect(Object.keys(french).sort()).toEqual(expected);
	});
});
