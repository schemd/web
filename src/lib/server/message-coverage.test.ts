import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';
import { SCHEMATIC_RULES } from '@schemd/core';
import { BOARD } from './labs/board.ts';
import { LAB_IDS, labSource, lessonOf } from './labs/index.ts';
import english from './messages.en.json';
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

/** The texts of a lesson. The named fields hold source, nets and units, as in collect-messages.ts. */
function lessonTexts(value: unknown): string[] {
	if (typeof value === 'string') return value.split('\n\n');
	if (Array.isArray(value)) return value.flatMap(lessonTexts);
	if (!value || typeof value !== 'object') return [];
	return Object.entries(value).flatMap(([name, child]) =>
		/^(?:find|put|of|to|take|part|unit|scale|follow|lanes|views?|along|spectrum|after)$/.test(name)
			? []
			: lessonTexts(child)
	);
}

/** Texts that a page of this section would show in English. */
function untranslated(texts: readonly string[], section: string): string[] {
	const sections: Readonly<Record<string, readonly string[]>> = english;
	return [...new Set(texts.map((text) => text.replace(/\s+/g, ' ').trim()))].filter(
		(text) =>
			// Bits and names of nets, such as "0000" and "OUT", are the same everywhere.
			/[a-z]{2}/.test(text) &&
			!(
				sections[text]?.some((group) => group === section || group === 'global') &&
				CATALOGS.every(([, catalog]) => Object.hasOwn(catalog, text))
			)
	);
}

describe('texts that no t() call names', () => {
	it.each(['inspector', 'conformance'])('has every design rule on the %s page', (section) => {
		const summaries = Object.values(SCHEMATIC_RULES).map((rule) => rule.summary);
		expect(summaries.length).toBeGreaterThan(0);
		expect(untranslated(summaries, section)).toEqual([]);
	});
	it.each([...LAB_IDS, 'new' as const])('has every text of the %s lab', (id) => {
		const headings = [...labSource(id).matchAll(/^\/\/# (.+)$/gm)].map((match) => match[1]!);
		const texts = lessonTexts(id === 'new' ? BOARD : lessonOf(id));
		expect(texts.length).toBeGreaterThan(0);
		expect(untranslated([...texts, ...headings], 'lab-text')).toEqual([]);
	});
	it('reports a text without an entry', () => {
		const text = 'M9 is a sentence that nobody translated.';
		expect(untranslated([text, 'D0', '0101'], 'lab-text')).toEqual([text]);
		expect(untranslated(['M1 reads 1'], 'inspector')).toEqual(['M1 reads 1']);
	});
});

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
