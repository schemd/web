import {
	highlightTokensHtml,
	tokenizeLine,
	type SchemdTokenLine,
	type SchemdToken
} from './tokenizer.ts';
import { scriptTokens } from './script-tokens.ts';

/*
 * Every listing on the site is coloured here, on the server and in the browser alike, with no
 * outside package. `schemd`, TeX, JSON, SPICE and KiCad are read line by line because they are
 * typed into an editor. The others are read whole, since a comment or a string may span lines.
 */
export type SourceLanguage =
	| 'schemd'
	| 'tex'
	| 'json'
	| 'spice'
	| 'kicad'
	| 'ts'
	| 'js'
	| 'rust'
	| 'toml'
	| 'css'
	| 'python'
	| 'shell'
	| 'html'
	| 'grammar'
	| 'verilog'
	| 'qasm'
	| 'text';

// Match a control sequence before a comment so \% is literal and \\% starts
// a comment. A partial string or command must still render while typing.
const tex =
	/\\(?:[a-zA-Z@]+|.)|%.*|[{}[\](),;=]|[$^_&~]|[+-]?(?:\d+(?:\.\d*)?|\.\d+)|[a-zA-Z@]+|\s+|./gu;
const json =
	/"(?:[^"\\]|\\.)*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]|\s+|./gu;

export function sourceTokens(line: string, language: SourceLanguage): SchemdTokenLine {
	if (language === 'schemd') return tokenizeLine(line);
	if (language === 'spice') {
		const tokens: SchemdToken[] = [];
		let head = true;
		for (const [text] of line.matchAll(/^\s*\*.*|;.*|\s+|[^\s;]+/g)) {
			const cls = /^\s*[*;]/.test(text)
				? 'comment'
				: /^\s/.test(text)
					? undefined
					: head
						? 'kind'
						: /^[+-]?(?:\d|\.\d)/.test(text)
							? 'number'
							: /^(?:DC|AC|SIN|PULSE)\b/i.test(text)
								? 'option'
								: 'id';
			tokens.push({ text, cls });
			if (text.trim()) head = false;
		}
		return { kind: 'other', tokens };
	}
	if (language === 'kicad') {
		/* An S-expression: the word after a bracket says what the list is. */
		const tokens: SchemdToken[] = [];
		let head = false;
		for (const [text] of line.matchAll(/"(?:[^"\\]|\\.)*"?|[()]|\s+|[^\s()"]+/g)) {
			const cls = text.startsWith('"')
				? 'string'
				: /^[()\s]/.test(text)
					? undefined
					: head
						? 'kind'
						: /^[+-]?(?:\d|\.\d)/.test(text)
							? 'number'
							: 'id';
			tokens.push({ text, cls });
			head = text === '(';
		}
		return { kind: 'other', tokens };
	}
	if (language !== 'tex' && language !== 'json') return sourceLines(line, language)[0]!;
	const tokens: SchemdToken[] = [];
	let inOptions = false;
	for (const match of line.matchAll(language === 'tex' ? tex : json)) {
		const text = match[0];
		let cls: string | undefined;
		if (language === 'tex') {
			if (text === '[' || text === ']') inOptions = text === '[';
			if (text.startsWith('\\')) cls = 'id';
			else if (text.startsWith('%')) cls = 'comment';
			else if (/^[$^_&~]$/.test(text)) cls = 'color';
			else if (/^(to|node|cycle|coordinate|at|circuitikz)$/.test(text)) cls = 'kind';
			else if (/\d/.test(text)) cls = 'number';
			else if (inOptions && /^[a-zA-Z]/.test(text)) cls = 'option';
			else if (/^[{}[\](),;=]$/.test(text)) cls = 'punct';
		} else if (text.startsWith('"')) {
			let next = match.index + text.length;
			while (next < line.length && /\s/.test(line[next]!)) next++;
			cls = line[next] === ':' ? 'id' : 'string';
		} else if (/^-?\d/.test(text)) cls = 'number';
		else if (/^(true|false|null)$/.test(text)) cls = 'color';
		else if (/^[{}[\],:]$/.test(text)) cls = 'punct';
		tokens.push({ text, cls });
	}
	return { kind: 'other', tokens };
}

type Rule = readonly [
	pattern: RegExp,
	cls?: string | ((text: string, before: string) => string | undefined)
];

