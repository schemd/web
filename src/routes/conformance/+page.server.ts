import { playgroundHref } from '#lib/state-uri.ts';
import type { PageServerLoad } from './$types';
import { loadConformance } from '#lib/server/conformance.ts';

/** The published corpus, checked against the compiler's own design rules. */
export const load: PageServerLoad = async () => {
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
					const diagnostics = expected ? entry.expected : entry.diagnostics;
					return {
						id: entry.id,
						title: entry.title,
						doc: entry.doc,
						verdict: entry.verdict,
						diagnostics,
						search: [entry.title, entry.doc, ...diagnostics.map((d) => d.code)]
							.join(' ')
							.toLowerCase(),
						link: playgroundHref('latest', entry)
					};
				})
		}))
	};
};
