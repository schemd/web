import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	latestPlaygroundDraft,
	PLAYGROUND_DRAFT_SESSION_KEY,
	playgroundDraftKey,
	serializePlaygroundDraft
} from './playground-draft';
import {
	draftIsStale,
	parsePlaygroundView,
	playgroundViewKey,
	serializePlaygroundView,
	type PlaygroundView
} from './playground-view';

const workspace = {
	source: 'port:A #blue',
	width: 760,
	height: 440,
	title: 'T',
	mode: 'full' as const
};
const view: PlaygroundView = {
	editor: 'json',
	json: '{}',
	spice: 'V1 a 0 5',
	kicad: '(kicad_sch)',
	titles: { spice: 'Divider' },
	tex: { tex: '\\draw', title: 'T', strict: true, labels: 'id' },
	bases: { json: JSON.stringify(workspace) },
	followed: 'vout',
	nets: [{ key: 'vout', name: 'vout', colour: 3, stripe: 1, pins: ['R1.out'] }]
};

describe('what a playground tab was looking at', () => {
	it('sits beside the draft it belongs to', () => {
		expect(playgroundViewKey(playgroundDraftKey('1.9.0', 'tab_01234567')!)).toBe(
			'schemd.playground.view.v1:1.9.0:tab_01234567'
		);
	});
	it('survives a round trip', () => {
		expect(parsePlaygroundView(serializePlaygroundView(view))).toEqual(view);
	});
	it('drops fields that are not what they should be', () => {
		const odd = {
			...view,
			json: 7,
			kicad: {},
			titles: { json: 2, x: 'y' },
			tex: 'x',
			bases: [],
			followed: null,
			nets: [{ key: 'a' }, 3]
		};
		expect(parsePlaygroundView(JSON.stringify(odd))).toEqual({
			editor: 'json',
			spice: view.spice,
			titles: {},
			bases: {},
			followed: '',
			nets: []
		});
		for (const raw of [null, '', '[]', '{', '{"editor":"gerber"}'])
			expect(parsePlaygroundView(raw)).toBeUndefined();
	});
	it('calls a draft stale only when its document changed', () => {
		const base = JSON.stringify(workspace);
		expect(draftIsStale(undefined, workspace)).toBe(false);
		expect(draftIsStale(base, workspace)).toBe(false);
		expect(draftIsStale(base, { ...workspace, title: 'U' })).toBe(true);
	});
});

describe('the circuit a package example can borrow', () => {
	afterEach(() => vi.unstubAllGlobals());
	const store = (entries: Record<string, string>) => ({
		length: Object.keys(entries).length,
		key: (index: number) => Object.keys(entries)[index] ?? null,
		getItem: (key: string) => entries[key] ?? null
	});
	const draft = (source: string, ago: number) =>
		serializePlaygroundDraft({ ...workspace, source }, Date.now() - ago);
	const slot = (version: string, id: string) => playgroundDraftKey(version, id)!;

	it("is this tab's newest, whatever release it was drawn with", () => {
		vi.stubGlobal('sessionStorage', store({ [PLAYGROUND_DRAFT_SESSION_KEY]: 'tab_mine0000' }));
		vi.stubGlobal(
			'localStorage',
			store({
				[slot('1.9.0', 'tab_mine0000')]: draft('port:OLD #blue', 9_000),
				[slot('1.8.2', 'tab_mine0000')]: draft('port:MINE #blue', 5_000),
				[slot('1.9.0', 'tab_other000')]: draft('port:OTHER #blue', 10)
			})
		);
		expect(latestPlaygroundDraft()?.source).toBe('port:MINE #blue');
	});
	it('is otherwise the newest in the browser, and nothing when storage is closed', () => {
		vi.stubGlobal('sessionStorage', store({}));
		vi.stubGlobal(
			'localStorage',
			store({
				unrelated: '{}',
				[slot('1.9.0', 'tab_other000')]: draft('port:NEW #blue', 10),
				[slot('1.9.0', 'tab_older000')]: draft('port:OLD #blue', 9_000)
			})
		);
		expect(latestPlaygroundDraft()?.source).toBe('port:NEW #blue');
		vi.stubGlobal('localStorage', undefined);
		expect(latestPlaygroundDraft()).toBeUndefined();
	});
});
