/**
 * Documentation Markdown pipeline for the `content/schemd` corpus.
 *
 * The corpus is authored with HTML-comment directives rather than `##`
 * headings: a `schemd-doc` header carries page metadata, and each
 * `schemd-section … /schemd-section` block is one scroll-synced unit with an
 * anchored `h2`, prose (rendered by `marked` + KaTeX), and an optional
 * ` ```schemd ` fence that is compiled by the real `@schemd/core` and surfaced
 * in the right rail. Every vector on the docs site is engine output.
 */
import { Marked } from 'marked';
import * as core from '@schemd/core';
import {
	compileSchematic,
	parseSchematicFence,
	SchematicSyntaxError,
	type SchematicLabelMode,
	type SchematicStandard
} from '@schemd/core';
import { plotterEvidence, type PlotterEvidence } from '#lib/plotter-evidence.ts';
import { highlightSourceHtml } from '#lib/tokenizer.ts';
import mathExtension from './math-extension';
import { schemdFencePattern } from '#lib/schemd-fence.ts';
import { highlightCodeHtml } from './code-highlight';
import { describedDiagram } from './schemd-figure';

/** One `h2` navigation section extracted while rendering. */
export interface DocSection {
	readonly id: string;
	readonly title: string;
}

/** One compiled `schemd` fence, keyed to the section that contains it. */
export interface DocExample {
	readonly id: string;
	readonly sectionId: string;
	readonly fenceTitle: string;
	readonly title: string;
	readonly bounds: 'auto' | { readonly width: number; readonly height: number };
	readonly labels?: SchematicLabelMode;
	readonly standard?: SchematicStandard;
	readonly source: string;
	readonly sourceHtml: string;
	readonly svg: string;
	/** What the compiler did, for the rail's Explode plates. */
	readonly evidence: PlotterEvidence;
}

/** Page-level metadata parsed from the `schemd-doc` directive. */
export interface DocFrontmatter {
	readonly slug: string;
	readonly title: string;
	readonly label: string;
	readonly summary: string;
	readonly group: string;
	readonly order: number;
}

/** Fully rendered document ready for the three-column shell. */
export interface RenderedDoc {
	readonly html: string;
	readonly sections: readonly DocSection[];
	readonly examples: readonly DocExample[];
}

const ESCAPES: Record<string, string> = {
	'&': '&amp;',
	'<': '&lt;',
	'>': '&gt;',
	'"': '&quot;',
	"'": '&#39;'
};

function escapeHtml(value: string): string {
	return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function hasControlChar(value: string): boolean {
	for (let index = 0; index < value.length; index += 1) {
		const code = value.charCodeAt(index);
		if (code < 0x20 || code === 0x7f) return true;
	}
	return false;
}

function safeLinkHref(raw: string | null | undefined): { href: string; external: boolean } | null {
	if (!raw) return null;
	const trimmed = raw.trim();
	if (!trimmed || hasControlChar(trimmed)) return null;
	if (trimmed.startsWith('/')) {
		return trimmed.startsWith('//') ? null : { href: trimmed, external: false };
	}
	try {
		const parsed = new URL(trimmed);
		if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
			return { href: trimmed, external: true };
		}
	} catch {
		return null;
	}
	return null;
}

