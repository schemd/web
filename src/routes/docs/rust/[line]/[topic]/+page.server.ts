import { error, redirect } from '@sveltejs/kit';
import { localized, localeOf } from '#lib/i18n/index.ts';
import { docManifest } from '#lib/server/docs.ts';
import { companionGuide, isCompanion } from '#lib/server/companion-guide.ts';
import { guide, rustLine } from '#lib/server/rust-guide.ts';
import { LATEST_DOCUMENTED_VERSION } from '#lib/server/versions.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url }) => {
	const locale = localeOf(url.pathname);
	if (params.line === 'latest')
		redirect(307, localized('/docs/rust/' + rustLine + '/' + params.topic + url.search, locale));
	if (params.line !== rustLine) error(404, 'Unknown schemd-core documentation line');
	const id = url.searchParams.get('example');
	const page = guide(params.topic, id);
	return {
		...(isCompanion(params.topic) ? await companionGuide(page, params.topic, id) : page),
		docLine: LATEST_DOCUMENTED_VERSION,
		pages: docManifest(LATEST_DOCUMENTED_VERSION, locale)
	};
};
