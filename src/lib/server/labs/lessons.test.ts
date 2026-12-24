import * as core from '@schemd/core';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../i18n/index.ts';
import { applyChanges } from '../../labs/bench.ts';
import { openLab, type OpenLab } from '../../labs/open.ts';
import { read } from '../../labs/readings.ts';
import { LAB_IDS, getBoard, getLab, labSource, lessonOf, listLabs, type LabId } from './index.ts';

function run(source: string | undefined, title: string): OpenLab {
	expect(source, `${title}: the change finds its line`).toBeDefined();
	const lab = openLab(core, source!, title);
	if (!lab.ok) throw new Error(`${title}: ${lab.message}`);
	expect(lab.run.problems, title).toEqual([]);
	return lab;
}
function readingOf(id: LabId, name: string, edits: Parameters<typeof applyChanges>[1] = []) {
	const lab = run(applyChanges(labSource(id), edits), id);
	const reading = lessonOf(id).readings.find((item) => item.name === name)!;
	return read(lab.run, reading, new Map(lab.buses.map((bus) => [bus.name, bus.nets])));
}

describe('lab lessons', () => {
	for (const id of LAB_IDS)
		it(`${id}: runs as it comes, after every change and with every fault`, () => {
			const lesson = lessonOf(id);
			const source = labSource(id);
			const lab = run(source, id);
			const nets = new Set(lab.run.tracks.map((track) => track.name));
			const sections = new Set(lab.sections.map((section) => section.name));
			for (const step of lesson.steps) {
				if (step.section) expect(sections, step.title).toContain(step.section);
				if (step.follow) expect(nets, step.title).toContain(step.follow);
				if (step.change)
					run(applyChanges(source, step.change.edits), `${id}: ${step.change.label}`);
			}
			for (const fault of lesson.faults)
				run(applyChanges(source, fault.edits), `${id}: ${fault.symptom}`);
			expect(lesson.faults.length).toBeGreaterThan(0);
			expect(lesson.limits.length).toBeGreaterThan(0);
		});

	it('teaches the numbers that its circuits give', () => {
		const sine = labSource('rc').match(/^source:V1 "[^"]+"/m)![0];
		expect(readingOf('rc', 'Output amplitude')).toBeCloseTo(Math.SQRT1_2, 1);
		expect(
			readingOf('rc', 'Output amplitude', [{ find: sine, put: sine.replace(/160 Hz/, '1.6 kHz') }])
		).toBeCloseTo(0.1, 2);
		expect(readingOf('timer', 'Frequency')! / 138).toBeCloseTo(1, 1);
		expect(readingOf('grover', lessonOf('grover').readings[0]!.name)).toBeCloseTo(0.945, 2);
	});

	for (const { code } of LANGUAGES)
		it(`opens every lab in ${code} with its own headings and formulas`, () => {
			for (const id of LAB_IDS) {
				const page = getLab(id, code);
				const html = page.steps.map((step) => step.html).join('');
				expect(html, id).not.toMatch(/katex-error|undefined|[$`]/);
				for (const edits of [
					...page.steps.flatMap((step) => (step.change ? [step.change.edits] : [])),
					...page.faults.map((fault) => fault.edits)
				])
					expect(applyChanges(page.source, edits), id).toBeDefined();
				const names = new Set(page.opened.sections.map((section) => section.name));
				for (const step of page.steps) if (step.section) expect(names).toContain(step.section);
				if (code !== 'en') expect(page.question, id).not.toBe(lessonOf(id).question);
			}
			expect(listLabs(code)).toHaveLength(LAB_IDS.length);
		});

	it('starts your own circuit with one that runs', () => {
		expect(getBoard('en').opened.run.problems).toEqual([]);
		expect(labSource('new')).toContain('1 µF');
	});
	it('never runs a linked source on the server', () => {
		const board = getBoard('en', 'not schemd at all');
		expect(board.source).toBe('not schemd at all');
		expect(board.opened.run.problems).toEqual([]);
	});
});
