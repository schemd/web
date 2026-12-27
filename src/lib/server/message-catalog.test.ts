import { describe, expect, it } from 'vitest';
import { messagesFor } from './message-catalog';
import { translator } from '#lib/i18n/index.ts';
import { lessonOf } from './labs/index';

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
	it('sends no lesson text to the browser', () => {
		const lesson = lessonOf('rc').steps[0]!.title;
		expect(translator(messagesFor('/lab-text', 'de'))(lesson)).not.toBe(lesson);
		expect(translator(messagesFor('/simulations/1.10.1/rc', 'de'))(lesson)).toBe(lesson);
	});
});
