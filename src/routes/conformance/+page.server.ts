import { playgroundHref } from '#lib/state-uri.ts';
import type { PageServerLoad } from './$types';
import { localeOf, translator } from '#lib/i18n/index.ts';
import { loadConformance } from '#lib/server/conformance.ts';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { findingText } from '#lib/server/netlist-text.ts';

/** The published corpus, checked against the compiler's own design rules. */
export const load: PageServerLoad = async ({ url }) => {
	const locale = localeOf(url.pathname);
	// The titles of the documented diagrams are in the catalogue of the examples page.
	const t = translator(messagesFor('/examples', locale));
	const report = loadConformance();
	return {
		totals: report.totals,
		byRule: report.byRule,
		reports: [false, true].map((expected) => ({
			expected,
			items: report.entries
				.filter((entry) =>
					expected ? entry.expected.length && entry.verdict === 'clean' : entry.verdict !== 'clean'
				)
				.map((entry) => {
					const title = t(entry.title);
					const diagnostics = (expected ? entry.expected : entry.diagnostics).map((finding) => ({
						...finding,
						message: findingText(finding, locale)
					}));
					return {
						id: entry.id,
						title,
						doc: entry.doc,
						verdict: entry.verdict,
						diagnostics,
						search: [title, entry.doc, ...diagnostics.map((d) => d.code)].join(' ').toLowerCase(),
						link: playgroundHref('latest', entry)
					};
				})
		}))
	};
};
