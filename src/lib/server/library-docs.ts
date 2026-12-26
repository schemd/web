/**
 * Guides for the packages around `@schemd/core`, each on its own release line.
 *
 * `content/packages/json/0.1/*.md` is served at `/docs/json/0.1/*`, with its translations in
 * `content/packages/<locale>/json/0.1`. A new minor of a package is a new folder, and the older
 * lines stay served. The corpus is apart from `content/schemd` because the conformance suite
 * numbers every drawing there.
 */
import { PACKAGES } from '../packages/catalog.ts';
import type { Locale } from '../i18n/index.ts';
import { compareVersionsDesc, resolveLine } from './versions';

const sources = import.meta.glob<string>('/src/lib/content/packages/**/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});
const PLACE = /\/packages\/(?:(es|de|fr)\/)?([a-z]+\/\d+\.\d+)\/[^/]+$/;

const byPlace = new Map<string, Record<string, string>>();
for (const [path, raw] of Object.entries(sources)) {
	const [, locale = 'en', line] = PLACE.exec(path) ?? [];
	if (!line) throw new Error(`${path} is not in a folder for one release line of a package.`);
	const place = `${locale}/${line}`;
	const pages = byPlace.get(place) ?? {};
	pages[path] = raw;
	byPlace.set(place, pages);
}

export const librarySources = (line: string, locale: Locale) => byPlace.get(`${locale}/${line}`);

/** The Rust compiler's guides were at `/docs/rust` before the other packages had any. */
const segment = (slug: string) => (slug === 'core-rs' ? 'rust' : slug);

/** The packages with guides, in the order of the package list. */
export const LIBRARIES = PACKAGES.filter(({ slug }) => slug !== 'core').map(({ slug, name }) => {
	const library = segment(slug);
	const lines = [...byPlace.keys()]
		.filter((place) => place.startsWith(`en/${library}/`))
		.map((place) => place.split('/')[2]!)
		.sort(compareVersionsDesc);
	if (!lines.length) throw new Error(`${name} has no guides in content/packages/${library}.`);
	return { library, slug, name, lines, latest: lines[0]! };
});
export type Library = (typeof LIBRARIES)[number];

/** Every line of every package, such as `json/0.1`. */
export const LIBRARY_LINES: readonly string[] = LIBRARIES.flatMap(({ library, lines }) =>
	lines.map((line) => `${library}/${line}`)
);

export const libraryAt = (library: string): Library | undefined =>
	LIBRARIES.find((entry) => entry.library === library);
export const libraryOf = (slug: string): Library | undefined =>
	LIBRARIES.find((entry) => entry.slug === slug);
export const resolveLibraryLine = (entry: Library, parameter: string) =>
	resolveLine(entry.lines, parameter);
