import { describe, expect, it } from 'vitest';
import { messagesFor } from './message-catalog';
import { translator } from '#lib/i18n/index.ts';
import { getSimulation, listSimulationEnvironments } from './simulations';
import { renderSimulationTimeline } from './simulation-math';
import { timelineFor } from '#lib/simulation-timelines.ts';

describe('localized server content', () => {
	it('keeps dictionaries isolated by language and section', () => {
		const english = translator(messagesFor('/templates', 'en'));
		const spanish = translator(messagesFor('/es/templates', 'es'));
		const german = translator(messagesFor('/de/templates', 'de'));
		const french = translator(messagesFor('/fr/templates', 'fr'));
		expect(messagesFor('/unknown-one', 'en')).toBe(messagesFor('/unknown-two', 'en'));
		expect(english('Starter templates')).toBe('Starter templates');
		expect(spanish('Starter templates')).toBe('Plantillas iniciales');
		expect(german('Starter templates')).toBe('Einstiegsvorlagen');
		expect(french('Starter templates')).toBe('Modèles de départ');
		expect(translator(messagesFor('/templates', 'en'))('Starter templates')).toBe(
			'Starter templates'
		);
		for (const locale of ['es', 'de', 'fr'] as const)
			expect(JSON.stringify(messagesFor('/docs/1.7/overview', locale)).length).toBeLessThan(38_000);
		expect(translator(messagesFor('/playground/1.7.0', 'es'))('Whole number from 1 to 16')).toBe(
			'Número entero de 1 a 16'
		);
		expect(translator(messagesFor('/playground/1.7.0', 'de'))('Whole number from 1 to 16')).toBe(
			'Ganze Zahl von 1 bis 16'
		);
		expect(translator(messagesFor('/playground/1.7.0', 'fr'))('Whole number from 1 to 16')).toBe(
			'Entier de 1 à 16'
		);
	});
	for (const locale of ['es', 'de', 'fr'] as const) {
		it(`renders every ${locale} laboratory without corrupting mathematical notation`, () => {
			for (const environment of listSimulationEnvironments(locale)) {
				const simulation = getSimulation(environment.id, locale)!;
				const html = JSON.stringify([
					environment.pedagogy,
					simulation.modelHtml,
					simulation.summaryHtml,
					simulation.inventoryHtml,
					simulation.boundariesHtml,
					renderSimulationTimeline(timelineFor(environment.id), locale)
				]);
				expect(html, `${locale}:${environment.id}`).not.toContain('katex-error');
				expect(html, `${locale}:${environment.id}`).not.toContain('undefined');
			}
		});
	}
	it('translates teaching prose before rendering its markup', () => {
		const english = getSimulation('rc')!;
		for (const locale of ['es', 'de', 'fr'] as const) {
			const localized = getSimulation('rc', locale)!;
			expect(localized.pedagogy.prediction.promptHtml, locale).not.toBe(
				english.pedagogy.prediction.promptHtml
			);
			expect(localized.svg, locale).toBe(english.svg);
		}
	});
});