const space: Rule = [/\s+/y];
const mark: Rule = [/[{}[\](),;:.<>=+*/|&!?@%^~-]/y, 'punct'];
const quoted: Rule = [/"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?/y, 'string'];
const numeral: Rule = [
	/[+-]?(?:0x[\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[\w%]*/y,
	'number'
];
const words = (list: string): RegExp => new RegExp('(?:' + list + ')\\b', 'y');

/** Rules for the languages that are read whole. The first pattern that fits takes the text. */
const RULES: Readonly<Record<string, readonly Rule[]>> = {
	rust: [
		space,
		[/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/y, 'comment'],
		[/#!?\[[^\]]*\]/y, 'option'],
		[/r(#*)"[\s\S]*?(?:"\1|$)|"(?:\\[\s\S]|[^"\\])*"?|b?'(?:\\.[^']*|[^'\\])'/y, 'string'],
		[/'\w+/y, 'option'],
		[
			words(
				'as|async|await|break|const|continue|crate|dyn|else|enum|extern|false|fn|for|if|impl|in|let|loop|match|mod|move|mut|pub|ref|return|self|static|struct|super|true|trait|type|unsafe|use|where|while'
			),
			'color'
		],
		[/\w+!(?=[([{ ])/y, 'id'],
		[/[A-Z]\w*/y, 'option'],
		[/[a-z_]\w*(?=\s*(?:\(|::<))/y, 'id'],
		numeral,
		[/\w+/y],
		mark
	],
	toml: [
		space,
		[/#[^\n]*/y, 'comment'],
		[/\[\[?[\w.\s"-]+\]\]?(?=\s*(?:#|\n|$))/y, 'kind'],
		quoted,
		[/[\w.-]+(?=\s*=)/y, 'id'],
		[/(?:true|false)\b/y, 'color'],
		numeral,
		[/[\w-]+/y],
		mark
	],
	css: [
		space,
		[/\/\*[\s\S]*?(?:\*\/|$)/y, 'comment'],
		[/@[\w-]+/y, 'color'],
		quoted,
		[/[^\s{};@/"'][^{};@/"']*(?=\{)/y, 'kind'],
		[/[\w-]+(?=\s*:)/y, 'id'],
		[/--[\w-]+/y, 'option'],
		[/#[\da-fA-F]{3,8}\b/y, 'number'],
		numeral,
		[/[\w-]+(?=\()/y, 'option'],
		[/[\w-]+/y],
		mark
	],
	python: [
		space,
		[/#[^\n]*/y, 'comment'],
		[/[rbfu]*(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))/iy, 'string'],
		[/[rbfu]*(?:"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)/iy, 'string'],
		[/@[\w.]+/y, 'option'],
		[
			words(
				'and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield'
			),
			'color'
		],
		[/\w+(?=\()/y, 'id'],
		[/[A-Z]\w*/y, 'option'],
		[/\w+(?=\s*=[^=])/y],
		numeral,
		[/\w+/y],
		mark
	],
	shell: [
		[/[ \t]+|\\\n/y],
		[/\n/y],
		[/#[^\n]*/y, (_, before) => (before && !/\s$/.test(before) ? undefined : 'comment')],
		[/"(?:\\[\s\S]|[^"\\])*"?|'[^']*'?/y, 'string'],
		[/\$(?:\{[^}]*\}|\w+)?/y, 'color'],
		[/--?[A-Za-z][\w-]*/y, 'option'],
		[/&&|\|\|?|[;<>()=]/y, 'punct'],
		[/@?[\w.-]*\/[\w./@^~:-]+/y, 'string'],
		[
			/[^\s"'$|;&<>()=]+/y,
			(text, before) =>
				/(?:^|[|;&(]|[^\\]\n)[ \t]*$/.test(before)
					? 'id'
					: /^\d+$/.test(text)
						? 'number'
						: undefined
		]
	],
	html: [
		space,
		[/<!--[\s\S]*?(?:-->|$)|<![^>]*>/y, 'comment'],
		[/<\/?[\w:-]+/y, 'id'],
		[/\/?>/y, 'punct'],
		[/[\w:.@-]+(?==)/y, 'option'],
		[/(?<==)(?:"[^"]*"?|'[^']*'?)/y, 'string'],
		[/=/y, 'punct'],
		[/[^\s<>=]+/y]
	],
	grammar: [
		space,
		[/\(\*[\s\S]*?\*\)|\/\/[^\n]*|#[^\n]*/y, 'comment'],
		quoted,
		[/\[(?:\\.|[^\]\\\n])+\]/y, 'string'],
		[/[\w-]+(?=\s*(?:::=|=|:))/y, 'id'],
		[/::=|=/y, 'punct'],
		numeral,
		[/[\w-]+/y],
		mark
	],
	verilog: [
		space,
		[/\/\/[^\n]*|`[^\n]*/y, 'comment'],
		[/\d*'[bdh][\da-fxzA-F]+/y, 'number'],
		[
			words('module|endmodule|reg|wire|assign|initial|always|begin|end|forever|if|else|or|posedge'),
			'color'
		],
		[words('and|nand|nor|xor|xnor|not|buf'), 'kind'],
		[/#\d*(?:\.\d+)?/y, 'option'],
		numeral,
		[/[A-Za-z_]\w*/y, 'id'],
		[/<=/y, 'arrow'],
		mark
	],
	qasm: [
		space,
		[/\/\/[^\n]*/y, 'comment'],
		quoted,
		[words('OPENQASM|include|qubit|bit|measure'), 'color'],
		[words('h|x|y|z|s|sdg|t|tdg|p|rx|ry|rz|cx|cz|cp|ccx|swap'), 'kind'],
		numeral,
		[words('pi'), 'number'],
		[/[A-Za-z_]\w*/y, 'id'],
		mark
	],
	text: [
		space,
		[/"(?:\\.|[^"\\\n])*"(?=\s*:)/y, 'id'],
		[/"(?:\\.|[^"\\\n])*"?/y, 'string'],
		[/#(?:\{\{\w+\}\}|[A-Za-z]\w*)/y, 'color'],
		[/<\/?[A-Za-z][\w:-]*/y, 'id'],
		[/->/y, 'arrow'],
		[/(?:error|warning|subcircuit|expose)\b/y, 'color'],
		[/[A-Za-z_][\w-]*(?=:[A-Za-z])/y, 'kind'],
		[/[A-Za-z_][\w-]*(?==)/y, 'option'],
		[/[A-Za-z_$][\w$]*(?:\.[\w$]+)+/y, 'id'],
		numeral,
		[/\$?[\w'\u2019-]+/y],
		mark
	]
};

/** Languages whose comments or strings may run on to the next line. */
export const readsWhole = (language: SourceLanguage): boolean =>
	language === 'ts' || language === 'js' || Object.hasOwn(RULES, language);

function scan(source: string, rules: readonly Rule[]): readonly SchemdToken[] {
	const tokens: SchemdToken[] = [];
	let offset = 0;
	next: while (offset < source.length) {
		for (const [pattern, cls] of rules) {
			pattern.lastIndex = offset;
			const text = pattern.exec(source)?.[0];
			if (!text) continue;
			const before =
				typeof cls === 'function' ? source.slice(Math.max(0, offset - 80), offset) : '';
			tokens.push({ text, cls: typeof cls === 'function' ? cls(text, before) : cls });
			offset += text.length;
			continue next;
		}
		const text = String.fromCodePoint(source.codePointAt(offset)!);
		tokens.push({ text, cls: undefined });
		offset += text.length;
	}
	return tokens;
}

/** Colour a whole document. The rows it returns are the rows of the text, whatever spans them. */
export function sourceLines(text: string, language: SourceLanguage): readonly SchemdTokenLine[] {
	if (!readsWhole(language)) return text.split('\n').map((line) => sourceTokens(line, language));
	const rows: SchemdToken[][] = [[]];
	const tokens =
		language === 'ts' || language === 'js' ? scriptTokens(text) : scan(text, RULES[language]!);
	for (const token of tokens)
		for (const [i, part] of token.text.split('\n').entries()) {
			if (i) rows.push([]);
			if (part) rows.at(-1)!.push({ text: part, cls: token.cls });
		}
	return rows.map((row) => ({ kind: 'other', tokens: row }));
}

/** The markup of a listing: one element for each row, which the style sheet can number. */
export const listingHtml = (text: string, language: SourceLanguage): string =>
	sourceLines(text, language)
		.map(({ tokens }) => '<span class="row">' + highlightTokensHtml(tokens) + '</span>')
		.join('\n');
