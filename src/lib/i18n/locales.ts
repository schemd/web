/** Enable a language here once its translations are available. Names are autonyms. */
export const LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'es', name: 'Español' },
	{ code: 'de', name: 'Deutsch' },
	{ code: 'fr', name: 'Français' }
] as const;

export type Locale = (typeof LANGUAGES)[number]['code'];
export type TranslatedLocale = Exclude<Locale, 'en'>;
export const DEFAULT_LOCALE: Locale = 'en';

export const INTL_LOCALE: Readonly<Record<Locale, string>> = {
	en: 'en-US',
	es: 'es-ES',
	de: 'de-DE',
	fr: 'fr-FR'
};

export const OG_LOCALE: Readonly<Record<Locale, string>> = {
	en: 'en_US',
	es: 'es_ES',
	de: 'de_DE',
	fr: 'fr_FR'
};

/** Minor documentation lines that ship a full localized corpus for each non-English locale. */
export const LOCALIZED_DOC_LINES: Readonly<Record<TranslatedLocale, readonly string[]>> = {
	es: ['1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '1.9', '1.10', '1.11', '1.12'],
	de: ['1.7', '1.8', '1.9', '1.10', '1.11', '1.12'],
	fr: ['1.7', '1.8', '1.9', '1.10', '1.11', '1.12']
};

export function isLocale(value: unknown): value is Locale {
	return LANGUAGES.some((language) => language.code === value);
}

export function hasLocalizedDocs(locale: Locale, line: string): boolean {
	if (locale === 'en') return true;
	return LOCALIZED_DOC_LINES[locale].includes(line);
}

export function firstLocalizedDocLine(locale: Locale): string | undefined {
	if (locale === 'en') return undefined;
	return LOCALIZED_DOC_LINES[locale][0];
}
