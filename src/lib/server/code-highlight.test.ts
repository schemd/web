import { describe, expect, it } from 'vitest';

import { highlightCodeHtml, HIGHLIGHTED_LANGUAGES } from './code-highlight';
import { versionedRawSources, DOCUMENTED_VERSIONS } from './versions';

describe('highlighting', () => {
	it.each(['js', 'ts', 'JavaScript', 'TypeScript', 'cjs', 'mjs', 'cts', 'mts'])(
		'uses native tokens for %s',
		(lang) => {
			const html = highlightCodeHtml('const total = getTotal(1);', lang)!;
			expect(html).toContain('<span class="tok-color">const</span>');
			expect(html).toContain('<span class="tok-id">getTotal</span>');
			expect(html).toContain('<span class="tok-number">1</span>');
			expect(html).not.toContain('style=');
		}
	);

	/*
	 * The whole reason for `defaultColor: false`: one rendering has to serve
	 * both print modes, because the toggle is instant and re-highlighting on
	 * the client would mean shipping the grammars to the browser.
	 */
	it('emits one custom property per print mode, not a baked colour', () => {
		/* Keyed by the mode names in `BLUEPRINT_MODES`; calling a variable
		   `light` once produced CSS that matched nothing. */
		const html = highlightCodeHtml('print(1)', 'python')!;
		expect(html).toContain('--shiki-paper');
		expect(html).toContain('--shiki-negative');
	});

	it('returns only the tokens, never Shiki’s own wrapper', () => {
		const html = highlightCodeHtml('body { color: red; }', 'css')!;
		expect(html).not.toContain('<pre');
		expect(html).not.toContain('<code');
	});

	it('handles every language the corpus actually uses', () => {
		for (const lang of ['ts', 'sh', 'css', 'python']) {
			expect(highlightCodeHtml('x', lang), lang).toBeTruthy();
		}
	});

	/*
	 * `text` has nothing to tokenize, and an unknown language must fall back to
	 * escaped plain text rather than throwing — that is what every fence did
	 * before this module existed, so the failure mode is "no colour", never "no
	 * page".
	 */
	it('declines plain text and unknown languages', () => {
		expect(highlightCodeHtml('plain', 'text')).toBeUndefined();
		expect(highlightCodeHtml('x', 'brainfuck')).toBeUndefined();
		expect(highlightCodeHtml('x', undefined)).toBeUndefined();
	});
});

/*
 * The grammar set is derived from the corpus, so it can drift the moment a doc
 * introduces a language nobody registered. This is the test that makes that
 * loud: a new fence language either gets a grammar or gets added to the known
 * plain-text list on purpose.
 */
describe('the corpus stays within the registered grammars', () => {
	const PLAIN = new Set(['schemd', 'text']);

	it('uses no fence language without a grammar', () => {
		const languages = new Set<string>();
		for (const version of DOCUMENTED_VERSIONS) {
			for (const raw of Object.values(versionedRawSources(version) ?? {})) {
				for (const [, lang] of raw.matchAll(/^```([a-z]+)/gm)) languages.add(lang!);
			}
		}
		expect(languages.size).toBeGreaterThan(0);
		const unhighlighted = [...languages].filter(
			(lang) => !PLAIN.has(lang) && !HIGHLIGHTED_LANGUAGES.includes(lang)
		);
		expect(unhighlighted, 'fence languages with no registered grammar').toEqual([]);
	});
});
describe('script listings', () => {
	function roundTrip(source: string) {
		const html = highlightCodeHtml(source, 'typescript')!;
		const text = html
			.replace(/<\/?span[^>]*>/g, '')
			.replaceAll('&lt;', '<')
			.replaceAll('&gt;', '>')
			.replaceAll('&amp;', '&');
		expect(text).toBe(source);
		return html;
	}

	it('preserves multiline templates, interpolation, nested braces and comments', () => {
		const html = roundTrip(
			[
				'/* compile',
				' * the source */',
				'const tex = String.raw`\\begin{circuitikz}',
				'\\draw (0,0) to[R] (1,0); // literal',
				'\\end{circuitikz}`;',
				'const text = `${format({ id: `${d.id}` })} < ${limit}`; // Ω'
			].join('\n')
		);
		expect(html).toContain('<span class="tok-comment">/* compile\n * the source */</span>');
		expect(html).toContain('<span class="tok-string">`\\begin{circuitikz}\n');
		expect(html).toContain('<span class="tok-id">format</span>');
		expect(html).toContain('<span class="tok-comment">// Ω</span>');
	});

	it('distinguishes types, regexes, division and incomplete snippets without emitting markup', () => {
		const html = roundTrip(
			'function scale(Ω: number): Result<number> { return Ω / 2; }\nconst test = (s: string) => /[a-z/]+/gi.test(s);\nconst tag = "</span><img src=x>&lt;";'
		);
		expect(html).toContain('<span class="tok-option">Result</span>');
		expect(html).toContain('<span class="tok-punct">/</span>');
		expect(html).toContain('<span class="tok-string">/[a-z/]+/gi</span>');
		expect(html).not.toContain('<img');
		for (const text of [
			'// 🚀',
			'const a = "x\\',
			'`${',
			'`${x}',
			'/* unclosed\n',
			"'<tag>",
			'let i = 0x01n + .5e-2;'
		])
			roundTrip(text);
	});
});
