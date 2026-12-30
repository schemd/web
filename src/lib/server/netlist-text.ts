/**
 * What the compiler says about a circuit, in the language of the page.
 *
 * `@schemd/core` writes English sentences, and their number words and plurals cannot be looked up
 * one by one. The other languages are written here from the same netlist, with counts after a
 * colon, so that no language needs its own plural rules. The names of parts stay as they are in
 * the source.
 */
import type { SchematicDiagnostic, SchematicNetlist, SchematicRuleCode } from '@schemd/core';
import { describeNetlist } from '@schemd/core/describe';
import { mathLabelText } from '@schemd/core/math-label';
import { DEFAULT_LOCALE, INTL_LOCALE, translator, type Locale } from '#lib/i18n/index.ts';
import { messagesFor } from './message-catalog.ts';

export interface NetlistText {
	readonly headline: string;
	readonly inventory: string;
	/** One sentence for each net, in the order of the nets. */
	readonly connections: readonly string[];
}

/** These texts never go to the browser as a catalogue, so they have a section of their own. */
const words = (locale: Locale) => translator(messagesFor('/netlist-text', locale));
const joiner = (locale: Locale) => {
	const format = new Intl.ListFormat(INTL_LOCALE[locale], { type: 'conjunction' });
	return (items: Iterable<string>) => format.format(items);
};

export function netlistText(netlist: SchematicNetlist, locale: Locale): NetlistText {
	const english = describeNetlist(netlist);
	if (locale === DEFAULT_LOCALE) return english;
	const t = words(locale);
	const list = joiner(locale);
	const { nodes, nets } = netlist;

	const counts = [nodes.length, nets.length];
	const domains = english.domains.map((domain) => t(domain));
	const named = nodes.map(({ id, kind, label }) => {
		const text = mathLabelText(label).trim();
		return `${kind} ${id}` + (text && text !== id ? ` (${text})` : '');
	});
	return {
		headline: domains.length
			? t('Parts: {0}. Nets: {1}. Signals: {2}.', [...counts, list(domains)])
			: t('Parts: {0}. Nets: {1}. No wire carries a signal.', counts),
		inventory: named.length
			? t('The diagram contains {0}.', [list(named)])
			: t('The diagram declares no components.'),
		connections: nets
			.filter((net) => net.terminals.length)
			.map(({ name, terminals }) => {
				const ends = list(terminals.map((end) => `${end.componentId}.${end.port}`));
				if (terminals.length === 1)
					return name === undefined
						? t('An unnamed net reaches only {0}.', [ends])
						: t('Net {0} reaches only {1}.', [name, ends]);
				return name === undefined
					? t('An unnamed net ties {0}.', [ends])
					: t('Net {0} ties {1}.', [name, ends]);
			})
	};
}

/** The sentence of each design rule. A new rule in the compiler is a type error here. */
const FINDINGS: Readonly<Record<SchematicRuleCode, string>> = {
	'shorted-supply': 'Net {0} ties supply rails {1} together.',
	'width-mismatch': 'Net {0} declares widths {1}.',
	'domain-mismatch': 'Net {0} mixes the {1} domains.',
	'unconnected-component': 'Component {0} takes part in no connection.',
	'duplicate-connection': '{0} and {1} are already connected on line {2}.',
	'multiple-drivers': 'Net {0} is driven by {1}.',
	'disconnected-subcircuit': 'The diagram contains {0} independent connected groups.'
};

/** One finding of `verifyNetlist`. A sentence of an unknown form stays in English. */
export function findingText(
	{ code, message }: Pick<SchematicDiagnostic, 'code' | 'message'>,
	locale: Locale
): string {
	const sentence = FINDINGS[code];
	if (locale === DEFAULT_LOCALE || !sentence) return message;
	const form = sentence
		.split(/\{\d\}/)
		.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('(.+?)');
	const values = new RegExp(`^${form}$`).exec(message)?.slice(1);
	if (!values) return message;
	const t = words(locale);
	const list = joiner(locale);
	if (code === 'width-mismatch' || code === 'domain-mismatch')
		values[1] = list(values[1]!.split(' and ').map((value) => t(value)));
	return t(sentence, values);
}