function createReleaseNotesMarked(minHeadingDepth: number): Marked {
	const instance = new Marked({ gfm: true });
	instance.use({
		renderer: {
			html({ raw, text }) {
				return escapeHtml(raw ?? text);
			},
			heading({ tokens, depth }) {
				const level = Math.min(6, 3 + Math.max(0, depth - minHeadingDepth));
				return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`;
			},
			link({ href, title, tokens }) {
				const label = this.parser.parseInline(tokens);
				const safe = safeLinkHref(href);
				if (!safe) return label;
				const rel = safe.external ? ' rel="noopener noreferrer"' : '';
				const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
				return `<a href="${escapeHtml(safe.href)}"${titleAttr}${rel}>${label}</a>`;
			},
			image({ text }) {
				return escapeHtml(text);
			},
			code({ text, lang }) {
				const language = lang?.trim().split(/\s+/)[0];
				const attr = language ? ` data-lang="${escapeHtml(language)}"` : '';
				const label = language
					? `Scrollable ${escapeHtml(language)} code`
					: 'Scrollable code block';
				const body =
					language === 'schemd'
						? highlightSourceHtml(text)
						: (highlightCodeHtml(text, language) ?? escapeHtml(text));
				return `<pre class="codeblock" tabindex="0" role="region" aria-label="${label}"${attr}><code>${body}</code></pre>\n`;
			},
			table(token) {
				const headCells = token.header
					.map((cell, index) => {
						const align = token.align[index];
						const style =
							align === 'left' || align === 'center' || align === 'right'
								? ` style="text-align:${align}"`
								: '';
						return `<th scope="col"${style}>${this.parser.parseInline(cell.tokens)}</th>`;
					})
					.join('');
				const bodyRows = token.rows
					.map((row) => {
						const cells = row
							.map((cell, index) => {
								const align = token.align[index];
								const style =
									align === 'left' || align === 'center' || align === 'right'
										? ` style="text-align:${align}"`
										: '';
								return `<td${style}>${this.parser.parseInline(cell.tokens)}</td>`;
							})
							.join('');
						return `<tr>${cells}</tr>`;
					})
					.join('');
				const tbody = bodyRows ? `<tbody>${bodyRows}</tbody>` : '';
				return `<div class="notes-table-scroll"><table><thead><tr>${headCells}</tr></thead>${tbody}</table></div>\n`;
			}
		}
	});
	return instance;
}

const RELEASE_MARKED_BY_DEPTH = new Map<number, Marked>();

/** Strip fenced code blocks in linear time to avoid regex backtracking. */
function withoutFencedCode(source: string): string {
	const kept: string[] = [];
	let fence: string | null = null;
	for (const line of source.split('\n')) {
		const trimmed = line.trimStart();
		if (fence === null) {
			if (trimmed.startsWith('```')) {
				fence = '```';
				continue;
			}
			if (trimmed.startsWith('~~~')) {
				fence = '~~~';
				continue;
			}
			kept.push(line);
		} else if (trimmed.startsWith(fence)) {
			fence = null;
		}
	}
	return kept.join('\n');
}

/**
 * Compile untrusted GitHub release or CHANGELOG Markdown into safe HTML.
 *
 * Raw HTML is escaped, unsafe link schemes are stripped to plain text, remote
 * images render as their alt text, headings shift under `<h3>` to sit directly
 * beneath each release row's `<h2>`, and GFM tables scroll horizontally.
 */
export function renderReleaseNotes(source: string): string {
	const normalized = source.replace(/\r\n?/g, '\n').trim();
	if (!normalized) return '';
	let minDepth = 7;
	for (const line of withoutFencedCode(normalized).split('\n')) {
		const match = /^ {0,3}(#{1,6})\s/.exec(line);
		if (match && match[1]!.length < minDepth) minDepth = match[1]!.length;
	}
	const baseDepth = minDepth <= 6 ? minDepth : 3;
	let instance = RELEASE_MARKED_BY_DEPTH.get(baseDepth);
	if (!instance) {
		instance = createReleaseNotesMarked(baseDepth);
		RELEASE_MARKED_BY_DEPTH.set(baseDepth, instance);
	}
	return instance.parse(normalized, { async: false }).trim();
}

/**
 * Flatten Markdown release notes into clean single-line prose for row previews
 * without stripping underscores inside code identifiers.
 */
export function stripReleaseMarkdown(source: string): string {
	const normalized = withoutFencedCode(source.replace(/\r\n?/g, '\n'));
	const lines: string[] = [];
	for (const rawLine of normalized.split('\n')) {
		const trimmed = rawLine.trim();
		if (!trimmed) continue;
		if (/^#{1,6}\s/.test(trimmed)) continue;
		if (trimmed.includes('|') && /^[\s|:-]+$/.test(trimmed)) continue;
		lines.push(trimmed.replace(/^>\s?/, '').replace(/^(?:[-*+]|\d+\.)\s+/, ''));
	}
	return lines
		.join(' ')
		.replace(/!\[([^\]]*)\]\([^)\n]*\)/g, '$1')
		.replace(/\[([^\]]+)\]\([^)\n]*\)/g, '$1')
		.replace(/\[([^\]]+)\]\[[^\]\n]*\]/g, '$1')
		.replace(/`([^`\n]+)`/g, '$1')
		.replace(/\*\*([^*\n]+)\*\*/g, '$1')
		.replace(/~~([^~\n]+)~~/g, '$1')
		.replace(/(^|[^\w])__([^_\n]+)__(?!\w)/g, '$1$2')
		.replace(/(^|[^\w])\*([^*\n]+)\*(?!\w)/g, '$1$2')
		.replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1$2')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Marked instance: GFM + KaTeX, with non-schemd code blocks highlighted.
 *
 * `schemd` fences never reach this renderer — they are lifted out upstream and
 * highlighted by the site's own tokenizer, which is the one grammar the
 * playground also needs. Everything else is tokenized by Shiki, and anything it
 * has no grammar for falls back to the escaped text this always emitted.
 */
const marked = new Marked({ gfm: true });
marked.use(mathExtension());
marked.use({
	renderer: {
		code({ text, lang }) {
			const attr = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
			const label = lang ? `Scrollable ${escapeHtml(lang)} code` : 'Scrollable code block';
			/* Highlighted or escaped, the wrapper is identical — `pre.codeblock`
			   carries the scroll region, the accent rule, and the a11y contract,
			   and none of that should depend on whether a grammar existed. */
			const body = highlightCodeHtml(text, lang) ?? escapeHtml(text);
			return `<pre class="codeblock" tabindex="0" role="region" aria-label="${label}"${attr}><code>${body}</code></pre>`;
		}
	}
});

const DOC_META = /<!--\s*schemd-doc:\s*([\s\S]*?)-->/;
const SECTION = /<!--\s*schemd-section:\s*([\s\S]*?)-->([\s\S]*?)<!--\s*\/schemd-section\s*-->/g;

/** Parse a `k=v; k=v` directive body into a lookup. */
function parseAttrs(raw: string): Record<string, string> {
	const attrs: Record<string, string> = {};
	for (const part of raw.split(';')) {
		const eq = part.indexOf('=');
		if (eq === -1) continue;
		const key = part.slice(0, eq).trim();
		if (key) attrs[key] = part.slice(eq + 1).trim();
	}
	return attrs;
}

/**
 * Read section navigation metadata without rendering Markdown or compiling any
 * schematic fences. Global navigation calls this on every cold process; using
 * the full renderer there would eagerly compile the entire documentation
 * corpus before an unrelated landing-page request could complete.
 */
export function scanDocSections(source: string): readonly DocSection[] {
	const sections: DocSection[] = [];
	SECTION.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = SECTION.exec(source)) !== null) {
		const attrs = parseAttrs(match[1]!);
		const id = attrs.id ?? `section-${sections.length + 1}`;
		sections.push({ id, title: attrs.title ?? id });
	}
	return sections;
}

/** Page metadata from the `schemd-doc` header, or undefined when absent. */
export function parseDocFrontmatter(source: string, slug: string): DocFrontmatter | undefined {
	const match = DOC_META.exec(source);
	if (!match) return undefined;
	const attrs = parseAttrs(match[1]!);
	return {
		slug: attrs.id ?? slug,
		title: attrs.title ?? slug,
		label: attrs.label ?? attrs.title ?? slug,
		summary: attrs.summary ?? '',
		group: attrs.category ?? 'Documentation',
		order: Number(attrs.order ?? 999)
	};
}

interface FenceExtraction {
	readonly markdown: string;
	readonly examples: DocExample[];
	readonly figures: Map<string, string>;
}

/**
 * Pull `schemd` fences out of a section body: compile each to SVG for the rail,
 * replace it in the prose with a placeholder that later becomes a source
 * figure. Non-schemd fences (` ```sh `, ` ```ts `) are left for `marked`.
 *
 * @throws {SchematicSyntaxError} A broken example must fail the build.
 */
function extractSchemdFences(
	body: string,
	docSlug: string,
	sectionId: string,
	exampleTitle: string,
	counter: { value: number }
): FenceExtraction {
	const examples: DocExample[] = [];
	const figures = new Map<string, string>();
	const markdown = body.replace(schemdFencePattern(), (whole, info: string, code: string) => {
		const fence = parseSchematicFence(info.trim());
		if (!fence) return whole;
		counter.value += 1;
		const id = `${docSlug}-example-${counter.value}`;
		const source = code.trim();
		const compiled = compileSchematic(source, { ...fence, mode: 'embedded-css', idPrefix: id });
		const sourceHtml = highlightSourceHtml(source);
		examples.push({
			id,
			sectionId,
			title: exampleTitle || fence.title,
			fenceTitle: fence.title,
			bounds:
				fence.bounds === undefined || fence.bounds === 'auto'
					? 'auto'
					: { width: fence.bounds.width, height: fence.bounds.height },
			...(fence.labels && fence.labels !== 'both' ? { labels: fence.labels } : {}),
			...(fence.standard && fence.standard !== 'ieee' ? { standard: fence.standard } : {}),
			source,
			sourceHtml,
			svg: describedDiagram(compiled),
			evidence: plotterEvidence(core, compiled, fence)
		});
		const placeholder = `%%SCHEMD_FENCE_${counter.value}%%`;
		figures.set(
			placeholder,
			`<figure class="doc-example" data-example="${id}">` +
				`<pre class="codeblock" tabindex="0" role="region" aria-label="Scrollable schemd source" data-lang="schemd"><code>${sourceHtml}</code></pre>` +
				`<figcaption class="microlabel">compiled by @schemd/core → shown in the rail</figcaption>` +
				`</figure>`
		);
		return `\n\n${placeholder}\n\n`;
	});
	return { markdown, examples, figures };
}

/** Render prose to HTML, then swap fence placeholders for their figures. */
function renderProse(markdown: string, figures: Map<string, string>): string {
	let html = marked.parse(markdown, { async: false });
	for (const [placeholder, figure] of figures) {
		html = html.split(`<p>${placeholder}</p>`).join(figure).split(placeholder).join(figure);
	}
	return html;
}

/**
 * Render one `content/schemd` document.
 *
 * @param source - Raw Markdown with `schemd-doc`/`schemd-section` directives.
 * @param docSlug - Stable prefix for example and SVG definition IDs.
 */
export function renderMarkdownDoc(source: string, docSlug: string): RenderedDoc {
	const normalized = source.replace(/\r\n?/g, '\n');
	const sections: DocSection[] = [];
	const examples: DocExample[] = [];
	const out: string[] = [];
	const counter = { value: 0 };

	/* Preamble: any prose between the header and the first section is intro. */
	const firstSection = normalized.search(/<!--\s*schemd-section:/);
	const headerEnd = normalized.search(/-->/);
	const preambleStart = headerEnd === -1 ? 0 : headerEnd + 3;
	const preamble = normalized
		.slice(preambleStart, firstSection === -1 ? undefined : firstSection)
		.trim();
	if (preamble) {
		const {
			markdown,
			examples: exs,
			figures
		} = extractSchemdFences(preamble, docSlug, 'intro', '', counter);
		examples.push(...exs);
		out.push(renderProse(markdown, figures));
	}

	SECTION.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = SECTION.exec(normalized)) !== null) {
		const attrs = parseAttrs(match[1]!);
		const id = attrs.id ?? `section-${sections.length + 1}`;
		const title = attrs.title ?? id;
		sections.push({ id, title });

		const {
			markdown,
			examples: exs,
			figures
		} = extractSchemdFences(match[2]!, docSlug, id, attrs['example-title'] ?? title, counter);
		examples.push(...exs);

		out.push(`<h2 id="${id}">${escapeHtml(title)}</h2>`);
		out.push(renderProse(markdown, figures));
	}

	return { html: out.join('\n'), sections, examples };
}

export { SchematicSyntaxError };
