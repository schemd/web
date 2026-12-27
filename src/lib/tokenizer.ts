/**
 * Ultra-lightweight, zero-dependency tokenizer for the `schemd` DSL.
 *
 * The classifier mirrors the compiler's actual lexical shapes — the
 * `COMPONENT_PATTERN` and `CONNECTION_PATTERN` regular expressions in
 * `@schemd/core`'s parser — without importing the compiler into the client
 * bundle. It is line-oriented and linear-time, so re-highlighting on every
 * keystroke stays well under a frame.
 */

/** One classified run of source text. */
export interface SchemdToken {
	/** Raw source slice, exactly as typed. */
	readonly text: string;
	/** CSS class name (without the `tok-` prefix) or `undefined` for plain text. */
	readonly cls: string | undefined;
}

/** A tokenized source line plus its structural classification. */
export interface SchemdTokenLine {
	readonly tokens: readonly SchemdToken[];
	readonly kind: 'component' | 'connection' | 'reference' | 'comment' | 'blank' | 'other';
}

/** Mirrors the parser's component-declaration head: `kind:ID "label"`. */
const COMPONENT_HEAD = /^([A-Za-z][A-Za-z0-9_-]*):([A-Za-z][A-Za-z0-9_-]*)\s+"/;
/** Mirrors the parser's connection head: `ID.port -> ID.port`. */
const CONNECTION_HEAD =
	/^([A-Za-z][A-Za-z0-9_-]*)\.([A-Za-z][A-Za-z0-9_-]*)\s*->\s*([A-Za-z][A-Za-z0-9_-]*)\.([A-Za-z][A-Za-z0-9_-]*)/;

/** Mirrors a sub-circuit instance: `kind:ID at (x, y)`, which has no label. */
const INSTANCE_HEAD =
	/^([A-Za-z][A-Za-z0-9_-]*):([A-Za-z][A-Za-z0-9_-]*)(\s+)at(\s*)\((-?\d+(?:\.\d+)?),(\s*)(-?\d+(?:\.\d+)?)\)/;
/** Mirrors a sub-circuit header: `subcircuit NAME [parameters] {`. */
const SUBCIRCUIT_HEAD = /^subcircuit(\s+)([A-Za-z][A-Za-z0-9_-]*)/;
/** Mirrors an exposed terminal: `expose NAME = ID.port`. */
const EXPOSE_LINE =
	/^expose(\s+)([A-Za-z][A-Za-z0-9_+-]*)(\s*)=(\s*)([A-Za-z][A-Za-z0-9_-]*)\.([A-Za-z][A-Za-z0-9_+-]*)/;

