import { playgroundHref } from '#lib/state-uri.ts';
import type { PageServerLoad } from './$types';
import { CIRCUITS } from '#lib/circuits.ts';
import { localeOf, translator } from '#lib/i18n/index.ts';
import { docManifest } from '#lib/server/docs.ts';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { escapeHtml } from '#lib/server/markdown.ts';
import { loadGallery } from '#lib/server/gallery.ts';
import { specimen } from '#lib/server/packages.ts';
import { getRegistry } from '#lib/server/registry.ts';
import { templateGallery } from '#lib/server/templates.ts';
import { LATEST_DOCUMENTED_VERSION } from '#lib/server/versions.ts';

export const load: PageServerLoad = async ({ url }) => {
	const { latest } = await getRegistry();
	const locale = localeOf(url.pathname);
	const pages = docManifest(LATEST_DOCUMENTED_VERSION, locale);
	const t = translator(messagesFor(url.pathname, locale));
	// The compiler writes the English name into the drawing, where screen readers find it.
	const named = (svg: string, title: string) =>
		svg
			.replace(`>${escapeHtml(title)}</title>`, `>${escapeHtml(t(title))}</title>`)
			.replace(`<figcaption>${escapeHtml(title)}`, `<figcaption>${escapeHtml(t(title))}`);
	const first = await Promise.all(CIRCUITS.map(specimen));
	return {
		items: [
			...first.map(({ id, prepared, drawing }) => ({
				id: 'start-' + id,
				title: prepared.title,
				group: 'Start here',
				svg: named(drawing.svg, prepared.title),
				source: prepared.source,
				href: playgroundHref(latest, { source: prepared.source, ...prepared.fence })
			})),
			...templateGallery(latest, locale).map(({ id, title, description, svg, source, href }) => ({
				id,
				title,
				description,
				group: 'Templates',
				svg,
				source,
				href
			})),
			...loadGallery().map((item) => ({
				id: item.id,
				title: item.title,
				group: pages.find((page) => page.slug === item.doc)?.label ?? item.doc,
				doc: item.doc,
				svg: named(item.svg, item.title),
				source: item.source,
				href: playgroundHref(latest, item)
			}))
		],
		latest
	};
};
