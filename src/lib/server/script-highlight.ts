import { highlightTokensHtml, type SchemdToken } from '../tokenizer';

// Scan the complete example. Multiline comments and tagged templates (often
// String.raw containing TeX) must keep their context across editor rows.
const keywords = new Set(
	'abstract as async await break case catch class const continue debugger declare default delete do else enum export extends finally for from function get if implements import in infer instanceof interface keyof let namespace new of override private protected public readonly return satisfies set static super switch this throw try type typeof using var void while with yield'.split(
		' '
	)
);
const types = new Set('any bigint boolean never number object string symbol unknown'.split(' '));
const literal = /^(?:true|false|null|undefined|NaN|Infinity)$/;
const identifier = /[$_\p{ID_Start}][$_\u200c\u200d\p{ID_Continue}]*/uy;
const number =
	/(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[Ee][+-]?[\d_]+)?)n?/y;
const whitespace = /\s+/y;
const comment = /\/\/[^\r\n]*|\/\*[\s\S]*?(?:\*\/|$)/y;
const quoted = /"(?:\\(?:\r\n|[\s\S])|[^"\\\r\n])*"?|'(?:\\(?:\r\n|[\s\S])|[^'\\\r\n])*'?/y;
const regexLiteral = /\/(?:\\.|\[(?:\\.|[^\]\\\r\n])*\]|[^[/\\\r\n])+\/[a-z]*/y;
const beforeExpression =
	/^(?:=>|return|throw|case|yield|await|typeof|void|delete|in|of|[({[=,:;!?&|+*%~-])$/;

export function highlightScript(source: string): string {
	const tokens: SchemdToken[] = [];
	// Brace depth for each open template substitution, including nested literals.
	const substitutions: number[] = [];
	let previous = '';
	let offset = 0;

	function take(pattern: RegExp) {
		pattern.lastIndex = offset;
		return pattern.exec(source)?.[0];
	}
	function emit(text: string, cls?: string) {
		tokens.push({ text, cls });
		offset += text.length;
		if (cls !== 'comment' && text.trim()) previous = text;
	}
	function template(opening: boolean) {
		const start = offset;
		for (let i = start + (opening ? 1 : 0); i < source.length; i++) {
			if (source[i] === '\\') i++;
			else if (source[i] === '`') {
				emit(source.slice(start, i + 1), 'string');
				return;
			} else if (source.startsWith('${', i)) {
				if (i > start) emit(source.slice(start, i), 'string');
				emit('${', 'punct');
				substitutions.push(0);
				previous = '{';
				return;
			}
		}
		if (start < source.length) emit(source.slice(start), 'string');
	}

	while (offset < source.length) {
		const ch = String.fromCodePoint(source.codePointAt(offset)!);
		const depth = substitutions.length - 1;
		const space = take(whitespace);
		const note = ch === '/' && take(comment);
		if (space) emit(space);
		else if (note) emit(note, 'comment');
		else if (ch === '`') template(true);
		else if (source.startsWith('=>', offset)) emit('=>', 'punct');
		else if (ch === '}' && depth >= 0 && substitutions[depth] === 0) {
			substitutions.pop();
			emit('}', 'punct');
			template(false);
		} else if (ch === '"' || ch === "'") emit(take(quoted)!, 'string');
		else {
			const word = take(identifier);
			const numeric = take(number);
			const pattern =
				ch === '/' && (!previous || beforeExpression.test(previous)) && take(regexLiteral);
			if (word) {
				const next = source[offset + word.length];
				let cls: string | undefined;
				if (previous === '.') cls = next === '(' ? 'id' : 'option';
				else if (literal.test(word)) cls = 'number';
				else if (keywords.has(word)) cls = 'color';
				else if (next === '(' || previous === 'function') cls = 'id';
				else if (types.has(word) || /^[A-Z]/.test(word)) cls = 'option';
				emit(word, cls);
			} else if (numeric) emit(numeric, 'number');
			else if (pattern) emit(pattern, 'string');
			else {
				if (depth >= 0 && (ch === '{' || ch === '}'))
					substitutions[depth] = substitutions[depth]! + (ch === '{' ? 1 : -1);
				emit(ch, 'punct');
			}
		}
	}
	return highlightTokensHtml(tokens);
}