/** Mirrors a voltage or current reference: `voltage "V" across ID.port -> ID.port`. */
const REFERENCE_HEAD =
	/^(voltage|current)(?:(\s+)("[^"]*"))?(\s+)(across|along)(\s+)([A-Za-z][A-Za-z0-9_-]*)\.([A-Za-z][A-Za-z0-9_+-]*?)(\s*)->(\s*)([A-Za-z][A-Za-z0-9_-]*)\.([A-Za-z][A-Za-z0-9_+-]*)/;

function pushToken(out: SchemdToken[], text: string, cls?: string): void {
	if (text.length > 0) out.push({ text, cls });
}

/** Tokenize a declaration tail: color expression and bracketed options. */
function tokenizeTail(tail: string, out: SchemdToken[]): void {
	let rest = tail;
	while (rest.length > 0) {
		const ws = rest.match(/^\s+/);
		if (ws) {
			pushToken(out, ws[0]);
			rest = rest.slice(ws[0].length);
			continue;
		}
		const bracket = rest.match(/^\[[^\]]*\]?/);
		if (bracket) {
			pushToken(out, '[', 'punct');
			const body = bracket[0].slice(1, bracket[0].endsWith(']') ? -1 : undefined);
			for (const piece of body.split(/(\s+|"[^"]*"?)/)) {
				if (piece === undefined || piece === '') continue;
				if (/^\s+$/.test(piece)) pushToken(out, piece);
				else if (piece.startsWith('"')) pushToken(out, piece, 'string');
				else pushToken(out, piece, 'option');
			}
			if (bracket[0].endsWith(']')) pushToken(out, ']', 'punct');
			rest = rest.slice(bracket[0].length);
			continue;
		}
		const color = rest.match(/^#?[A-Za-z0-9()%,./\s-]+?(?=\s*\[|$)/);
		if (color) {
			pushToken(out, color[0], 'color');
			rest = rest.slice(color[0].length);
			continue;
		}
		pushToken(out, rest[0]!, undefined);
		rest = rest.slice(1);
	}
}

/** Tokenize one line of `schemd` source. */
export function tokenizeLine(line: string): SchemdTokenLine {
	const trimmed = line.trim();
	if (trimmed === '') return { tokens: [{ text: line, cls: undefined }], kind: 'blank' };
	if (trimmed.startsWith('//')) {
		return { tokens: [{ text: line, cls: 'comment' }], kind: 'comment' };
	}

	const leading = line.slice(0, line.length - line.trimStart().length);
	const body = line.trimStart();
	const out: SchemdToken[] = [];
	pushToken(out, leading);

	const componentHead = body.match(COMPONENT_HEAD);
	if (componentHead) {
		pushToken(out, componentHead[1]!, 'kind');
		pushToken(out, ':', 'punct');
		pushToken(out, componentHead[2]!, 'id');
		let rest = body.slice(componentHead[1]!.length + 1 + componentHead[2]!.length);
		const label = rest.match(/^\s+("[^"]*"?)/);
		if (label) {
			pushToken(out, rest.slice(0, label[0].length - label[1]!.length));
			pushToken(out, label[1]!, 'string');
			rest = rest.slice(label[0].length);
		}
		const at = rest.match(/^\s+at\s+\((-?\d+(?:\.\d+)?),(\s*)(-?\d+(?:\.\d+)?)\)/);
		if (at) {
			const beforeAt = rest.match(/^\s+/)![0];
			pushToken(out, beforeAt);
			pushToken(out, 'at', 'keyword');
			rest = rest.slice(beforeAt.length + 2);
			const paren = rest.match(/^\s+\(/)![0];
			pushToken(out, paren.slice(0, -1));
			pushToken(out, '(', 'punct');
			pushToken(out, at[1]!, 'number');
			pushToken(out, ',', 'punct');
			pushToken(out, at[2]!);
			pushToken(out, at[3]!, 'number');
			pushToken(out, ')', 'punct');
			rest = rest.slice(
				paren.length - 1 + 1 + at[1]!.length + 1 + at[2]!.length + at[3]!.length + 1
			);
			tokenizeTail(rest, out);
		} else {
			pushToken(out, rest);
		}
		return { tokens: out, kind: 'component' };
	}

	const connectionHead = body.match(CONNECTION_HEAD);
	if (connectionHead) {
		pushToken(out, connectionHead[1]!, 'id');
		pushToken(out, '.', 'punct');
		pushToken(out, connectionHead[2]!, 'kind');
		const arrowStart = connectionHead[1]!.length + 1 + connectionHead[2]!.length;
		const afterArrow = body.slice(arrowStart);
		const arrow = afterArrow.match(/^(\s*)->(\s*)/)!;
		pushToken(out, arrow[1]!);
		pushToken(out, '->', 'arrow');
		pushToken(out, arrow[2]!);
		pushToken(out, connectionHead[3]!, 'id');
		pushToken(out, '.', 'punct');
		pushToken(out, connectionHead[4]!, 'kind');
		tokenizeTail(
			body.slice(
				arrowStart + arrow[0].length + connectionHead[3]!.length + 1 + connectionHead[4]!.length
			),
			out
		);
		return { tokens: out, kind: 'connection' };
	}

	const reference = body.match(REFERENCE_HEAD);
	if (
		reference &&
		(reference[1] === 'voltage' ? reference[5] === 'across' : reference[5] === 'along')
	) {
		pushToken(out, reference[1]!, 'keyword');
		pushToken(out, reference[2] ?? '');
		pushToken(out, reference[3] ?? '', 'string');
		pushToken(out, reference[4]!);
		pushToken(out, reference[5]!, 'keyword');
		pushToken(out, reference[6]!);
		pushToken(out, reference[7]!, 'id');
		pushToken(out, '.', 'punct');
		pushToken(out, reference[8]!, 'kind');
		pushToken(out, reference[9]!);
		pushToken(out, '->', 'arrow');
		pushToken(out, reference[10]!);
		pushToken(out, reference[11]!, 'id');
		pushToken(out, '.', 'punct');
		pushToken(out, reference[12]!, 'kind');
		tokenizeTail(body.slice(reference[0].length), out);
		return { tokens: out, kind: 'reference' };
	}

	const instance = body.match(INSTANCE_HEAD);
	if (instance) {
		pushToken(out, instance[1]!, 'kind');
		pushToken(out, ':', 'punct');
		pushToken(out, instance[2]!, 'id');
		pushToken(out, instance[3]!);
		pushToken(out, 'at', 'keyword');
		pushToken(out, instance[4]!);
		pushToken(out, '(', 'punct');
		pushToken(out, instance[5]!, 'number');
		pushToken(out, ',', 'punct');
		pushToken(out, instance[6]!);
		pushToken(out, instance[7]!, 'number');
		pushToken(out, ')', 'punct');
		tokenizeTail(body.slice(instance[0].length), out);
		return { tokens: out, kind: 'component' };
	}

	const header = body.match(SUBCIRCUIT_HEAD);
	if (header) {
		pushToken(out, 'subcircuit', 'keyword');
		pushToken(out, header[1]!);
		pushToken(out, header[2]!, 'kind');
		const rest = body.slice(header[0].length);
		const brace = rest.match(/\{\s*$/);
		tokenizeTail(brace ? rest.slice(0, brace.index) : rest, out);
		if (brace) pushToken(out, brace[0], 'punct');
		return { tokens: out, kind: 'other' };
	}

	const exposure = body.match(EXPOSE_LINE);
	if (exposure) {
		pushToken(out, 'expose', 'keyword');
		pushToken(out, exposure[1]!);
		pushToken(out, exposure[2]!, 'kind');
		pushToken(out, exposure[3]!);
		pushToken(out, '=', 'punct');
		pushToken(out, exposure[4]!);
		pushToken(out, exposure[5]!, 'id');
		pushToken(out, '.', 'punct');
		pushToken(out, exposure[6]!, 'kind');
		pushToken(out, body.slice(exposure[0].length));
		return { tokens: out, kind: 'other' };
	}

	if (body.trim() === '}') {
		pushToken(out, body, 'punct');
		return { tokens: out, kind: 'other' };
	}

	pushToken(out, body);
	return { tokens: out, kind: 'other' };
}

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

function escapeHtml(value: string): string {
	return value.replace(/[&<>]/g, (char) => HTML_ESCAPES[char] ?? char);
}

/**
 * Render one line as trusted highlight HTML (`span.tok-*` runs).
 * All source text is HTML-escaped; class names come from a fixed set.
 */
export function highlightLineHtml(line: string): string {
	return highlightTokensHtml(tokenizeLine(line).tokens);
}

/** Only tokenizers provide class names. Source text always goes through escapeHtml. */
export function highlightTokensHtml(tokens: readonly SchemdToken[]): string {
	return tokens
		.map((token) =>
			token.cls === undefined
				? escapeHtml(token.text)
				: `<span class="tok-${token.cls}">${escapeHtml(token.text)}</span>`
		)
		.join('');
}
