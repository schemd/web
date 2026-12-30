import { describe, expect, it } from 'vitest';
import { localeOf, localized, unlocalized, translator } from './index';
import { messagesFor } from '#lib/server/message-catalog.ts';
import { firstLocalizedDocLine, hasLocalizedDocs, isLocale } from './locales';

describe('language routes', () => {
	it('rejects unconfigured locale values', () => {
		for (const value of [null, {}, '__proto__', 'constructor', 'en/us', 'not-a-language'])
			expect(isLocale(value)).toBe(false);
		for (const code of ['en', 'es', 'de', 'fr']) expect(isLocale(code)).toBe(true);
	});
	it('preserves source queries and section hashes when changing languages', () => {
		const path = '/playground/1.7.0?code=abc&w=600#preview';
		for (const code of ['es', 'de', 'fr'] as const) {
			expect(localized(path, code)).toBe(`/${code}${path}`);
			expect(localized(localized(path, code), 'en')).toBe(path);
			expect(localized(`/${code}`, 'en')).toBe('/');
			expect(localeOf(`/${code}/docs/1.7/overview`)).toBe(code);
		}
		expect(localized('/de/templates', 'fr')).toBe('/fr/templates');
		expect(unlocalized('/estimate')).toBe('/estimate');
		expect(unlocalized('/design')).toBe('/design');
		expect(unlocalized('/frame')).toBe('/frame');
		expect(localeOf('/estimate')).toBe('en');
		expect(localeOf('/design')).toBe('en');
		expect(localeOf('/frame')).toBe('en');
	});
	it('reports localized documentation coverage by minor line', () => {
		expect(hasLocalizedDocs('en', '0.4')).toBe(true);
		expect(hasLocalizedDocs('es', '1.2')).toBe(true);
		expect(hasLocalizedDocs('es', '0.4')).toBe(false);
		expect(hasLocalizedDocs('de', '1.7')).toBe(true);
		expect(hasLocalizedDocs('de', '1.6')).toBe(false);
		expect(hasLocalizedDocs('fr', '1.7')).toBe(true);
		expect(hasLocalizedDocs('fr', '1.6')).toBe(false);
		expect(firstLocalizedDocLine('es')).toBe('1.2');
		expect(firstLocalizedDocLine('de')).toBe('1.7');
		expect(firstLocalizedDocLine('fr')).toBe('1.7');
	});
	it('does not localize APIs, assets, external links or anchors', () => {
		for (const path of [
			'https://example.com',
			'//example.com',
			'/api/compile',
			'/brand/mark.svg',
			'#pins'
		])
			for (const code of ['es', 'de', 'fr'] as const) expect(localized(path, code)).toBe(path);
	});
});
describe('message formatting', () => {
	const t = translator({
		Pins: 'Pines',
		'Search {0} kinds': 'Buscar entre {0} tipos',
		'Whole number from {0} to {1}': 'Entero entre {0} y {1}'
	});
	it('formats translated messages and numeric parameters', () => {
		expect(t('Pins')).toBe('Pines');
		expect(t('Search {0} kinds', [114])).toBe('Buscar entre 114 tipos');
		expect(t('Whole number from 1 to 16')).toBe('Entero entre 1 y 16');
		expect(t(12)).toBe(12);
	});
	it('rejects inherited message keys and preserves deliberate spacing', () => {
		expect(t('constructor')).toBe('constructor');
		expect(t(' Pins ')).toBe(' Pines ');
		expect(t('untranslated')).toBe('untranslated');
	});
	it('prefers a specific pattern to a broad one, in any catalog order', () => {
		const entries = [
			['{0} of {1}', '{0} von {1}'],
			['One of {0} values', 'Einer von {0} Werten']
		];
		for (const order of [entries, entries.toReversed()]) {
			const translate = translator(Object.fromEntries(order));
			expect(translate('One of 4 values')).toBe('Einer von 4 Werten');
			expect(translate('3 of 7')).toBe('3 von 7');
		}
	});
	it('does not translate the joining word of a sentence that has no entry', () => {
		const translate = translator({
			'{0} of {1}': '{0} von {1}',
			'Compilation error{0}: {1}': 'Kompilierungsfehler{0}: {1}'
		});
		const sentence = 'The same pair of terminals is connected more than once.';
		expect(translate(sentence)).toBe(sentence);
		expect(translate('Compilation error on line 2: Unknown kind.')).toBe(
			'Kompilierungsfehler on line 2: Unknown kind.'
		);
	});
	it('translates the option notes of a part page as a whole', () => {
		const notes = {
			es: ['Uno de 4 valores', 'Texto de 1 a 128 caracteres'],
			de: ['Einer von 4 Werten', 'Text mit 1 bis 128 Zeichen'],
			fr: ['Une valeur parmi 4', 'Texte de 1 à 128 caractères']
		};
		for (const code of ['es', 'de', 'fr'] as const) {
			const translate = translator(messagesFor('/components/testpoint', code));
			expect(translate('One of 4 values')).toBe(notes[code][0]);
			expect(translate('Text of 1 to 128 characters')).toBe(notes[code][1]);
		}
	});
});

describe('mathematical content', () => {
	it('preserves TeX numeric braces in exact messages and unknown prose', () => {
		const math = String.raw`The probability is $\tfrac{1}{8}$.`;
		const exact = translator({ [math]: math });
		expect(exact(math)).toBe(math);
		expect(translator({})(math)).toBe(math);
		expect(exact(' ')).toBe(' ');
	});
	it('preserves the query and hash on localized home pages', () => {
		for (const code of ['es', 'de', 'fr'] as const) {
			expect(localized(`/${code}?ref=docs#main`, 'en')).toBe('/?ref=docs#main');
			expect(localized('/?ref=docs#main', code)).toBe(`/${code}?ref=docs#main`);
		}
	});
});
