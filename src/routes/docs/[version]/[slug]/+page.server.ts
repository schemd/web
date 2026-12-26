import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { localeOf, localized } from '#lib/i18n/index.ts';
import { docManifest } from '#lib/server/docs.ts';
import { libraryAt, resolveLibraryLine } from '#lib/server/library-docs.ts';
import { readerPage } from '#lib/server/reader.ts';
import { LATEST_DOCUMENTED_VERSION, resolveDocVersion } from '#lib/server/versions.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const locale = localeOf(url.pathname);
	/* `/docs/json/0.1` names a package and a line, and its guides start at the first page. */
	const library = libraryAt(params.version);
	const line = library && resolveLibraryLine(library, params.slug);
	if (line)
		redirect(
			307,
			localized(
				`/docs/${params.version}/${line}/${docManifest(`${params.version}/${line}`)[0]!.slug}${url.search}`,
				locale
			)
		);
	const version = resolveDocVersion(params.version);
	if (version === undefined) {
		error(404, `No documentation release named ${params.version}.`);
	}
	if (params.version === 'latest') {
		redirect(307, localized(`/docs/${version}/${params.slug}${url.search}`, locale));
	}
	return readerPage(version, params.slug, LATEST_DOCUMENTED_VERSION, locale, url.pathname);
};
