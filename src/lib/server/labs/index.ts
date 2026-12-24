/** Read the lessons, compile their sources, and hand a page everything in one language. */
import { createHash } from 'node:crypto';
import * as core from '@schemd/core';
import katex from 'katex';
import { translator, type Locale } from '../../i18n/index.ts';
import { readBench } from '../../labs/bench.ts';
import { LAB_IDS, isLabId, type LabId } from '../../labs/ids.ts';
import { openLab, unopened, type OpenLab } from '../../labs/open.ts';
import type { LabPage } from '../../labs/types.ts';
import { messagesFor } from '../message-catalog.ts';
import { ANALOGUE } from './analogue.ts';
import { BOARD } from './board.ts';
import { DIGITAL } from './digital.ts';
import type { Lesson } from './lesson.ts';
import { QUANTUM } from './quantum.ts';

export { LAB_IDS, isLabId, type LabId };

const LESSONS = { ...DIGITAL, ...ANALOGUE, ...QUANTUM } as Record<LabId, Lesson>;
const FILES = import.meta.glob<string>('../../labs/sources/*.schemd', {
	query: '?raw',
	import: 'default',
	eager: true
});
export const labSource = (id: LabId | 'new'): string =>
	FILES[`../../labs/sources/${id}.schemd`]!.trimEnd();
export const lessonOf = (id: LabId): Lesson => LESSONS[id];

/** Lesson texts never go to the browser as a catalogue, so they have a section of their own. */
const words = (locale: Locale) => translator(messagesFor('/lab-text', locale));

const escape = (text: string) =>
	text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Formulas and code in a lesson's text. */
/** Each paragraph is one message for the translators. */
export function prose(text: string, t: (text: string) => string = (same) => same): string {
	return text
		.split('\n\n')
		.map((paragraph) => {
			const html = t(paragraph)
				.split(/(\$[^$]+\$|`[^`]+`)/)
				.map((piece) =>
					piece.startsWith('$')
						? katex.renderToString(piece.slice(1, -1), { throwOnError: true })
						: piece.startsWith('`')
							? '<code>' + escape(piece.slice(1, -1)) + '</code>'
							: escape(piece)
				)
				.join('');
			return '<p>' + html + '</p>';
		})
		.join('');
}

/** Section headings are comments in the source. They are translated with the lesson. */
function headings(source: string, locale: Locale): string {
	const t = words(locale);
	return source.replace(/^\/\/# (.+)$/gm, (_, name: string) => '//# ' + t(name));
}

const opened = new Map<string, OpenLab>();
function open(id: string, source: string, title: string, locale: Locale): OpenLab {
	const key = locale + ':' + id;
	const known = opened.get(key);
	if (known) return known;
	const lab = openLab(core, source, title);
	if (!lab.ok) throw new Error(`The source of ${id} does not compile: ${lab.message}`);
	const { run } = lab;
	/* The traces are large, and the browser makes its own. The tables are small and help at once. */
	const kept: OpenLab = {
		...lab,
		run: {
			...run,
			at: [0, run.at.at(-1)!] as unknown as Float64Array,
			values: {},
			currents: {},
			events: [],
			quantum: undefined,
			flags: undefined,
			steps: undefined
		}
	};
	opened.set(key, kept);
	return kept;
}

export interface LabCard {
	readonly id: LabId;
	readonly index: string;
	readonly track: Lesson['track'];
	readonly title: string;
	readonly question: string;
	readonly summary: string;
	readonly after: readonly LabId[];
	readonly parts: number;
	readonly nets: number;
	/** How many steps its lesson has. */
	readonly steps: number;
}
const shape = (id: LabId) => {
	const text = labSource(id);
	const nets = new Set([...text.matchAll(/\bnet=([\w-]+)/g)].map((found) => found[1]));
	const { lines } = readBench(text);
	const qubits = [...text.matchAll(/^prepare:/gm)].length;
	return { parts: lines.size, nets: nets.size || qubits };
};
export function listLabs(locale: Locale): LabCard[] {
	const t = words(locale);
	return LAB_IDS.map((id, index) => {
		const { track, title, question, summary, after, steps } = lessonOf(id);
		return {
			id,
			index: String(index + 1).padStart(2, '0'),
			track,
			title: t(title),
			question: t(question),
			summary: t(summary),
			after,
			steps: steps.length,
			...shape(id)
		};
	});
}

function pageOf(id: string, lesson: Lesson, english: string, locale: Locale): LabPage {
	const t = words(locale);
	const source = headings(english, locale);
	const bench = readBench(english);
	/* A change that names a section heading must find it in the translated source. */
	const edits = (changes: Lesson['faults'][number]['edits']) =>
		changes.map(({ find, put }) => ({ find: headings(find, locale), put: headings(put, locale) }));
	const { lanes, views, knobs, sweep, along, spectrum } = lesson;
	return {
		lanes,
		views,
		knobs,
		sweep,
		along,
		spectrum,
		id,
		title: t(lesson.title),
		question: t(lesson.question),
		source,
		readings: lesson.readings.map((reading) => ({ ...reading, name: t(reading.name) })),
		steps: lesson.steps.map(({ text, ...step }) => ({
			...step,
			title: t(step.title),
			html: prose(text, t),
			/* What the text names in code is what the reader looks for. */
			frame:
				step.frame ??
				[...text.matchAll(/`([\w-]+)`/g)].flatMap(([, name]) =>
					bench.lines.has(name!) ? [name!] : []
				),
			section: step.section && t(step.section),
			change: step.change && { label: t(step.change.label), edits: edits(step.change.edits) },
			ask: step.ask && {
				...step.ask,
				question: t(step.ask.question),
				answers: step.ask.answers.map((answer) => t(answer)),
				why: t(step.ask.why)
			}
		})),
		faults: lesson.faults.map((fault) => ({
			symptom: t(fault.symptom),
			why: t(fault.why),
			edits: edits(fault.edits)
		})),
		limits: lesson.limits.map((limit) => t(limit)),
		opened: open(id, source, t(lesson.title), locale)
	};
}
export const getLab = (id: LabId, locale: Locale): LabPage =>
	pageOf(id, lessonOf(id), labSource(id), locale);

/** Links from the earlier lab builder hold a JSON manifest. Only its circuit still has a use. */
function circuitOf(linked: string): { source?: string; old?: true } {
	if (!linked.trimStart().startsWith('{')) return { source: linked };
	try {
		const { source } = JSON.parse(linked) as { source?: unknown };
		return typeof source === 'string' && source.trim() ? { source, old: true } : {};
	} catch {
		return {};
	}
}
/**
 * The empty board, or the circuit from a link. The browser alone runs a circuit from a link, so
 * the page is sent without a drawing. Null stands for a link that cannot be decoded.
 */
export function getBoard(locale: Locale, linked?: string | null): LabPage {
	const page = pageOf('new', BOARD, labSource('new'), locale);
	if (linked === undefined) return page;
	const t = words(locale);
	const { source, old } = linked === null ? {} : circuitOf(linked);
	if (source === undefined)
		return {
			...page,
			notice: t('This link does not hold a circuit that can be read, so the lab shows its own.')
		};
	return {
		...page,
		source,
		opened: unopened,
		linked: 'link:' + createHash('sha256').update(source).digest('base64url').slice(0, 16),
		notice: old && t('This link comes from the earlier lab builder. Only its circuit is kept here.')
	};
}
