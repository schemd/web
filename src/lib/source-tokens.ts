import { tokenizeLine, type SchemdTokenLine, type SchemdToken } from './tokenizer';

// Static script listings receive the server's whole-document tokens so a
// multi-line template remains intact, including across otherwise identical rows.
export type SourceLanguage =
	'schemd' | 'tex' | 'json' | 'plain' | 'ts' | 'js' | 'rust' | 'toml' | 'spice';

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
	if (language === 'rust' || language === 'toml') {
		const tokens: SchemdToken[] = [];
		const syntax =
			language === 'rust'
				? /\/\/.*|r#".*?"#|"(?:[^"\\]|\\.)*"?|[\w]+!?|\s+|./gu
				: /#.*|"(?:[^"\\]|\\.)*"?|\[[\w.-]+\]|[\w.-]+|\s+|./gu;
		for (const [text] of line.matchAll(syntax)) {
			const cls = /^(\/\/|#)/.test(text)
				? 'comment'
				: /^(r#)?"/.test(text)
					? 'string'
					: /^(fn|let|pub|mut|use|dyn|impl|struct|if|else|return|for|match|in|mod|as|enum|const)$/.test(
								text
						  )
						? 'kind'
						: /^\d/.test(text)
							? 'number'
							: /^[A-Z[]/.test(text)
								? 'id'
								: /!$/.test(text)
									? 'option'
									: undefined;
			tokens.push({ text, cls });
		}
		return { kind: 'other', tokens };
	}
	if (language !== 'tex' && language !== 'json')
		return { kind: 'other', tokens: [{ text: line, cls: undefined }] };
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
