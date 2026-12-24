import { describe, expect, it } from 'vitest';
import { listingHtml, sourceLines, type SourceLanguage } from '../source-tokens';
import { fenceLanguage, knownFence } from './code-highlight';
import { DOCUMENTED_VERSIONS, versionedRawSources } from './versions';

const plain = (html: string) =>
	html
		.replace(/<\/?span[^>]*>/g, '')
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&amp;', '&');

/** Every listing must read back as the exact text it was given, one row for each line. */
function listing(source: string, language: SourceLanguage): string {
	const html = listingHtml(source, language);
	expect(plain(html)).toBe(source);
	expect(html.match(/<span class="row">/g)).toHaveLength(source.split('\n').length);
	return html;
}

describe('listings', () => {
	it.each(['js', 'ts', 'JavaScript', 'TypeScript', 'cjs', 'mjs', 'cts', 'mts'])(
		'reads %s as a script',
		(lang) => {
			const html = listing('const total = getTotal(1);', fenceLanguage(lang));
			expect(html).toContain('<span class="tok-color">const</span>');
			expect(html).toContain('<span class="tok-id">getTotal</span>');
			expect(html).toContain('<span class="tok-number">1</span>');
		}
	);

	it('colours the words that matter in every other language', () => {
		const cases: [SourceLanguage, string, string[]][] = [
			[
				'css',
				'/* one\ntwo */\n.a:hover { --gap: 2px; color: #fff; }',
				['kind">.a:hover ', 'id">--gap', 'number">2px', 'number">#fff']
			],
			[
				'python',
				'def draw(x=1):\n\t"""One\n\ttwo."""\n\treturn None  # done',
				['color">def', 'id">draw', 'comment"># done']
			],
			[
				'shell',
				'npm install --save @schemd/core # peers\necho "$HOME" | wc -l',
				['id">npm', 'option">--save', 'string">@schemd/core', 'comment"># peers', 'id">wc']
			],
			[
				'toml',
				'[dependencies]\nschemd-core = "=0.2.1" # exact',
				['kind">[dependencies]', 'id">schemd-core', 'string">"=0.2.1"']
			],
			[
				'rust',
				'#[derive(Debug)]\nlet s = r#"a\nb"#;\nprintln!("{}", Doc::new());',
				['option">#[derive(Debug)]', 'color">let', 'string">b"#', 'id">println!', 'option">Doc']
			],
			[
				'html',
				'<svg width="4"><!-- a\nb --><title>R1 = 2</title></svg>',
				['id"><svg'.replace('<svg', '&lt;svg'), 'option">width', 'string">"4"', 'comment">b --&gt;']
			],
			[
				'grammar',
				'(* note *)\nroot ::= "a" [0-9]+',
				['comment">(* note *)', 'id">root', 'string">"a"']
			],
			[
				'text',
				'kind:ID "label" at (x, y) #color\nA.port -> B.port\nwarning  line 5',
				[
					'kind">kind',
					'string">"label"',
					'color">#color',
					'arrow">-&gt;',
					'color">warning',
					'number">5'
				]
			]
		];
		for (const [language, source, expected] of cases) {
			const html = listing(source, language);
			for (const part of expected) expect(html, language + ' ' + part).toContain(`tok-${part}`);
		}
	});

	it('keeps comments and templates that span rows', () => {
		const html = listing(
			[
				'/* compile',
				' * the source */',
				'const tex = String.raw`\\begin{circuitikz}',
				'\\draw (0,0) to[R] (1,0); // literal',
				'\\end{circuitikz}`;',
				'const text = `${format({ id: `${d.id}` })} < ${limit}`; // Ω'
			].join('\n'),
			'ts'
		);
		expect(html).toContain('<span class="tok-comment"> * the source */</span>');
		expect(html).toContain('<span class="tok-string">\\draw (0,0) to[R] (1,0); // literal</span>');
		expect(html).toContain('<span class="tok-id">format</span>');
		expect(html).toContain('<span class="tok-comment">// Ω</span>');
	});

	it('tells types, patterns and division apart, and never emits the source as markup', () => {
		const html = listing(
			'function scale(Ω: number): Result<number> { return Ω / 2; }\nconst test = (s: string) => /[a-z/]+/gi.test(s);\nconst tag = "</span><img src=x>&lt;";',
			'ts'
		);
		expect(html).toContain('<span class="tok-option">Result</span>');
		expect(html).toContain('<span class="tok-punct">/</span>');
		expect(html).toContain('<span class="tok-string">/[a-z/]+/gi</span>');
		expect(html).not.toContain('<img');
	});

	it('finishes on text that stops half way, in every language', () => {
		const languages: SourceLanguage[] = [
			'schemd',
			'tex',
			'json',
			'spice',
			'kicad',
			'ts',
			'js',
			'rust',
			'toml',
			'css',
			'python',
			'shell',
			'html',
			'grammar',
			'text'
		];
		for (const language of languages)
			for (const text of [
				'',
				'\n',
				'// 🚀',
				'const a = "x\\',
				'`${',
				'/* unclosed\n',
				"'<tag>",
				'"',
				'<',
				'[',
				'#',
				'$',
				'let i = 0x01n + .5e-2;',
				'"""',
				'r#"x'
			])
				listing(text, language);
	});

	it('returns one entry per row of the text', () => {
		expect(sourceLines('a\n\nb', 'text').map((row) => row.tokens.length)).toEqual([1, 0, 1]);
	});
});

describe('fences', () => {
	it('falls back to text for a language it does not know', () => {
		expect(fenceLanguage('brainfuck')).toBe('text');
		expect(fenceLanguage('constructor')).toBe('text');
		expect(fenceLanguage(undefined)).toBe('text');
	});

	/* A new fence language either gets rules or is written as `text` on purpose. */
	it('knows every language the documentation uses', () => {
		const languages = new Set<string>();
		for (const version of DOCUMENTED_VERSIONS)
			for (const raw of Object.values(versionedRawSources(version) ?? {}))
				for (const [, lang] of raw.matchAll(/^```([a-z]+)/gm)) languages.add(lang!);
		expect(languages.size).toBeGreaterThan(0);
		expect([...languages].filter((lang) => !knownFence(lang))).toEqual([]);
	});
});
