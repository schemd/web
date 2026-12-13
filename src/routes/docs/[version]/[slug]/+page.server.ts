import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { firstLocalizedDocLine, localeOf } from '#lib/i18n/index.ts';
import { docManifest, hasDocTranslation, loadDoc } from '#lib/server/docs.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { LATEST_DOCUMENTED_VERSION, resolveDocVersion } from '#lib/server/versions.ts';

export const load: PageServerLoad = async ({ params, url }) => {
	const locale = localeOf(url.pathname);
	const registry = await getRegistry();
	const version = resolveDocVersion(params.version);
	if (version === undefined) {
		error(404, `No documentation release named ${params.version}.`);
	}
	if (params.version === 'latest') {
		redirect(307, `/docs/${version}/${params.slug}`);
	}
	const manifest = docManifest(version, locale);
	const meta = manifest.find((page) => page.slug === params.slug);
	const doc = loadDoc(version, params.slug, locale);
	if (!meta || !doc) error(404, `No documentation page named ${params.slug}.`);
	const latestManifest = docManifest(LATEST_DOCUMENTED_VERSION, locale);
	const latestDocSlug = latestManifest.some((page) => page.slug === params.slug)
		? params.slug
		: (latestManifest[0]?.slug ?? 'overview');
	return {
		version,
		latestDocLine: LATEST_DOCUMENTED_VERSION,
		latestDocSlug,
		contentLocale: hasDocTranslation(locale, version) ? locale : 'en',
		firstLocalizedDocLine: firstLocalizedDocLine(locale),
		latest: registry.latest,
		meta,
		manifest,
		doc
	};
};
