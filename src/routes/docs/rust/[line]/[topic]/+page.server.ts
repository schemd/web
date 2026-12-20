import { error, redirect } from '@sveltejs/kit';
import { guide, rustLine } from '#lib/server/rust-guide.ts';
import { localized, localeOf } from '#lib/i18n/index.ts';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = ({ params, url }) => {
	if (params.line === 'latest')
		redirect(
			307,
			localized('/docs/rust/' + rustLine + '/' + params.topic + url.search, localeOf(url.pathname))
		);
	if (params.line !== rustLine) error(404, 'Unknown schemd-core documentation line');
	return guide(params.topic, url.searchParams.get('example'));
};
