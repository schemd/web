import { renderReleaseNotes, stripReleaseMarkdown } from '#lib/server/markdown.ts';
interface CompiledNotes {
	readonly source: string;
	readonly lead: string;
	readonly hasMore: boolean;
	readonly html: string;
}

const compiledNotesCache = new Map<string, CompiledNotes>();
/** Split the first complete sentence without cutting mid-word or on dotted versions. */
function firstSentence(plain: string): { readonly lead: string; readonly hasMore: boolean } {
	const cleaned = plain.trim();
	const match = /^[^]*?(?<!\b\d)\.(?:\s+|$)/.exec(cleaned);
	if (!match) return { lead: cleaned, hasMore: false };
	const lead = match[0].trim();
	return { lead, hasMore: cleaned.length > lead.length };
}

function hasRichMarkdown(source: string): boolean {
	for (const line of source.split('\n')) {
		const trimmed = line.trimStart();
		if (
			/^#{1,6}\s/.test(trimmed) ||
			/^(?:[-*+]|\d+\.)\s/.test(trimmed) ||
			trimmed.startsWith('```') ||
			trimmed.startsWith('~~~') ||
			trimmed.startsWith('>')
		) {
			return true;
		}
	}
	return source.includes('`') || source.includes('**') || source.includes('](');
}

/** Compile and cache Markdown notes once per release version / body revision. */
export function compileNotes(version: string, raw: string | undefined): CompiledNotes | undefined {
	if (!raw || !raw.trim()) return undefined;
	const cached = compiledNotesCache.get(version);
	if (cached && cached.source === raw) return cached;
	const plain = stripReleaseMarkdown(raw);
	const split = firstSentence(plain);
	const html = renderReleaseNotes(raw);
	const entry: CompiledNotes = {
		source: raw,
		lead: split.lead,
		hasMore: split.hasMore || hasRichMarkdown(raw),
		html
	};
	compiledNotesCache.set(version, entry);
	return entry;
}
