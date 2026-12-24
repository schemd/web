import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { firstLocalizedDocLine, localeOf, localized, translator } from '#lib/i18n/index.ts';
import { docManifest, hasDocTranslation, loadDoc, readerExamples } from '#lib/server/docs.ts';
import { escapeHtml, OPEN_LABEL } from '#lib/server/markdown.ts';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { rustTopics } from '#lib/server/rust-guide.ts';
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
	const t = translator(messagesFor(url.pathname, locale));
	let html = doc.html
		.replaceAll(
			'href="/playground/latest?',
			`href="${localized('/playground/' + registry.latest, locale)}?`
		)
		.replaceAll(`>${OPEN_LABEL}</a>`, `>${t(OPEN_LABEL)}</a>`);
	// Every language shares one set of drawings, so their names are translated here.
	const examples = readerExamples(doc).map((example) => {
		const title = t(example.fenceTitle);
		if (title === example.fenceTitle) return example;
		const [from, to] = [escapeHtml(example.fenceTitle), escapeHtml(title)];
		html = html
			.replaceAll(`<figcaption>${from}`, `<figcaption>${to}`)
			.replaceAll(`>${from}</title>`, `>${to}</title>`)
			.replaceAll(`>${from}</summary>`, `>${to}</summary>`)
			.replaceAll(`aria-label="${from}"`, `aria-label="${to}"`);
		return { ...example, fenceTitle: title };
	});
	return {
		version,
		latestDocLine: LATEST_DOCUMENTED_VERSION,
		latestDocSlug,
		contentLocale: hasDocTranslation(locale, version) ? locale : 'en',
		firstLocalizedDocLine: firstLocalizedDocLine(locale),
		latest: registry.latest,
		meta,
		manifest,
		rustTopics,
		doc: { html, sections: doc.sections, examples }
	};
};
