import { error, redirect } from '@sveltejs/kit';
import { localized, localeOf } from '#lib/i18n/index.ts';
import { companionGuide } from '#lib/server/companion-guide.ts';
import { libraryAt, resolveLibraryLine } from '#lib/server/library-docs.ts';
import { readerPage } from '#lib/server/reader.ts';
import { guide } from '#lib/server/rust-guide.ts';
import type { PageServerLoad } from './$types';

/** The guides that end with a whole Cargo project for a circuit the reader picks. */
function project(library: string, topic: string, id: string | null) {
	if (topic === 'getting-started' && (library === 'spice' || library === 'kicad'))
		return companionGuide(guide(id), library, id);
	if (library === 'rust' && (topic === 'getting-started' || topic === 'builder')) return guide(id);
}

export const load: PageServerLoad = async ({ params, url }) => {
	const locale = localeOf(url.pathname);
	const { topic } = params;
	const moved = params.library === 'rust' && (topic === 'spice' || topic === 'kicad');
	const entry = libraryAt(moved ? topic : params.library);
	if (!entry) error(404, `No package named ${params.library}.`);
	/* Both had one page among the Rust guides before they had guides of their own. */
	if (moved)
		redirect(308, localized(`/docs/${topic}/${entry.latest}/getting-started${url.search}`, locale));
	const line = resolveLibraryLine(entry, params.line);
	if (!line) error(404, `${entry.name} has no release named ${params.line}.`);
	if (line !== params.line)
		redirect(307, localized(`/docs/${entry.library}/${line}/${topic}${url.search}`, locale));
	const newest = `${entry.library}/${entry.latest}`;
	const page = await readerPage(`${entry.library}/${line}`, topic, newest, locale, url.pathname);
	return {
		...page,
		name: entry.name,
		slug: entry.slug,
		project: await project(entry.library, topic, url.searchParams.get('example'))
	};
};
