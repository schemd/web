/**
 * Documentation corpus loader.
 *
 * Markdown lives in `src/lib/content/schemd` and is authored with
 * `schemd-doc`/`schemd-section` directives (see {@link renderMarkdownDoc}).
 * The manifest is derived from each file's `schemd-doc` header — ordered by its
 * `order`, grouped by its `category` — and rendered output (including every
 * compiled `schemd` fence) is cached for the lifetime of the `adapter-node`
 * server.
 */
import { buildNetlist, parseSchematic } from '@schemd/core';
import { traceNets, type TracedNet } from '../continuity/nets.ts';
import {
	renderMarkdownDoc,
	parseDocFrontmatter,
	scanDocSections,
	type DocSection,
	type DocExample,
	type RenderedDoc
} from './markdown';
import {
	LOCALIZED_DOC_LINES,
	localized,
	type Locale,
	type TranslatedLocale
} from '#lib/i18n/index.ts';
import { LIBRARY_LINES, librarySources } from './library-docs';
import { DOCUMENTED_VERSIONS, LATEST_DOCUMENTED_VERSION, versionedRawSources } from './versions';

/** Ordered navigation manifest for the left index tree. */
export interface DocPageMeta {
	readonly slug: string;
	/** Long title for the page header and SEO. */
	readonly title: string;
	/** Short label for the navigation tree. */
	readonly label: string;
	readonly summary: string;
	readonly group: string;
}

function slugFromPath(path: string): string {
	return path.split('/').pop()!.replace(/\.md$/, '');
}

const EXCLUDED = new Set(['tone1', 'tone2']);

/** Raw markdown keyed by slug, and the ordered manifest — built once per version. */
interface DocCorpus {
	readonly rawBySlug: ReadonlyMap<string, string>;
	readonly sectionsBySlug: ReadonlyMap<string, readonly DocSection[]>;
	readonly manifest: readonly DocPageMeta[];
}

function buildCorpus(sources: Readonly<Record<string, string>>): DocCorpus {
	const rawBySlug = new Map<string, string>();
	const sectionsBySlug = new Map<string, readonly DocSection[]>();
	const entries: { meta: DocPageMeta; order: number }[] = [];
	for (const [path, raw] of Object.entries(sources)) {
		const slug = slugFromPath(path);
		if (EXCLUDED.has(slug)) continue;
		const front = parseDocFrontmatter(raw, slug);
		if (!front) continue;
		rawBySlug.set(front.slug, raw);
		sectionsBySlug.set(front.slug, scanDocSections(raw));
		entries.push({
			order: front.order,
			meta: {
				slug: front.slug,
				title: front.title,
				label: front.label,
				summary: front.summary,
				group: front.group
			}
		});
	}
	entries.sort((a, b) => a.order - b.order);
	return { rawBySlug, sectionsBySlug, manifest: entries.map((entry) => entry.meta) };
}

/**
 * One corpus per discovered line, built once at module load. A line is what stands between `/docs/`
 * and the page: `1.10` for `@schemd/core`, and `json/0.2` for a package with releases of its own.
 */
const CORPORA = new Map<string, DocCorpus>([
	...DOCUMENTED_VERSIONS.map(
		(version) => [version, buildCorpus(versionedRawSources(version)!)] as const
	),
	...LIBRARY_LINES.map((line) => [line, buildCorpus(librarySources(line, 'en')!)] as const)
]);

const localizedSources = import.meta.glob<string>('/src/lib/content/schemd/{es,de,fr}/*/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});
const LOCALIZED_CORPORA = new Map<TranslatedLocale, Map<string, DocCorpus>>();
for (const locale of Object.keys(LOCALIZED_DOC_LINES) as TranslatedLocale[]) {
	const byVersion = new Map<string, DocCorpus>();
	for (const version of LOCALIZED_DOC_LINES[locale]) {
		const sources = Object.fromEntries(
			Object.entries(localizedSources).filter(([path]) => path.includes(`/${locale}/${version}/`))
		);
		if (Object.keys(sources).length) byVersion.set(version, buildCorpus(sources));
	}
	for (const line of LIBRARY_LINES) {
		const sources = librarySources(line, locale);
		if (sources) byVersion.set(line, buildCorpus(sources));
	}
	LOCALIZED_CORPORA.set(locale, byVersion);
}
export const SPANISH_DOC_VERSIONS = [...(LOCALIZED_CORPORA.get('es')?.keys() ?? [])];
export function hasDocTranslation(locale: Locale, version: string): boolean {
	if (locale === 'en') return CORPORA.has(version);
	return LOCALIZED_CORPORA.get(locale)?.has(version) ?? false;
}
function corpusFor(version: string, locale: Locale = 'en'): DocCorpus | undefined {
	return (
		(locale !== 'en' ? LOCALIZED_CORPORA.get(locale)?.get(version) : undefined) ??
		CORPORA.get(version)
	);
}

export function docManifest(version: string, locale: Locale = 'en'): readonly DocPageMeta[] {
	return corpusFor(version, locale)?.manifest ?? [];
}

/**
 * Every documented line mapped to the slugs it actually publishes.
 *
 * The version switcher needs this on the client: lines do not carry identical
 * corpora (0.4 documents `netlist` and `limits`; 0.2 never did), so switching
 * lines has to keep the reader's page when the target line has it and land on
 * the overview when it does not, instead of navigating into a 404.
 */
export const DOC_SLUGS_BY_LINE: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
	DOCUMENTED_VERSIONS.map((version) => [version, docManifest(version).map((page) => page.slug)])
);

