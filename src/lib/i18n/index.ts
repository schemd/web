import { getContext, setContext } from 'svelte';
import { messageKey } from './message-key';
import {
	DEFAULT_LOCALE,
	LANGUAGES,
	firstLocalizedDocLine,
	hasLocalizedDocs,
	INTL_LOCALE,
	isLocale,
	LOCALIZED_DOC_LINES,
	OG_LOCALE,
	type Locale,
	type TranslatedLocale
} from './locales';

export {
	DEFAULT_LOCALE,
	LANGUAGES,
	firstLocalizedDocLine,
	hasLocalizedDocs,
	INTL_LOCALE,
	isLocale,
	LOCALIZED_DOC_LINES,
	OG_LOCALE,
	type Locale,
	type TranslatedLocale
};
export type Messages = Readonly<Record<string, string>>;
export interface LanguageData {
	locale: Locale;
	messages: Messages;
}
const CONTEXT = Symbol('schemd.language');

export function localeOf(pathname: string): Locale {
	const prefix = pathname.split(/[/?#]/)[1];
	return LANGUAGES.find((language) => language.code === prefix)?.code ?? DEFAULT_LOCALE;
}
export function unlocalized(pathname: string): string {
	const locale = localeOf(pathname);
	const bare = (locale === DEFAULT_LOCALE ? pathname : pathname.slice(locale.length + 1)) || '/';
	return /^[?#]/.test(bare) ? '/' + bare : bare;
}
export function localized(path: string, locale: Locale): string {
	if (
		!path.startsWith('/') ||
		path.startsWith('//') ||
		/^\/(?:api|brand|favicon|locale|embed|llms\.txt|llms-full\.txt|SKILL\.md)(?:\/|\.|$)/.test(path)
	)
		return path;
	const bare = unlocalized(path);
	return locale === DEFAULT_LOCALE
		? bare
		: `/${locale}${bare === '/' ? '' : bare.startsWith('/?') || bare.startsWith('/#') ? bare.slice(1) : bare}`;
}

/** How much of a pattern is fixed text rather than placeholders. */
function fixedLength(pattern: string): number {
	return pattern.replace(/\{\d+\}/g, '').length;
}

/** Message formatting is shared by SSR and hydration; source code never enters it. */
export function translator(messages: Messages) {
	let patterns: { expression: RegExp; value: string }[] | undefined;
	return function translate<T>(
		input: T,
		values?: readonly unknown[]
	): T extends string ? string : T {
		if (typeof input !== 'string') return input as T extends string ? string : T;
		const normalized = input.replace(/\s+/g, ' ').trim();
		if (!normalized) return input as T extends string ? string : T;
		const key = Object.hasOwn(messages, normalized) ? normalized : messageKey(normalized);
		const found = Object.hasOwn(messages, key);
		let result = found ? messages[key]! : normalized;
		if (!found && values === undefined && Object.keys(messages).length) {
			patterns ??= Object.entries(messages)
				.filter(([key]) => key.includes('{0}'))
				// Most fixed text first, so "One of {0} values" is tried before "{0} of {1}".
				.sort(([a], [b]) => fixedLength(b) - fixedLength(a))
				.map(([key, value]) => ({
					expression: new RegExp(
						'^' +
							// "{0} of {1}" joins two values. It must not take in a whole sentence.
							(/^\{\d+\}.*\{\d+\}$/.test(key) ? '(?!.*\\.$)' : '') +
							key
								.split(/\{\d+\}/)
								.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
								.join('(.+?)') +
							'$'
					),
					value
				}));
			for (const pattern of patterns) {
				const match = pattern.expression.exec(normalized);
				if (match) {
					result = pattern.value.replace(
						/\{(\d+)\}/g,
						(placeholder, index: string) => match[Number(index) + 1] ?? placeholder
					);
					break;
				}
			}
		}
		if (values)
			result = result.replace(/\{(\d+)\}/g, (placeholder, index: string) =>
				Number(index) < values.length ? String(values[Number(index)] ?? '') : placeholder
			);
		return ((input.match(/^\s*/)?.[0] ?? '') +
			result +
			(input.match(/\s*$/)?.[0] ?? '')) as T extends string ? string : T;
	};
}

export function provideLanguage(data: () => LanguageData) {
	let previous: Messages | undefined;
	let translate = translator({});
	const language = {
		locale: () => data().locale,
		t: <T>(input: T, values?: readonly unknown[]) => {
			if (previous !== data().messages) {
				previous = data().messages;
				translate = translator(previous);
			}
			return translate(input, values);
		},
		href: (path: string) => localized(path, data().locale)
	};
	setContext(CONTEXT, language);
	return language;
}
export function useLanguage(): ReturnType<typeof provideLanguage> {
	return (
		getContext(CONTEXT) ?? { locale: () => 'en', t: translator({}), href: (path: string) => path }
	);
}
