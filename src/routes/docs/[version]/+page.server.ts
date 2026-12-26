import { localized, localeOf } from '#lib/i18n/index.ts';
import { redirect } from '@sveltejs/kit';
import { libraryAt } from '#lib/server/library-docs.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const page = libraryAt(params.version) ? 'latest' : 'overview';
	redirect(307, localized(`/docs/${params.version}/${page}${url.search}`, localeOf(url.pathname)));
};