/** Latest manifest retained for sitemap and build-time callers. */
export const DOC_MANIFEST: readonly DocPageMeta[] = docManifest(LATEST_DOCUMENTED_VERSION);

/* Compile-time invariant: a release must never silently ship an empty corpus. */
if (DOC_MANIFEST.length === 0) {
	throw new Error(`No documentation corpus found for ${LATEST_DOCUMENTED_VERSION}.`);
}

/* Previous implementation built one global corpus. Keep the cache version-keyed. */
const rendered = new Map<string, RenderedDoc>();

/** Load one versioned documentation page, rendering and caching on first hit. */
export function loadDoc(
	version: string,
	slug: string,
	locale: Locale = 'en'
): RenderedDoc | undefined {
	const key = `${locale}\0${version}\0${slug}`;
	const cached = rendered.get(key);
	if (cached) return cached;
	const raw = corpusFor(version, locale)?.rawBySlug.get(slug);
	if (!raw) return undefined;
	let doc = renderMarkdownDoc(raw, `${version.replace('/', '-')}-${slug}`);
	const SCROLLABLE_LABEL: Readonly<Record<TranslatedLocale, string>> = {
		es: 'Código desplazable: $1',
		de: 'Scrollbarer Bereich: $1',
		fr: 'Zone défilable : $1'
	};
	if (locale !== 'en')
		doc = {
			...doc,
			html: doc.html
				.replace(
					/href="(\/(?:docs|playground|components|simulations|inspector|changelog|templates|examples|packages|guides|grammar)[^"]*)"/g,
					(_, path: string) => `href="${localized(path, locale)}"`
				)
				.replace(/aria-label="Scrollable ([^"]*)"/g, `aria-label="${SCROLLABLE_LABEL[locale]}"`)
		};
	rendered.set(key, doc);
	return doc;
}

/** Flat palette/search index across one historically accurate corpus. */
export function docSearchIndex(
	version: string,
	locale: Locale = 'en',
	/** Without its sections, a page of a package that is not being read costs one entry. */
	sections = true
): readonly { title: string; hint: string; href: string }[] {
	const corpus = corpusFor(version, locale);
	const [line, library] = version.split('/').reverse() as [string, string?];
	const where = library ? `${library} · v${line}` : `docs · v${line}`;
	return docManifest(version, locale).flatMap((page) => {
		const base = `/docs/${version}/${page.slug}`;
		const root = { title: page.label, hint: where, href: base };
		if (!sections) return [root];
		const children =
			corpus?.sectionsBySlug.get(page.slug)?.map((section) => ({
				title: section.title,
				hint: `${where} · ${page.label}`,
				href: `${base}#${section.id}`
			})) ?? [];
		return [root, ...children];
	});
}

/** A documented drawing as the reader page needs it. The drawing itself is in the page's HTML. */
export interface ReaderExample extends Pick<
	DocExample,
	'id' | 'fenceTitle' | 'bounds' | 'labels' | 'standard' | 'source'
> {
	readonly wires: readonly { readonly line: number; readonly d: string }[];
	readonly nets: readonly TracedNet[];
}
const readable = new WeakMap<RenderedDoc, readonly ReaderExample[]>();

export function readerExamples(doc: RenderedDoc): readonly ReaderExample[] {
	let made = readable.get(doc);
	if (!made) {
		made = doc.examples.map(
			({ id, fenceTitle, bounds, labels, standard, source, evidence }): ReaderExample => ({
				id,
				fenceTitle,
				bounds,
				labels,
				standard,
				source,
				wires: evidence.wires.map(({ line, d }) => ({ line, d })),
				nets: traceNets(
					buildNetlist(parseSchematic(source, { title: fenceTitle, bounds, labels, standard }))
				)
			})
		);
		readable.set(doc, made);
	}
	return made;
}
