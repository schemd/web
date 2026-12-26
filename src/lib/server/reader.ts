/** What the reader page needs for one guide, whichever package it is about. */
import { error } from '@sveltejs/kit';
import { firstLocalizedDocLine, localized, translator, type Locale } from '#lib/i18n/index.ts';
import { docManifest, hasDocTranslation, loadDoc, readerExamples } from './docs';
import { LIBRARIES } from './library-docs';
import { escapeHtml, OPEN_LABEL, OUTPUT_CAPTION } from './markdown';
import { messagesFor } from './message-catalog';
import { getRegistry } from './registry';
import { LATEST_DOCUMENTED_VERSION } from './versions';

/** One package in the contents list, at the line the reader is on or at its newest. */
interface Volume {
	readonly name: string;
	/** What stands between `/docs/` and the page. */
	readonly line: string;
	readonly slug: string;
	readonly pages: readonly {
		readonly slug: string;
		readonly label: string;
		readonly group: string;
	}[];
}

export async function readerPage(
	line: string,
	slug: string,
	/** The newest line of the same package. */
	newest: string,
	locale: Locale,
	pathname: string
) {
	const registry = await getRegistry();
	const manifest = docManifest(line, locale);
	const meta = manifest.find((page) => page.slug === slug);
	const doc = loadDoc(line, slug, locale);
	if (!meta || !doc) error(404, `No documentation page named ${slug}.`);
	const latestManifest = docManifest(newest, locale);
	const t = translator(messagesFor(pathname, locale));
	let html = doc.html
		.replaceAll(
			'href="/playground/latest?',
			`href="${localized('/playground/' + registry.latest, locale)}?`
		)
		.replaceAll(`>${OPEN_LABEL}</a>`, `>${t(OPEN_LABEL)}</a>`)
		.replaceAll(OUTPUT_CAPTION, OUTPUT_CAPTION.replace('Program output', t('Program output')));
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
	const library = line.split('/').length > 1 ? line.split('/')[0] : undefined;
	const volume = (name: string, packageSlug: string, at: string): Volume => ({
		name,
		line: at,
		slug: packageSlug,
		pages: docManifest(at, locale).map(({ slug, label, group }) => ({ slug, label, group }))
	});
	return {
		line,
		version: line.split('/').at(-1)!,
		newest,
		newestSlug: latestManifest.some((page) => page.slug === slug)
			? slug
			: (latestManifest[0]?.slug ?? 'overview'),
		contentLocale: hasDocTranslation(locale, line) ? locale : ('en' as Locale),
		firstLocalizedDocLine: library ? undefined : firstLocalizedDocLine(locale),
		latest: registry.latest,
		meta,
		manifest,
		volumes: [
			volume('@schemd/core', 'core', library ? LATEST_DOCUMENTED_VERSION : line),
			...LIBRARIES.map((entry) =>
				volume(
					entry.name,
					entry.slug,
					entry.library === library ? line : `${entry.library}/${entry.latest}`
				)
			)
		],
		doc: { html, sections: doc.sections, examples }
	};
}
export type ReaderPage = Awaited<ReturnType<typeof readerPage>>;
